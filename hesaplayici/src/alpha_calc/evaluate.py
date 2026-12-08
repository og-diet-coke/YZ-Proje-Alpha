"""Doğrulama metrikleri ve sızıntısız zaman/property bazlı bölme."""
from __future__ import annotations
import numpy as np
import pandas as pd
from .schema import COLS


def _r2(y, p):
    ss = ((y - p) ** 2).sum(); tot = ((y - y.mean()) ** 2).sum()
    return float(1 - ss / tot) if tot > 0 else float("nan")


def regression_metrics(y_true, y_pred) -> dict:
    y, p = np.asarray(y_true, float), np.asarray(y_pred, float)
    ape = np.abs(p - y) / y
    return {"n": int(len(y)), "mae": float(np.abs(p - y).mean()), "mape": float(ape.mean() * 100),
            "mdape": float(np.median(ape) * 100), "r2": _r2(y, p), "r2_log": _r2(np.log(y), np.log(p)),
            "ppe10": float((ape <= 0.10).mean() * 100), "ppe20": float((ape <= 0.20).mean() * 100)}


def time_group_split(d: pd.DataFrame, c=COLS, frac=(0.70, 0.15)):
    """Zamana göre sırala → eğitim / kalibrasyon / test. Aynı property_id'li ilanlar
    ileri kümelere sızmaz (sızıntı önleme). d.index benzersiz olmalı."""
    order = d.sort_values(c.listed_at, kind="stable").index.to_numpy()  # eşit tarihlerde girdi sırası korunur
    n = len(order); i1, i2 = int(n * frac[0]), int(n * (frac[0] + frac[1]))
    tr, ca, te = list(order[:i1]), list(order[i1:i2]), list(order[i2:])
    if c.property_id in d.columns:
        pid = d[c.property_id]
        seen = set(pid.loc[tr].dropna())
        ca = [i for i in ca if pd.isna(pid[i]) or pid[i] not in seen]
        seen |= set(pid.loc[ca].dropna())
        te = [i for i in te if pd.isna(pid[i]) or pid[i] not in seen]
    return tr, ca, te
