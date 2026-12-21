"""Veri tabanı bağdaştırıcısı. Sütun adları canlı şemadan alındı (2026-11-18, Supabase projesi).

DURUM: SAHTE bağlantıyla birim testlendi (SQL yer tutucu sayısı, zorunlu sütunlar, şema anlık
görüntüsüne uyum). Yazma SQL'leri Veri tabanı rolü tarafından gerçek DB'de geri alınan işlemde denendi;
psycopg sürücüsüyle GERÇEK veri tabanına karşı henüz ÇALIŞTIRILMADI.
Bağlantı: doğrudan PostgreSQL (psycopg 3). Bağlantı dizesi ve service_role asla depoya/tarayıcıya konmaz.
"""
from __future__ import annotations
import json
import os
from dataclasses import asdict
import pandas as pd
from .schema import CONFIG

# --- Yazılan sütunlar (tek yerde; tests/test_db_contract.py canlı şema anlık görüntüsüyle karşılaştırır)
MODEL_COLS = ["name", "version", "listing_type", "algorithm", "target_transform", "status", "feature_spec",
              "hyperparameters", "training_filter", "training_row_count", "training_data_hash", "trained_at",
              "artifact_path", "notes", "created_by"]
METRIC_COLS = ["model_version_id", "data_split", "metric", "value", "n_samples", "segment"]
PRED_COLS = ["model_version_id", "property_id", "listing_id", "requested_by", "channel", "input_snapshot",
             "missing_fields", "imputed_fields", "warnings", "predicted_price", "price_lower", "price_upper",
             "confidence_level", "baseline_price", "currency", "latency_ms"]
CONTRIB_COLS = ["prediction_id", "feature_name", "feature_value_text", "feature_value_num", "is_imputed",
                "contribution", "contribution_try"]

_CAST = {"input_snapshot": "jsonb", "feature_spec": "jsonb", "hyperparameters": "jsonb", "training_filter": "jsonb",
         "missing_fields": "text[]", "imputed_fields": "text[]", "warnings": "text[]"}


def _insert(table: str, cols: list[str], returning: str | None = None) -> str:
    ph = ", ".join("%s" + (f"::{_CAST[c]}" if c in _CAST else "") for c in cols)
    sql = f"insert into public.{table} ({', '.join(cols)}) values ({ph})"
    return sql + (f" returning {returning}" if returning else "")


def _jsonb(x):
    try:
        from psycopg.types.json import Jsonb
        return Jsonb(x)
    except ImportError:  # psycopg yoksa (testler) düz JSON metni
        return json.dumps(x, default=str)


def connect(dsn: str | None = None, **kw):
    import psycopg  # pip install "psycopg[binary]"  (ücretsiz, açık kaynak)
    return psycopg.connect(dsn or os.environ["ALPHA_DATABASE_URL"], **kw)


def _fetch_df(cur, sql: str, params=()) -> pd.DataFrame:
    cur.execute(sql, params)
    return pd.DataFrame(cur.fetchall(), columns=[d.name for d in cur.description])


# --- Okuma ---------------------------------------------------------------------------------
def read_training_dataset(conn, listing_type: str = "sale") -> pd.DataFrame:
    """v_training_dataset zaten: NOT excluded_from_training, status active/completed, TRY.
    Satış/kiralık karışmaz. floor_applicable görünümde yok → property_types'tan birleştirilir."""
    with conn.cursor() as cur:
        df = _fetch_df(cur, "select * from public.v_training_dataset where listing_type = %s", (listing_type,))
        types = _fetch_df(cur, "select code as property_type_code, floor_applicable from public.property_types")
    return df.merge(types, on="property_type_code", how="left")


def read_listings_for_flagging(conn, listing_type: str = "sale") -> pd.DataFrame:
    """Uç değer işi dışlanmış kayıtları da görmeli (otomatik dışlamayı geri alabilmek için) →
    v_training_dataset değil v_listing_features."""
    with conn.cursor() as cur:
        df = _fetch_df(cur, "select * from public.v_listing_features where listing_type = %s "
                            "and status in ('active','completed') and currency = 'TRY'", (listing_type,))
    df["target_price"] = df["final_price"].where(df["final_price"].notna(), df["price"])
    df["target_kind"] = df["final_price"].notna().map({True: "final", False: "asking"})
    return df


