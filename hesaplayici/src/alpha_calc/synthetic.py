"""SENTETİK veri üretici — yalnızca geliştirme/test. Gerçek piyasayı temsil ETMEZ;
üretim veri tabanına yüklenmemelidir. Gerçeklik unsurları: hiyerarşik konum etkisi,
enflasyonlu zaman trendi, ilan/gerçekleşen fiyat farkı, eksik değerler, hatalı (uç) fiyatlar."""
from __future__ import annotations
import numpy as np
import pandas as pd


def make_synthetic(n=3000, seed=42, months=24, missing_rate=0.08, outlier_rate=0.015,
                   final_share=0.3, monthly_trend=0.025, include_rent=False) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows, nb, dist = [], 0, 0
    for p in (1, 2):
        for _ in range(4):
            dist += 1; d_eff = rng.normal(0, 0.25)
            for _ in range(6):
                nb += 1; rows.append((p, dist, nb, d_eff + rng.normal(0, 0.12)))
    loc = pd.DataFrame(rows, columns=["province_id", "district_id", "neighborhood_id", "loc_eff"])
    pick = rng.choice(len(loc), size=n, p=rng.dirichlet(np.ones(len(loc)) * 2))
    d = loc.iloc[pick].reset_index(drop=True)

    gross = np.clip(rng.lognormal(np.log(105), 0.35, n), 35, 450).round()
    ratio = np.clip(rng.normal(0.86, 0.05, n), 0.6, 0.98)
    net = (gross * ratio).round()
    ptype = rng.choice(["apartment", "villa", "detached_house"], n, p=[0.86, 0.07, 0.07])
    age = np.clip(rng.exponential(14, n), 0, 60).round()
    floor = rng.integers(-1, 14, n).astype(float)
    na = np.isin(ptype, ["villa", "detached_house"])
    floor[na] = np.nan
    month = rng.integers(0, months, n)
    listed = pd.Timestamp("2024-01-01") + pd.to_timedelta(month * 30 + rng.integers(0, 28, n), unit="D")

    f_eff = np.select([floor < 0, floor == 0, floor <= 3, floor <= 7, floor >= 8],
                      [-0.08, -0.04, 0.0, 0.03, 0.05], default=0.0)
    t_eff = np.select([ptype == "villa", ptype == "detached_house"], [0.25, 0.10], default=0.0)
    logp = (np.log(45000) + 0.93 * np.log(gross) + d["loc_eff"].to_numpy() + 1.0 * (ratio - 0.86)
            - 0.012 * age + f_eff + t_eff + monthly_trend * month + rng.normal(0, 0.12, n))
    is_final = rng.random(n) < final_share
    price = np.exp(logp + np.where(is_final, 0.0, 0.08))

    out_idx = rng.random(n) < outlier_rate
    price = np.where(out_idx, price * rng.choice([8.0, 0.1], n), price).round(-2)

    df = pd.DataFrame({
        "property_id": np.arange(1, n + 1), "province_id": d["province_id"], "district_id": d["district_id"],
        "neighborhood_id": d["neighborhood_id"].astype(float), "property_type_code": ptype,
        "gross_area_m2": gross, "net_area_m2": net, "building_age": age, "floor": floor,
        "listing_type": "sale", "listed_at": listed, "target_price": price,
        "target_kind": np.where(is_final, "final", "asking"), "_injected_outlier": out_idx,
    })
    m = lambda: rng.random(n) < missing_rate
    df.loc[m(), "net_area_m2"] = np.nan
    df.loc[m(), "building_age"] = np.nan
    df.loc[m() & ~na, "floor"] = np.nan
    df.loc[rng.random(n) < 0.03, "neighborhood_id"] = np.nan
    g_miss = (rng.random(n) < 0.02) & df["net_area_m2"].notna()
    df.loc[g_miss, "gross_area_m2"] = np.nan
    if include_rent:  # ayrıştırma testi: kiralık = aylık kira ≈ satış bedelinin %0.5'i (ölçek tamamen farklı)
        rent = df.sample(frac=0.25, random_state=seed).copy()
        rent["listing_type"] = "rent"; rent["target_price"] = (rent["target_price"] * 0.005).round(-2)
        rent["property_id"] = rent["property_id"] + 10_000_000
        df = pd.concat([df, rent], ignore_index=True)
    return df
