"""Özellik hazırlama: zaman indeksi, kat kategorisi, model girdi çerçevesi."""
from __future__ import annotations
import numpy as np
import pandas as pd
from .schema import COLS, FLOOR_NOT_APPLICABLE_TYPES

FLOOR_CATS = ("bodrum", "zemin", "1-3", "4-7", "8+", "uygulanamaz", "bilinmiyor")


def month_index(s: pd.Series) -> pd.Series:
    d = pd.to_datetime(s)
    return (d.dt.year * 12 + d.dt.month - 1).astype("float64")


def floor_not_applicable(df: pd.DataFrame, c=COLS) -> pd.Series:
    if "floor_applicable" in df.columns:
        return ~df["floor_applicable"].fillna(True).astype(bool)
    if c.prop_type in df.columns:
        return df[c.prop_type].isin(FLOOR_NOT_APPLICABLE_TYPES)
    return pd.Series(False, index=df.index)


def floor_category(df: pd.DataFrame, c=COLS) -> pd.Series:
    """negatif=bodrum, 0=zemin (README karar 7). Uygulanamaz ≠ bilinmiyor."""
    fl = pd.to_numeric(df[c.floor], errors="coerce")
    out = pd.Series("bilinmiyor", index=df.index, dtype=object)
    out[fl < 0] = "bodrum"
    out[fl == 0] = "zemin"
    out[(fl >= 1) & (fl <= 3)] = "1-3"
    out[(fl >= 4) & (fl <= 7)] = "4-7"
    out[fl >= 8] = "8+"
    out[floor_not_applicable(df, c)] = "uygulanamaz"
    return out


def prepare(df: pd.DataFrame, t, is_final, c=COLS) -> pd.DataFrame:
    """Doldurulmuş çerçeveden model girdi çerçevesi (log-alan, oran, kategoriler)."""
    gross = df[c.gross].astype(float)
    ptype = df[c.prop_type] if c.prop_type in df.columns else pd.Series(np.nan, index=df.index)
    return pd.DataFrame({
        "log_gross": np.log(gross),
        "net_gross_ratio": (df[c.net].astype(float) / gross).clip(0.3, 1.0),
        "building_age": df[c.age].astype(float),
        "market_time": pd.Series(t, index=df.index, dtype="float64"),
        "is_final": pd.Series(is_final, index=df.index).astype(float),
        "district": df[c.district].astype(float),
        "neighborhood": df[c.neighborhood].astype(float),
        "floor_cat": floor_category(df, c),
        "property_type": ptype,
    }, index=df.index)
