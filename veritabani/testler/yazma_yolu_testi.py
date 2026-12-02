#!/usr/bin/env python3
"""Hesaplayıcı yazma yolu testi için SQL ÜRETİCİSİ (Veri tabanı geliştiricisi).

Amaç: `hesaplayici/src/alpha_calc/db.py` içindeki yazma/okuma SQL'lerini, o kodun KENDİ ürettiği
SQL ve parametrelerle (sentetik veriyle eğitilmiş gerçek modellerden) gerçek veri tabanındaki
tetikleyiciler ve kısıtlar altında denemek. Hesaplayıcı dosyalarına YAZMAZ; yalnızca içe aktarır.

Çıktı: tek bir SQL metni. İçinde geçici (pg_temp) bir fonksiyon ve onu çağıran DO bloğu vardır;
blok sonunda bilerek hata fırlatır → işlem GERİ ALINIR, veri tabanında test verisi kalmaz.
Sonuçlar hata mesajının içinde (`YAZMA_YOLU_TESTI`) satır satır gelir.

Kullanım (depo kökünden):
    python3 veritabani/testler/yazma_yolu_testi.py > /tmp/yazma_yolu_testi.sql
    # çıktıyı Supabase SQL editöründe veya `psql -f` ile çalıştırın

Not: Boş bir veri tabanında çalışır (il tablosu dolu olmalı); tüm test satırları işlem içinde oluşur.
Gerekli: numpy, pandas (psycopg GEREKMEZ). Üretilen SQL'de gerçek parametre değerleri yer alır;
SENTETİK veri kullanıldığı için gerçek piyasa verisi içermez.
"""
from __future__ import annotations

import contextlib
import json
import math
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "hesaplayici" / "src"))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from alpha_calc import db  # noqa: E402
from alpha_calc.schema import COLS  # noqa: E402
from alpha_calc.service import Predictor  # noqa: E402
from alpha_calc.synthetic import make_synthetic  # noqa: E402
from alpha_calc.training import train  # noqa: E402


class Raw(str):
    """SQL'e olduğu gibi yazılacak ifade (değişken adı vb.)."""


# --- Kaydedici sahte bağlantı: db.py ne SQL/parametre üretiyorsa onu yakalar ---------------------
class _Cur:
    def __init__(self, conn): self.conn = conn
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def execute(self, sql, params=()): self.conn.log.append(("x", sql, list(params)))
    def executemany(self, sql, rows): self.conn.log.append(("m", sql, [list(r) for r in rows]))
    def fetchone(self): return (Raw(self.conn.var),)


class Rec:
    def __init__(self, var: str = "v_id"):
        self.log: list = []
        self.var = var
    def cursor(self): return _Cur(self)
    def transaction(self): return contextlib.nullcontext()


def lit(v) -> str:
    if isinstance(v, Raw): return str(v)
    if type(v).__name__ == "Jsonb":   # psycopg kuruluysa db._jsonb bunu döndürür
        v = json.dumps(v.obj, default=str)
    if v is None: return "null"
    if isinstance(v, np.generic): v = v.item()
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, int): return str(v)
    if isinstance(v, float):
        if math.isnan(v): return "'NaN'::double precision"
        if math.isinf(v): raise ValueError("sonsuz değer")
        return repr(v)
    if isinstance(v, (list, tuple)):
        items = ",".join('"' + str(x).replace("\\", "\\\\").replace('"', '\\"') + '"' for x in v)
        return "'{" + items.replace("'", "''") + "}'"
    return "'" + str(v).replace("'", "''") + "'"


def render(sql: str, params) -> str:
    it = iter(params)
    out = re.sub(r"%%|%s", lambda m: "%" if m.group(0) == "%%" else lit(next(it)), sql)
    if next(it, StopIteration) is not StopIteration:
        raise ValueError("fazla parametre")
    return out


def stmts(conn: Rec) -> str:
    out = []
    for kind, sql, params in conn.log:
        if kind == "m":
            out += [render(sql, row) + ";" for row in params]
            continue
        s = render(sql, params).strip()
        if re.search(r"\breturning id$", s, re.I):
            s += f" into {conn.var}"
        elif s.lower().startswith("select"):
            s = "perform " + s[6:].lstrip()
        out.append(s + ";")
    return "\n    ".join(out)


def capture(fn, var="v_id"):
    c = Rec(var)
    fn(c)
    return c


def capture_reads():
    """Okuma SQL'lerini yakalar (db._fetch_df geçici olarak değiştirilir)."""
    seen = []
    orig = db._fetch_df

    def rec(cur, sql, params=()):
        seen.append((sql, list(params)))
        if "property_types" in sql:
            return pd.DataFrame({"property_type_code": [], "floor_applicable": []})
        return pd.DataFrame({"property_type_code": [], "final_price": [], "price": []})

    db._fetch_df = rec
    try:
        db.read_training_dataset(Rec(), "sale")
        db.read_listings_for_flagging(Rec(), "sale")
    finally:
        db._fetch_df = orig
    return [render(s, p) for s, p in seen]