# --- API için okuma: taşınmaz (sahiplik denetimli) + aktif model --------------------------------
# Servis RLS'i atlayan bir rolle bağlandığı için sahiplik KODDA denetlenir. Koşul, DB'deki
# properties_select politikasının birebir aynısıdır: sahibi / oluşturanı / personel (advisor, admin).
PROPERTY_FEATURE_COLS = ["id", "district_id", "neighborhood_id", "street_id", "property_type_code",
                         "gross_area_m2", "net_area_m2", "building_age", "floor"]
PROPERTY_SQL = f"""select {', '.join('p.' + c for c in PROPERTY_FEATURE_COLS)}, p.attributes->>'listing_intent'
  from public.properties p
 where p.id = %s
   and (p.owner_id = %s or p.created_by = %s
        or exists (select 1 from public.profiles s where s.id = %s and s.role in ('advisor', 'admin')))"""

ACTIVE_MODEL_SQL = """select id, name, version, artifact_path
  from public.model_versions
 where listing_type = %s and status = 'active' and is_default
 limit 1"""


def read_property_for_user(conn, property_id: str, user_id: str) -> dict | None:
    """Kullanıcının görmeye yetkili olduğu taşınmazı döndürür; yoksa VEYA yetkisi yoksa None
    (ikisi ayırt edilmez → başkasının kaydının varlığı sızdırılmaz)."""
    with conn.cursor() as cur:
        cur.execute(PROPERTY_SQL, (property_id, user_id, user_id, user_id))
        row = cur.fetchone()
    if row is None:
        return None
    rec = dict(zip(PROPERTY_FEATURE_COLS, row))
    rec["listing_intent"] = row[len(PROPERTY_FEATURE_COLS)] if len(row) > len(PROPERTY_FEATURE_COLS) else None
    for k in ("gross_area_m2", "net_area_m2"):  # numeric → Decimal; çekirdek float bekler
        if rec[k] is not None:
            rec[k] = float(rec[k])
    rec["id"] = str(rec["id"])
    return rec


def read_active_model(conn, listing_type: str = "sale") -> dict | None:
    with conn.cursor() as cur:
        cur.execute(ACTIVE_MODEL_SQL, (listing_type,))
        row = cur.fetchone()
    return None if row is None else {"id": str(row[0]), "name": row[1], "version": row[2], "artifact_path": row[3]}


# --- Model kaydı: taslak → metrikler → aktifleştir ---------------------------------------------
def register_model(conn, bundle, name: str = "price_sale", version: str = "0.1.0",
                   artifact_path: str | None = None, created_by=None, notes: str | None = None,
                   metric_segment: str = "all"):
    """Taslak model sürümü + metrikler. artifact_path taslak dışında DEĞİŞMEZ (trg_model_versions_guard)
    → model dosyası önce yüklenmeli, yol burada verilmeli. Aktifleştirme: activate_model_version()."""
    m = bundle.meta
    algo = "huber_ridge" if bundle.ridge is not None else "baseline_stats"
    vals = {"name": name, "version": version, "listing_type": m["listing_type"], "algorithm": algo,
            "target_transform": "log", "status": "draft", "feature_spec": _jsonb(m["feature_spec"]),
            "hyperparameters": _jsonb({"config": asdict(CONFIG), "confidence_level": m["confidence_level"],
                                       "tier": m["tier"], "t_ref": m["t_ref"],
                                       **({"rent_ratio": {"source": bundle.rent.source, "period": bundle.rent.period,
                                                          "spread_log": bundle.rent.spread_log}}
                                          if getattr(bundle, "rent", None) is not None else {})}),
            # Kira modeli SATIŞ verisiyle eğitilmiş modelin üstüne kurulur → eğitim filtresi satıştır.
            "training_filter": _jsonb({"listing_type": "sale" if getattr(bundle, "rent", None) is not None
                                       else m["listing_type"], "status": ["active", "completed"],
                                       "currency": "TRY", "excluded_from_training": False}),
            "training_row_count": m["n_train_total"], "training_data_hash": m.get("data_hash"),
            "trained_at": m["trained_at"], "artifact_path": artifact_path, "notes": notes, "created_by": created_by}
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(_insert("model_versions", MODEL_COLS, returning="id"), [vals[c] for c in MODEL_COLS])
        mv_id = cur.fetchone()[0]
        rows = [(mv_id, split, metric, float(v), int(ms["n"]), metric_segment)
                for split, ms in bundle.metrics.items() for metric, v in ms.items() if metric != "n"]
        if rows:
            cur.executemany(_insert("model_metrics", METRIC_COLS), rows)
    return mv_id


