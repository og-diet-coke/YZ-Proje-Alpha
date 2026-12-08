"""Kaggle "Izmir-House-Prices" (MIT, 2024) → eğitim veri çerçevesi (v_training_dataset sütunlarıyla).

Kaynak ve kararlar: veritabani/veri/ilan/KAYNAK.md, docs/hesaplayici/konusma-ozeti.md (10.8).
Bu veri YALNIZCA başlangıç eğitimi içindir; DB'ye ilan olarak yazılmaz.
"""
from __future__ import annotations
import re
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from ..schema import COLS

# Kaggle "left" sütunu → property_types.code. None → eğitime alınmaz (tek konutla karşılaştırılamaz/çok seyrek).
TYPE_MAP = {
    "Daire": "apartment", "Residence": "residence", "Loft": "apartment",
    "Villa": "villa", "Yalı": "villa", "Köşk": "villa",
    "Müstakil": "detached_house", "Köy": "detached_house",
    "Yazlık": "other",
    "Bina": None, "Çiftlik": None, "Dağ": None, "Kooperatif": None, "Prefabrik": None,
}

# 2024 → Ekim 2026 fiyat düzeyi (TCMB KFE İzmir, 2023=100: 230,5 / 137,7). Hesap: KAYNAK.md
KFE_FACTOR_2024_TO_2026_10 = 1.674
ASSUMED_LISTED_AT = "2024-07-01"   # veri setinde tarih yok; yıl ortası


@dataclass(frozen=True)
class Rules:
    ppm2_min: float = 5_000        # 2024 TL/m² — altı kiralık/yanlış giriş
    ppm2_max: float = 500_000
    area_min: float = 20
    area_max: float = 1_000
    age_max: float = 120


@dataclass
class Report:
    n_raw: int = 0
    dropped: dict = field(default_factory=dict)
    n_out: int = 0

    def lines(self) -> list[str]:
        out = [f"ham satır: {self.n_raw}"]
        out += [f"  - {k}: {v}" for k, v in self.dropped.items() if v]
        out.append(f"eğitime giden: {self.n_out}")
        return out


_TR = str.maketrans("İIıŞşĞğÜüÖöÇçÂâÎîÛû", "iiissgguuooccaaiiuu")


def tr_normalize(s) -> str:
    return re.sub(r"\s+", " ", str(s).translate(_TR).lower()).strip()


def load(csv_path: Path, district_ids: dict[str, int], kfe_factor: float = KFE_FACTOR_2024_TO_2026_10,
         rules: Rules = Rules(), seed: int = 2024, c=COLS) -> tuple[pd.DataFrame, Report]:
    """district_ids: {tr_normalize(ilçe adı): districts.id} — DB'den (İzmir, plaka 35)."""
    raw = pd.read_csv(csv_path)
    rep = Report(n_raw=len(raw))
    df = raw.copy()
    for col in ("left", "province", "district"):
        df[col] = df[col].astype(str).str.strip()
    for col in ("price", "area", "age", "room", "salon"):
        df[col] = pd.to_numeric(df[col], errors="coerce")

    def drop(mask, why):
        nonlocal df
        rep.dropped[why] = int(mask.sum())
        df = df[~mask]

    drop(df["province"].map(tr_normalize) != "izmir", "il İzmir değil")
    drop(df[["price", "area"]].isna().any(axis=1), "fiyat/alan boş")
    ptype = df["left"].map(TYPE_MAP)
    drop(~df["left"].isin(TYPE_MAP.keys()), "bilinmeyen tür")
    ptype = df["left"].map(TYPE_MAP)
    drop(ptype.isna(), "kapsam dışı tür (Bina, Çiftlik, Dağ, Kooperatif, Prefabrik)")
    dist = df["district"].map(lambda x: district_ids.get(tr_normalize(x)))
    drop(dist.isna(), "ilçe DB'de yok")
    drop((df["area"] < rules.area_min) | (df["area"] > rules.area_max), f"alan {rules.area_min:g}–{rules.area_max:g} m² dışı")
    drop(df["age"] > rules.age_max, f"bina yaşı > {rules.age_max:g}")
    ppm2 = df["price"] / df["area"]
    drop((ppm2 < rules.ppm2_min) | (ppm2 > rules.ppm2_max), f"m² fiyatı {rules.ppm2_min:,.0f}–{rules.ppm2_max:,.0f} TL dışı")
    key = ["left", "price", "area", "age", "room", "salon", "district"]
    drop(df.duplicated(key, keep="first"), "birebir tekrar eden ilan")

    ptype = df["left"].map(TYPE_MAP)
    out = pd.DataFrame({
        c.listing_id: [f"izmir-kaggle-{i}" for i in df.index],
        c.property_id: [f"izmir-kaggle-{i}" for i in df.index],
        "province_id": 35,
        c.district: df["district"].map(lambda x: district_ids[tr_normalize(x)]).astype(int).to_numpy(),
        c.neighborhood: np.nan,          # veri setinde yok — model ilçe düzeyinde öğrenir
        c.street: np.nan,
        c.prop_type: ptype.to_numpy(),
        c.gross: df["area"].to_numpy(float),   # brüt varsayıldı (KAYNAK.md)
        c.net: np.nan,
        c.age: df["age"].to_numpy(float),
        c.floor: np.nan,                 # veri setinde yok
        c.listing_type: "sale",
        c.listed_at: pd.Timestamp(ASSUMED_LISTED_AT),
        c.target: (df["price"] * kfe_factor).round(-3).to_numpy(float),
        c.target_kind: "asking",
        "floor_applicable": ~ptype.isin(["villa", "detached_house"]).to_numpy(),
    })
    # Tarih yok → zaman bazlı bölme yerine sabit tohumlu rastgele sıra (time_group_split 'stable' sıralar).
    out = out.sample(frac=1.0, random_state=seed).reset_index(drop=True)
    rep.n_out = len(out)
    return out, rep
