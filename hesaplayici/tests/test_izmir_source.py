"""Kaggle İzmir kaynağı: temizlik kuralları, tür eşlemesi, KFE çarpanı; net alanı hiç olmayan veriyle eğitim."""
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from alpha_calc.service import Predictor
from alpha_calc.sources import izmir_kaggle as src
from alpha_calc.training import train

IDS = {"karsiyaka": 481, "bornova": 473, "buca": 474}


def _csv(tmp_path: Path, n=400, seed=0) -> Path:
    r = np.random.default_rng(seed)
    area = r.integers(60, 250, n).astype(float)
    dist = r.choice([" Karşıyaka ", " Bornova ", " Buca "], n)
    eff = pd.Series(dist).map({" Karşıyaka ": 1.3, " Bornova ": 1.0, " Buca ": 0.8}).to_numpy()
    price = (area * 30_000 * eff * r.lognormal(0, 0.15, n)).round(-3)
    df = pd.DataFrame({"left": r.choice(["Daire", "Villa", "Müstakil"], n, p=[.8, .1, .1]), "price": price,
                       "room": 3.0, "salon": 1.0, "area": area, "age": r.integers(1, 40, n).astype(float),
                       "province": "İzmir ", "district": dist})
    bad = pd.DataFrame({"left": ["Bina", "Daire", "Daire", "Daire", "Daire"], "price": [5e6, 650, 1e10, 3e6, 3e6],
                        "room": 3.0, "salon": 1.0, "area": [500, 100, 100, 5, 100], "age": [10, 10, 10, 10, 150],
                        "province": "İzmir", "district": " Buca "})
    p = tmp_path / "izmir.csv"; pd.concat([df, bad, df.head(3)]).to_csv(p, index=False)
    return p


def test_cleaning_rules_and_mapping(tmp_path):
    df, rep = src.load(_csv(tmp_path), IDS)
    d = rep.dropped
    assert d["kapsam dışı tür (Bina, Çiftlik, Dağ, Kooperatif, Prefabrik)"] == 1
    assert d["alan 20–1000 m² dışı"] == 1 and d["bina yaşı > 120"] == 1
    assert d["m² fiyatı 5,000–500,000 TL dışı"] == 2 and d["birebir tekrar eden ilan"] == 3
    assert rep.n_out == 400 == len(df)
    assert set(df["district_id"]) == {481, 473, 474} and set(df["property_type_code"]) <= {"apartment", "villa", "detached_house"}
    assert df["net_area_m2"].isna().all() and df["neighborhood_id"].isna().all()


def test_kfe_factor_applied(tmp_path):
    a, _ = src.load(_csv(tmp_path), IDS, kfe_factor=1.0)
    b, _ = src.load(_csv(tmp_path), IDS, kfe_factor=2.0)
    assert np.allclose(b["target_price"].sum() / a["target_price"].sum(), 2.0, rtol=1e-3)


def test_unknown_district_dropped(tmp_path):
    _, rep = src.load(_csv(tmp_path), {"karsiyaka": 481})
    assert rep.dropped["ilçe DB'de yok"] > 0


def test_training_without_any_net_area_gives_finite_predictions(tmp_path):
    df, _ = src.load(_csv(tmp_path, n=600), IDS)
    b = train(df)
    assert b.meta["tier"] == "regression" and b.imputer.ratio.get("default_used")
    r = Predictor(b).predict({"district_id": 481, "property_type_code": "apartment", "gross_area_m2": 120, "building_age": 10})
    assert all(np.isfinite([r["price"], r["price_lower"], r["price_upper"]])) and r["price_lower"] < r["price"] < r["price_upper"]
    # Karşıyaka > Buca (veride öyle üretildi)
    r_buca = Predictor(b).predict({"district_id": 474, "property_type_code": "apartment", "gross_area_m2": 120, "building_age": 10})
    assert r["price"] > r_buca["price"]
    # JSON turu varsayılan oranı korur
    from alpha_calc.training import Bundle
    assert Bundle.from_json(b.to_json()).imputer.ratio.get("default_used")