def activate_model(conn, model_version_id):
    """En az bir validation/test/cv/backtest metriği yoksa DB hata verir; eski default otomatik 'retired'."""
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("select id, status, is_default from public.activate_model_version(%s)", (model_version_id,))
        return cur.fetchone()


# --- Tahmin kaydı (append-only; yalnızca service_role) ------------------------------------------
LATEST_PREDICTION_SQL = """select id, model_version_id::text, input_snapshot = %s::jsonb
  from public.predictions
 where property_id = %s and requested_by = %s
 order by created_at desc
 limit 1"""


def find_reusable_prediction(conn, property_id: str, user_id: str, model_version_id, input_snapshot: dict):
    """Kullanıcının bu taşınmaz için SON tahmini aynı model sürümü ve aynı girdiyle yapılmışsa onun kimliği.
    Aynı model + aynı girdi = aynı sonuç (model belirlenimci) → yeniden kaydetmek yalnızca kopya üretir."""
    with conn.cursor() as cur:
        cur.execute(LATEST_PREDICTION_SQL, (_jsonb(input_snapshot), property_id, user_id))
        row = cur.fetchone()
    if row is None:
        return None
    pred_id, mv_id, same_input = row
    return str(pred_id) if (str(mv_id) == str(model_version_id) and same_input) else None


def write_prediction(conn, result: dict, model_version_id, channel: str = "api",
                     requested_by=None, property_id=None, listing_id=None):
    """predictions + prediction_contributions tek işlemde. contribution = log uzayı etkisi,
    contribution_try = TL etkisi. predictions.model_version_id ZORUNLU → baseline için de model sürümü gerekir."""
    p = {"model_version_id": model_version_id, "property_id": property_id, "listing_id": listing_id,
         "requested_by": requested_by, "channel": channel, "input_snapshot": _jsonb(result["input_snapshot"]),
         "missing_fields": result["missing_fields"], "imputed_fields": result["imputed_fields"],
         "warnings": result["warnings"], "predicted_price": result["price"], "price_lower": result["price_lower"],
         "price_upper": result["price_upper"], "confidence_level": result["confidence_level"],
         "baseline_price": result["base_price"], "currency": result["currency"], "latency_ms": result.get("latency_ms")}
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(_insert("predictions", PRED_COLS, returning="id"), [p[c] for c in PRED_COLS])
        pred_id = cur.fetchone()[0]
        cur.executemany(_insert("prediction_contributions", CONTRIB_COLS),
                        [(pred_id, k["feature"], k["value_text"], k["value_num"], k["is_imputed"],
                          k["log_effect"], k["try_effect"]) for k in result["contributions"]])
    return pred_id


# --- Uç değer bayrakları -----------------------------------------------------------------------------
FLAG_SQL = """update public.listings
   set quality_flags = coalesce((select array_agg(f) from unnest(quality_flags) f where f not like 'ppm2\\_%%'), '{}'::text[])
                       || %s::text[],
       excluded_from_training = %s,
       exclusion_reason = %s
 where id = %s
   and (not excluded_from_training or exclusion_reason like 'auto:%%')"""


def write_listing_flags(conn, rows: list[tuple]) -> None:
    """rows: (flags: list[str], excluded: bool, reason: str|None, listing_id). El ile dışlanmış kayıtlara
    (reason 'auto:' ile başlamıyor) DOKUNMAZ; yalnızca 'ppm2_' bayraklarını yeniler, diğerlerini korur."""
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany(FLAG_SQL, rows)
