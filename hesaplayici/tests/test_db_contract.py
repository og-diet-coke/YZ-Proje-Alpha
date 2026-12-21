"""db.py sözleşme testleri: SAHTE bağlantı + canlı şema anlık görüntüsü (2026-11-18).
Gerçek veri tabanına karşı çalışmaz; yer tutucu sayısı, sütun adı ve zorunlu sütun hatalarını yakalar."""
import contextlib
import re
from alpha_calc import db
from alpha_calc.service import Predictor
from alpha_calc.synthetic import make_synthetic
from alpha_calc.training import train

# public şeması, list_tables çıktısından: tablo -> (tüm sütunlar, zorunlu = nullable değil + varsayılan yok)
LIVE = {
    "model_versions": ({"id", "name", "version", "listing_type", "algorithm", "target_transform", "status", "is_default",
                        "feature_spec", "hyperparameters", "training_filter", "training_row_count", "training_data_hash",
                        "trained_at", "artifact_path", "notes", "activated_at", "retired_at", "created_by", "created_at",
                        "updated_at"}, {"name", "version", "algorithm", "target_transform"}),
    "model_metrics": ({"id", "model_version_id", "data_split", "metric", "value", "n_samples", "segment", "created_at"},
                      {"model_version_id", "data_split", "metric", "value"}),
    "predictions": ({"id", "model_version_id", "property_id", "listing_id", "requested_by", "channel", "input_snapshot",
                     "missing_fields", "imputed_fields", "warnings", "predicted_price", "price_lower", "price_upper",
                     "confidence_level", "baseline_price", "currency", "latency_ms", "created_at"},
                    {"model_version_id", "input_snapshot", "predicted_price"}),
    "prediction_contributions": ({"id", "prediction_id", "feature_name", "feature_value_text", "feature_value_num",
                                  "is_imputed", "contribution", "contribution_try"},
                                 {"prediction_id", "feature_name", "contribution"}),
}
FULL = dict(district_id=3, neighborhood_id=14, property_type_code="apartment",
            gross_area_m2=120, net_area_m2=104, building_age=8, floor=4)


class FakeCur:
    def __init__(self, log): self.log = log
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def execute(self, sql, params=()): self.log.append(("x", sql, list(params)))
    def executemany(self, sql, rows): self.log.append(("m", sql, [list(r) for r in rows]))
    def fetchone(self): return ("11111111-1111-1111-1111-111111111111",)


class FakeConn:
    def __init__(self): self.log = []
    def cursor(self): return FakeCur(self.log)
    def transaction(self): return contextlib.nullcontext()


def _placeholders(sql): return sql.count("%s")


def test_insert_columns_exist_and_cover_required():
    for table, cols in (("model_versions", db.MODEL_COLS), ("model_metrics", db.METRIC_COLS),
                        ("predictions", db.PRED_COLS), ("prediction_contributions", db.CONTRIB_COLS)):
        allc, req = LIVE[table]
        assert set(cols) <= allc, f"{table}: şemada olmayan sütun {set(cols) - allc}"
        assert req <= set(cols), f"{table}: zorunlu sütun eksik {req - set(cols)}"


def test_write_prediction_placeholders_and_rows():
    r = Predictor(train(make_synthetic())).predict(FULL)
    conn = FakeConn(); pid = db.write_prediction(conn, r, "mv-1", channel="api")
    kinds = [(k, _placeholders(sql), p) for k, sql, p in conn.log]
    assert kinds[0][1] == len(db.PRED_COLS) == len(kinds[0][2])
    assert pid and kinds[1][0] == "m" and kinds[1][1] == len(db.CONTRIB_COLS)
    assert all(len(row) == len(db.CONTRIB_COLS) for row in kinds[1][2]) and len(kinds[1][2]) == len(r["contributions"])


