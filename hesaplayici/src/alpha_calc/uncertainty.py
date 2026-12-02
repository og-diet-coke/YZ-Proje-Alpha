"""Güven aralığı: split-conformal, log uzayında mutlak artıklar; eksik/doldurulmuş alan sayısına göre kovalı."""
from __future__ import annotations
import math
import numpy as np

STEP = 0.15  # kova verisi yetersizse: q0 * (1 + STEP*k)


def conformal_q(abs_res: np.ndarray, level: float) -> float:
    r = np.sort(np.asarray(abs_res, float)); n = len(r)
    k = math.ceil((n + 1) * level)
    return float(r[k - 1]) if k <= n else float(r[-1])


def calibrate(abs_res, n_imputed, level, scale, min_bucket=30) -> dict:
    """Dönen tablo: {'0': q, '1': q|None, '2': q|None}. Veri çok azsa normal yaklaşıkla yedek."""
    abs_res, k = np.asarray(abs_res, float), np.minimum(np.asarray(n_imputed), 2)
    if len(abs_res) < 20:
        q0 = 1.2816 * scale * 1.5
        return {"0": q0, "1": None, "2": None, "n_cal": int(len(abs_res))}
    tab = {"n_cal": int(len(abs_res))}
    for b in (0, 1, 2):
        sel = abs_res[k == b]
        tab[str(b)] = conformal_q(sel, level) if len(sel) >= min_bucket else None
    if tab["0"] is None:
        tab["0"] = conformal_q(abs_res, level)
    return tab


def q_for(tab: dict, n_imputed: int) -> float:
    b = min(int(n_imputed), 2)
    q = tab.get(str(b))
    q0 = tab["0"]
    return max(q if q is not None else q0 * (1 + STEP * b), q0)
