"""Çekirdek testleri. `pytest` ile ya da `PYTHONPATH=src python tests/test_core.py` ile çalışır."""
import numpy as np
from alpha_calc.evaluate import time_group_split
from alpha_calc.quality import flag_price_outliers
from alpha_calc.service import Predictor, ValidationError
from alpha_calc.synthetic import make_synthetic
from alpha_calc.training import Bundle, InsufficientData, _clean, train

FULL = dict(district_id=3, neighborhood_id=14, property_type_code="apartment",
            gross_area_m2=120, net_area_m2=104, building_age=8, floor=4)
_cache = {}


def bundle():
    if "b" not in _cache:
        _cache["b"] = train(make_synthetic())
    return _cache["b"]


def test_outlier_flagging_recall_and_false_positives():
    df, _ = _clean(make_synthetic())
    qf = flag_price_outliers(df)
    inj, exc = df["_injected_outlier"].to_numpy(), qf["excluded_from_training"].to_numpy()
    assert exc[inj].mean() > 0.80          # enjekte edilen hatalı fiyatların çoğu yakalanır
    assert exc[~inj].mean() < 0.02         # normal kayıtlar nadiren dışlanır


def test_metrics_and_interval_coverage():
    m = bundle().metrics["test"]
    assert m["mdape"] < 15 and m["r2_log"] > 0.8
    assert 0.65 <= m["interval_coverage"] <= 0.92   # hedef %80


def test_contributions_sum_to_price_minus_base():
    r = Predictor(bundle()).predict(FULL)
    assert abs(sum(c["try_effect"] for c in r["contributions"]) - (r["price"] - r["base_price"])) < 5
    assert r["price_lower"] < r["price"] < r["price_upper"]


def test_missing_fields_are_imputed_flagged_and_widen_interval():
    p = Predictor(bundle())
    full, miss = p.predict(FULL), p.predict({**FULL, "net_area_m2": None, "building_age": None, "floor": None})
    assert set(miss["imputed_fields"]) == {"net_area_m2", "building_age"}
    assert "floor" in "".join(miss["missing_fields"]) and "floor" not in "".join(miss["imputed_fields"])
    assert (miss["price_upper"] / miss["price_lower"]) > (full["price_upper"] / full["price_lower"])
    assert any(c["is_imputed"] for c in miss["contributions"])


def test_villa_floor_not_applicable_is_not_missing():
    r = Predictor(bundle()).predict({**FULL, "property_type_code": "villa", "floor": None})
    assert "floor" not in r["missing_fields"]


def test_hard_validation_and_unseen_location():
    p = Predictor(bundle())
    for bad in ({**FULL, "net_area_m2": 200}, {**FULL, "gross_area_m2": None, "net_area_m2": None}, {**FULL, "district_id": None}):
        try:
            p.predict(bad); assert False, "ValidationError beklenirdi"
        except ValidationError:
            pass
    assert "unseen_district" in p.predict({**FULL, "district_id": 999})["warnings"]


def test_json_roundtrip_gives_identical_predictions():
    b2 = Bundle.from_json(bundle().to_json())
    assert Predictor(b2).predict(FULL)["price"] == Predictor(bundle()).predict(FULL)["price"]


def test_cold_start_tiers():
    small = train(make_synthetic(n=80, seed=1))
    assert small.meta["tier"] == "baseline" and Predictor(small).predict(FULL)["tier"] == "baseline"
    try:
        train(make_synthetic(n=20, seed=2)); assert False
    except InsufficientData:
        pass


def test_split_is_time_ordered_and_property_safe():
    df, _ = _clean(make_synthetic(n=600, seed=3))
    tr, ca, te = time_group_split(df)
    assert df.loc[tr, "listed_at"].max() <= df.loc[ca, "listed_at"].min() <= df.loc[te, "listed_at"].min()


def test_rent_rows_never_enter_the_sale_model():
    b = train(make_synthetic(include_rent=True))
    assert b.meta["n_other_listing_type"] > 0 and b.meta["listing_type"] == "sale"
    assert b.meta["tier"] == "regression" and b.metrics["test"]["mdape"] < 15  # kira ölçeği karışsaydı çökerdi


def test_baseline_bundle_has_cv_metrics_so_it_can_be_activated():
    small = train(make_synthetic(n=80, seed=1))
    assert "cv" in small.metrics and small.metrics["cv"]["n"] > 0 and small.metrics["cv"]["mdape"] < 60


def test_db_like_dtypes_decimal_utc_uuid():
    """psycopg numeric→Decimal, timestamptz→UTC, uuid→UUID, bool→object döner; hat bunlarla çalışmalı."""
    import uuid
    from decimal import Decimal
    import pandas as pd
    df = make_synthetic(n=600, seed=5)
    for col in ("gross_area_m2", "net_area_m2", "target_price"):
        df[col] = df[col].map(lambda v: None if pd.isna(v) else Decimal(str(v)))
    df["listed_at"] = pd.to_datetime(df["listed_at"]).dt.tz_localize("UTC")
    df["property_id"] = df["property_id"].map(lambda i: uuid.UUID(int=int(i)))
    df["listing_id"] = df["property_id"]
    df["floor_applicable"] = ~df["property_type_code"].isin(["villa", "detached_house"])
    # v_training_dataset'in gerçek ek sütunları (çakışma hatasını yakalamak için)
    df["excluded_from_training"] = False; df["exclusion_reason"] = None; df["status"] = "active"
    df["listing_quality_flags"] = [[] for _ in range(len(df))]; df["property_quality_flags"] = [[] for _ in range(len(df))]
    df["target_kind"] = df["target_kind"].astype(object)
    b = train(df)
    assert b.meta["data_hash"] and b.meta["tier"] == "regression"
    assert Predictor(b).predict(FULL)["price"] > 0


def test_empty_view_raises_insufficient_data_not_a_crash():
    """Veri tabanı şu an BOŞ: psycopg 0 satır + nesne tipli sütunlar döndürür."""
    import pandas as pd
    cols = ["listing_id", "property_id", "listing_type", "status", "listed_at", "price", "final_price", "currency",
            "province_id", "district_id", "neighborhood_id", "street_id", "property_type_code", "gross_area_m2",
            "net_area_m2", "building_age", "floor", "excluded_from_training", "exclusion_reason", "target_price",
            "target_kind", "floor_applicable"]
    for n in (0, 5):
        df = pd.DataFrame(columns=cols) if n == 0 else make_synthetic(n=n, seed=9)
        try:
            train(df); assert False, "InsufficientData beklenirdi"
        except InsufficientData:
            pass


if __name__ == "__main__":
    tests = [(k, v) for k, v in globals().items() if k.startswith("test_")]
    for name, fn in tests:
        fn(); print("OK ", name)
    print(f"{len(tests)} test geçti")