def test_register_model_metrics_follow_db_checks():
    b = train(make_synthetic()); conn = FakeConn()
    db.register_model(conn, b, name="price_sale", version="0.1.0", artifact_path="models/price_sale/0.1.0.json")
    (_, msql, mparams), (_, _, rows) = conn.log[0], conn.log[1]
    assert _placeholders(msql) == len(db.MODEL_COLS) == len(mparams)
    assert re.fullmatch(r"^[0-9]+\.[0-9]+\.[0-9]+$", mparams[1]) and re.fullmatch(r"^[a-z][a-z0-9_]*$", mparams[0])
    assert mparams[db.MODEL_COLS.index("status")] == "draft" and mparams[db.MODEL_COLS.index("target_transform")] == "log"
    assert {r[1] for r in rows} == {"validation", "test"} and all(re.fullmatch(r"^[a-z][a-z0-9_]*$", r[2]) for r in rows)
    small = FakeConn(); db.register_model(small, train(make_synthetic(n=80, seed=1)))
    assert {r[1] for r in small.log[1][2]} == {"cv"}                      # baseline: 'cv' → aktifleştirilebilir
    assert small.log[0][2][db.MODEL_COLS.index("algorithm")] == "baseline_stats"


def test_flag_sql_placeholders_and_manual_exclusion_guard():
    conn = FakeConn(); db.write_listing_flags(conn, [(["ppm2_extreme_high"], True, "auto:ppm2_extreme_high", "id-1")])
    _, sql, rows = conn.log[0]
    assert _placeholders(sql) == len(rows[0]) == 4
    assert "like 'auto:%%'" in sql and "not like 'ppm2" in sql         # el ile dışlamaya dokunma; yalnızca ppm2_ bayrakları


class RowCur(FakeCur):
    def __init__(self, log, row): super().__init__(log); self.row = row
    def fetchone(self): return self.row


class RowConn(FakeConn):
    def __init__(self, row): super().__init__(); self.row = row
    def cursor(self): return RowCur(self.log, self.row)


def test_read_property_enforces_same_rule_as_rls():
    from decimal import Decimal
    row = ("aaaaaaaa-0000-0000-0000-000000000001", 3, 14, None, "apartment", Decimal("120.00"), Decimal("104.50"), 8, 4, "rent")
    conn = RowConn(row)
    rec = db.read_property_for_user(conn, "pid", "uid")
    _, sql, params = conn.log[0]
    assert _placeholders(sql) == len(params) == 4 and params == ["pid", "uid", "uid", "uid"]
    # properties_select politikasıyla aynı: sahibi / oluşturanı / personel
    assert "p.owner_id = %s" in sql and "p.created_by = %s" in sql and "('advisor', 'admin')" in sql
    assert rec["gross_area_m2"] == 120.0 and isinstance(rec["net_area_m2"], float) and rec["district_id"] == 3
    assert rec["listing_intent"] == "rent" and "attributes->>'listing_intent'" in sql
    assert set(db.PROPERTY_FEATURE_COLS) <= PROPERTIES_LIVE_COLS
    assert db.read_property_for_user(RowConn(None), "pid", "uid") is None


def test_read_active_model_query():
    conn = RowConn(("mv", "price_sale", "0.1.0", "models/price_sale/0.1.0.json"))
    mv = db.read_active_model(conn)
    _, sql, params = conn.log[0]
    assert params == ["sale"] and "status = 'active'" in sql and "is_default" in sql
    assert mv["artifact_path"].startswith("models/")


# properties sütunları (migration 20261112033855, canlı şemada uygulanmış hâli)
PROPERTIES_LIVE_COLS = {"id", "province_id", "district_id", "neighborhood_id", "street_id", "address_detail", "latitude",
                        "longitude", "property_type_code", "gross_area_m2", "net_area_m2", "building_age",
                        "construction_year", "floor", "floor_label", "building_total_floors", "attributes",
                        "missing_fields", "completeness", "quality_flags", "owner_id", "created_by", "created_at",
                        "updated_at"}


def test_reusable_prediction_query_is_scoped_to_user_and_property():
    sql = db.LATEST_PREDICTION_SQL
    assert sql.count("%s") == 3 and "requested_by = %s" in sql and "property_id = %s" in sql
    assert "order by created_at desc" in sql and "limit 1" in sql and "::jsonb" in sql