def build() -> str:
    reg = train(make_synthetic())                       # regresyon katmanı (≥200 kayıt)
    base = train(make_synthetic(n=80, seed=1))          # yedek katman (30–199 kayıt) → 'cv' metriği
    assert reg.ridge is not None and base.ridge is None

    NAME = Raw("'price_sale_' || p_role")
    full = dict(district_id=3, neighborhood_id=14, property_type_code="apartment",
                gross_area_m2=120, net_area_m2=104, building_age=8, floor=4)
    sparse = dict(district_id=3, neighborhood_id=14, property_type_code="apartment", gross_area_m2=120)

    reg_reg = capture(lambda c: db.register_model(c, reg, NAME, "0.1.0", "models/price_sale/0.1.0.json"), "v_mv_reg")
    reg_base = capture(lambda c: db.register_model(c, base, NAME, "0.1.1", "models/price_sale/0.1.1.json"), "v_mv_base")
    act_reg = capture(lambda c: db.activate_model(c, Raw("v_mv_reg")))
    act_base = capture(lambda c: db.activate_model(c, Raw("v_mv_base")))

    p_reg, p_base = Predictor(reg), Predictor(base)
    preds = [(p_reg.predict(full), "v_mv_reg", "api"), (p_reg.predict(sparse), "v_mv_reg", "advisor_ui"),
             (p_base.predict(full), "v_mv_base", "api")]
    n_contrib = sum(len(r["contributions"]) for r, _, _ in preds)
    wp = capture(lambda c: [db.write_prediction(c, r, Raw(mv), channel=ch) for r, mv, ch in preds], "v_pred")
    # capture() tek bağlantıya yazar; write_prediction birden çok kez çağrıldığı için log birleşik gelir.

    flags_a = capture(lambda c: db.write_listing_flags(c, [
        (["ppm2_extreme_low"], True, "auto:ppm2_extreme_low", Raw("v_l1")),   # otomatik dışlama → yazılmalı
        (["ppm2_extreme_high"], True, "auto:ppm2_extreme_high", Raw("v_l2")),  # EL İLE dışlanmış → dokunulmamalı
        (["ppm2_suspect_high"], False, None, Raw("v_l3")),                     # otomatik dışlama geri alınır
    ]))
    flags_b = capture(lambda c: db.write_listing_flags(c, [
        (["ppm2_suspect_high"], False, None, Raw("v_l1")),                     # 'auto:' kayıt geri alınabilir
    ]))
    r_train, _r_types, r_flag = capture_reads()   # sıra: eğitim görünümü, property_types, işaretleme görünümü

    cols_train = ", ".join(sorted({COLS.gross, COLS.net, COLS.age, COLS.floor, COLS.neighborhood, COLS.street,
                                   COLS.target, COLS.target_kind, COLS.district, COLS.prop_type, COLS.listed_at,
                                   COLS.listing_type, COLS.listing_id, COLS.property_id}))
    cols_flag = ", ".join(sorted({COLS.gross, COLS.net, COLS.age, COLS.floor, COLS.neighborhood, COLS.district,
                                  COLS.prop_type, COLS.listed_at, COLS.listing_type, COLS.listing_id,
                                  COLS.property_id, "exclusion_reason", "excluded_from_training",
                                  "final_price", "price"}))

    def q(s: str) -> str:   # PL/pgSQL string içinde tek tırnak kaçışı
        return s.replace("'", "''")

    return f"""-- ÜRETİLMİŞ DOSYA (veritabani/testler/yazma_yolu_testi.py). Düzenlemeyin; yeniden üretin.
-- Çalışınca işlem bilerek geri alınır (RAISE EXCEPTION 'YAZMA_YOLU_TESTI ...'); veri kalmaz.
create or replace function pg_temp.hesaplayici_yazma_testi(p_role text) returns text
language plpgsql as $test$
declare
  v_out text := ''; v_txt text; n int; n2 int; r record; x numeric;
  v_prov smallint; v_dist int; v_nb int;
  v_p1 uuid; v_p2 uuid; v_p3 uuid; v_l1 uuid; v_l2 uuid; v_l3 uuid;
  v_mv_reg uuid; v_mv_base uuid; v_pred uuid; v_id uuid;
begin
  v_out := v_out || '== rol: ' || p_role || ' ==' || chr(10);
  if p_role <> 'postgres' then execute format('set local role %I', p_role); end if;

  -- T0 hazırlık (işlem içinde; geri alınacak)
  begin
    select id into v_prov from public.provinces where plate_code = 34;
    insert into public.districts (province_id, name) values (v_prov, 'YazmaTest ' || p_role) returning id into v_dist;
    insert into public.neighborhoods (district_id, name) values (v_dist, 'YazmaTest Mah') returning id into v_nb;
    insert into public.properties (neighborhood_id, property_type_code, gross_area_m2, net_area_m2, building_age, floor, building_total_floors)
      values (v_nb, 'apartment', 120, 100, 10, 3, 6) returning id into v_p1;
    insert into public.properties (neighborhood_id, property_type_code, gross_area_m2, net_area_m2, building_age, floor, building_total_floors)
      values (v_nb, 'apartment', 95, 80, 5, 2, 5) returning id into v_p2;
    insert into public.properties (neighborhood_id, property_type_code, gross_area_m2, net_area_m2, building_age, floor, building_total_floors)
      values (v_nb, 'apartment', 140, 120, 15, 4, 6) returning id into v_p3;
    insert into public.listings (property_id, price) values (v_p1, 9000000) returning id into v_l1;
    insert into public.listings (property_id, price, excluded_from_training, exclusion_reason)
      values (v_p2, 8000000, true, 'manual:test') returning id into v_l2;
    insert into public.listings (property_id, price, excluded_from_training, exclusion_reason, quality_flags)
      values (v_p3, 70000000, true, 'auto:ppm2_extreme_high', array['ppm2_extreme_high','custom_flag']) returning id into v_l3;
    v_out := v_out || 'T0 hazirlik (konum/tasinmaz/ilan eklendi): OK' || chr(10);
  exception when others then
    reset role;
    return v_out || 'T0 HAZIRLIK HATA: ' || sqlstate || ' ' || sqlerrm || chr(10);
  end;

  -- T1 regresyon modeli kaydı (db.register_model)
  begin
    {stmts(reg_reg)}
    select status::text as st, algorithm, training_row_count as nrows, artifact_path as ap into r from public.model_versions where id = v_mv_reg;
    select count(*) into n from public.model_metrics where model_version_id = v_mv_reg;
    v_out := v_out || format('T1 regresyon model kaydi: durum=%s algoritma=%s satir=%s metrik=%s artifact=%s (beklenen draft huber_ridge >0 >0 models/...)', r.st, r.algorithm, r.nrows, n, r.ap) || chr(10);
  exception when others then v_out := v_out || 'T1 HATA: ' || sqlstate || ' ' || sqlerrm || chr(10); end;

  -- T2 yedek (baseline) model kaydı: 'cv' metriği ile
  begin
    {stmts(reg_base)}
    select count(*), string_agg(distinct data_split, ',') into n, v_txt from public.model_metrics where model_version_id = v_mv_base;
    v_out := v_out || format('T2 yedek model kaydi: metrik=%s split=%s (beklenen >0 cv)', n, v_txt) || chr(10);
  exception when others then v_out := v_out || 'T2 HATA: ' || sqlstate || ' ' || sqlerrm || chr(10); end;

  -- T3 aktifleştirme, değiştirme ve geri alma (db.activate_model)
  begin
    {stmts(act_reg)}
    select status::text as st, is_default as df into r from public.model_versions where id = v_mv_reg;
    v_out := v_out || format('T3a regresyon aktiflesti: %s default=%s (beklenen active true)', r.st, r.df) || chr(10);
    {stmts(act_base)}
    select status::text as st, is_default as df into r from public.model_versions where id = v_mv_base;
    v_out := v_out || format('T3b yedek aktiflesti: %s default=%s (beklenen active true)', r.st, r.df) || chr(10);
    select count(*) into n from public.model_versions where id = v_mv_reg and status = 'retired' and not is_default;
    v_out := v_out || format('T3c onceki varsayilan retired oldu: %s (beklenen 1)', n) || chr(10);
    {stmts(act_reg)}
    select count(*) into n from public.model_versions where id = v_mv_reg and status = 'active' and is_default;
    select count(*) into n2 from public.model_versions where id = v_mv_base and status = 'retired' and not is_default;
    v_out := v_out || format('T3d geri alma (rollback): regresyon aktif=%s yedek retired=%s (beklenen 1 1)', n, n2) || chr(10);
  exception when others then v_out := v_out || 'T3 HATA: ' || sqlstate || ' ' || sqlerrm || chr(10); end;

  -- T4 tahmin yazımı (db.write_prediction): 3 tahmin, katkılarıyla
  begin
    {stmts(wp)}
    select count(*) into n from public.predictions where model_version_id in (v_mv_reg, v_mv_base);
    select count(*) into n2 from public.prediction_contributions c join public.predictions p on p.id = c.prediction_id
      where p.model_version_id in (v_mv_reg, v_mv_base);
    v_out := v_out || format('T4a tahmin=%s katki=%s (beklenen 3 {n_contrib})', n, n2) || chr(10);
    select max(abs(s.t - (p.predicted_price - p.baseline_price))) into x
      from public.predictions p
      join (select prediction_id, sum(contribution_try) t from public.prediction_contributions group by 1) s on s.prediction_id = p.id
      where p.model_version_id in (v_mv_reg, v_mv_base);
    v_out := v_out || format('T4b Hesaplayici tutarliligi: max |toplam katki - (tahmin - baz)| = %s TRY (bilgi; DB kisiti degil)', x) || chr(10);
    select count(*) into n from public.predictions where model_version_id in (v_mv_reg, v_mv_base) and requested_by is null and channel in ('api','advisor_ui');
    v_out := v_out || format('T4c kanal/istekte bulunan alanlari dogru: %s (beklenen 3)', n) || chr(10);
  exception when others then v_out := v_out || 'T4 HATA: ' || sqlstate || ' ' || sqlerrm || chr(10); end;

  -- T5 uç değer bayrakları (db.write_listing_flags): el ile dışlamaya dokunmaz, ppm2_ dışındaki bayrakları korur
  begin
    {stmts(flags_a)}
    select excluded_from_training as ex, exclusion_reason as why, quality_flags as fl into r from public.listings where id = v_l1;
    v_out := v_out || format('T5a otomatik dislama yazildi: excl=%s neden=%s bayrak=%s (beklenen true auto:ppm2_extreme_low {{ppm2_extreme_low}})', r.ex, r.why, r.fl) || chr(10);
    select excluded_from_training as ex, exclusion_reason as why, quality_flags as fl into r from public.listings where id = v_l2;
    v_out := v_out || format('T5b EL ILE dislanmisa dokunulmadi: excl=%s neden=%s bayrak=%s (beklenen true manual:test {{}})', r.ex, r.why, r.fl) || chr(10);
    select excluded_from_training as ex, exclusion_reason as why, quality_flags as fl into r from public.listings where id = v_l3;
    v_out := v_out || format('T5c otomatik dislama geri alindi: excl=%s neden=%s bayrak=%s (beklenen false null {{custom_flag,ppm2_suspect_high}})', r.ex, coalesce(r.why, 'null'), r.fl) || chr(10);
    {stmts(flags_b)}
    select excluded_from_training as ex, exclusion_reason as why, quality_flags as fl into r from public.listings where id = v_l1;
    v_out := v_out || format('T5d auto kayit tekrar guncellendi: excl=%s neden=%s bayrak=%s (beklenen false null {{ppm2_suspect_high}})', r.ex, coalesce(r.why, 'null'), r.fl) || chr(10);
  exception when others then v_out := v_out || 'T5 HATA: ' || sqlstate || ' ' || sqlerrm || chr(10); end;

  -- T6 okuma SQL'leri (db.read_training_dataset / read_listings_for_flagging)
  begin
    execute 'select {cols_train} from ({q(r_train)}) q limit 1';
    v_out := v_out || 'T6a egitim goruntusu: beklenen sutunlarin hepsi var OK' || chr(10);
    execute 'select count(*) from ({q(r_train)}) q where q.listing_id in ($1, $2, $3)' into n using v_l1, v_l2, v_l3;
    v_out := v_out || format('T6b egitim kumesi (bu testin ilanlarindan): %s (beklenen 2: el ile dislanan hari)', n) || chr(10);
    execute 'select {cols_flag} from ({q(r_flag)}) q limit 1';
    v_out := v_out || 'T6c isaretleme goruntusu: beklenen sutunlarin hepsi var OK' || chr(10);
    execute 'select count(*) from ({q(r_flag)}) q where q.listing_id in ($1, $2, $3)' into n using v_l1, v_l2, v_l3;
    v_out := v_out || format('T6d isaretleme kumesi (dislananlar dahil): %s (beklenen 3)', n) || chr(10);
    select count(*) into n from public.property_types where floor_applicable is not null;
    v_out := v_out || format('T6e property_types.floor_applicable okunuyor: %s tur (beklenen 7)', n) || chr(10);
  exception when others then v_out := v_out || 'T6 HATA: ' || sqlstate || ' ' || sqlerrm || chr(10); end;

  reset role;
  return v_out;
end
$test$;

do $main$
declare a text; b text;
begin
  a := pg_temp.hesaplayici_yazma_testi('service_role');
  b := pg_temp.hesaplayici_yazma_testi('postgres');
  raise exception E'YAZMA_YOLU_TESTI (islem bilerek geri alindi)\\n%\\n%', a, b;
end
$main$;
"""


if __name__ == "__main__":
    sys.stdout.write(build())
