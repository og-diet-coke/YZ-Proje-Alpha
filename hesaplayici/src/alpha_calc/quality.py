"""Veri kalitesi: uç fiyat işaretleme (silmez) ve hiyerarşik eksik değer doldurma."""
from __future__ import annotations
import numpy as np
import pandas as pd
from .features import month_index, floor_category
from .schema import COLS, CONFIG


def flag_price_outliers(df: pd.DataFrame, c=COLS, cfg=CONFIG) -> pd.DataFrame:
    """log(fiyat/m²) üzerinde, zamandan arındırılmış, grup içi IQR.

    Grup seçimi: mahalle (n>=min_group) → ilçe → genel. Çıktı:
      quality_flags: ['ppm2_suspect_high', 'ppm2_extreme_low', ...]
      excluded_from_training: yalnızca 'extreme' için True. Kayıt silinmez.
    """
    area = df[c.gross].where(df[c.gross].notna(), df[c.net] / 0.85)
    lp = np.log(df[c.target] / area)
    t = month_index(df[c.listed_at])
    mm = lp.groupby(t).median().dropna()
    slope = float(np.polyfit(mm.index.values, mm.values, 1)[0]) if len(mm) >= 3 else 0.0
    adj = lp - slope * (t - t.mean())

    q1 = pd.Series(adj.quantile(0.25), index=df.index)
    q3 = pd.Series(adj.quantile(0.75), index=df.index)
    for key in (c.district, c.neighborhood):  # kabadan inceye; ince grup üzerine yazar
        if key not in df.columns:
            continue
        g = adj.groupby(df[key])
        st = pd.DataFrame({"n": g.count(), "q1": g.quantile(0.25), "q3": g.quantile(0.75)})
        st = st[st["n"] >= cfg.min_group]
        m1, m3 = df[key].map(st["q1"]), df[key].map(st["q3"])
        ok = m1.notna()
        q1, q3 = q1.where(~ok, m1), q3.where(~ok, m3)

    iqr = (q3 - q1).clip(lower=0.05)  # sıfır yayılımda her şeyi aykırı saymasın
    hi_s, lo_s = q3 + cfg.k_suspect * iqr, q1 - cfg.k_suspect * iqr
    hi_e, lo_e = q3 + cfg.k_extreme * iqr, q1 - cfg.k_extreme * iqr
    masks = {
        "ppm2_suspect_high": ((adj > hi_s) & (adj <= hi_e)).to_numpy(),
        "ppm2_suspect_low": ((adj < lo_s) & (adj >= lo_e)).to_numpy(),
        "ppm2_extreme_high": (adj > hi_e).to_numpy(),
        "ppm2_extreme_low": (adj < lo_e).to_numpy(),
    }
    flags = [[k for k, m in masks.items() if m[i]] for i in range(len(df))]
    excluded = masks["ppm2_extreme_high"] | masks["ppm2_extreme_low"]
    return pd.DataFrame({"quality_flags": flags, "excluded_from_training": excluded}, index=df.index)


class Imputer:
    """Hiyerarşik doldurma: mahalle → ilçe → genel medyan. Doldurma + bayraklama.

    - brüt/net: biri eksikse net/brüt oranı medyanıyla diğeri türetilir
    - bina yaşı: grup medyanı
    - kat: DOLDURULMAZ ('bilinmiyor' kategorisi); mahalle: DOLDURULMAZ (ilçe etkisine düşer)
    Sonuç sütunları: imputed_fields (değer yerine konan), missing_fields (kullanıcıdan gelmeyen).
    """
    MIN_CELL = 5

    def __init__(self, c=COLS):
        self.c = c
        self.ratio: dict = {}
        self.age: dict = {}

    def _tables(self, df, v):
        c = self.c
        t = {"global": float(v.median()) if v.notna().any() else float("nan")}
        for key in (c.district, c.neighborhood):
            g = v.groupby(df[key]).agg(["median", "count"])
            g = g[g["count"] >= self.MIN_CELL]
            t[key] = {int(k): float(x) for k, x in g["median"].items()}
        return t

    def fit(self, df: pd.DataFrame) -> "Imputer":
        c = self.c
        ratio = df[c.net] / df[c.gross]
        ratio = ratio.where(ratio.between(0.3, 1.0))
        self.ratio = self._tables(df, ratio)
        if np.isnan(self.ratio["global"]):  # veride hiç net alan yok → belgelenmiş varsayılan
            from .schema import CONFIG
            self.ratio["global"] = CONFIG.default_net_gross_ratio
            self.ratio["default_used"] = True
        self.age = self._tables(df, df[c.age])
        return self

    def _lookup(self, df, tab) -> pd.Series:
        c = self.c
        v = df[c.neighborhood].map(tab[c.neighborhood])
        v = v.fillna(df[c.district].map(tab[c.district]))
        return v.fillna(tab["global"])

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        c = self.c
        out = df.copy()
        g0, n0, a0 = out[c.gross].isna(), out[c.net].isna(), out[c.age].isna()
        fl_missing = (floor_category(out, c) == "bilinmiyor").to_numpy()
        nb_missing = out[c.neighborhood].isna().to_numpy()
        ptype_missing = (out[c.prop_type].isna().to_numpy() if c.prop_type in out.columns
                         else np.zeros(len(out), bool))
        ratio_hat, age_hat = self._lookup(out, self.ratio), self._lookup(out, self.age)

        gm, nm = g0 & ~n0, n0 & ~g0
        out.loc[gm, c.gross] = (out[c.net] / ratio_hat)[gm]
        out.loc[nm, c.net] = (out[c.gross] * ratio_hat)[nm]
        out.loc[a0, c.age] = age_hat[a0]

        imp_names = [c.gross, c.net, c.age]
        imp = np.column_stack([gm.to_numpy(), nm.to_numpy(), a0.to_numpy()])
        out["imputed_fields"] = [[n for n, m in zip(imp_names, r) if m] for r in imp]
        # 'missing' = kullanıcıdan gelmeyen; her ikisi de eksikse ikisi de listelenir
        mnames = [c.gross, c.net, c.age, c.floor, c.neighborhood, c.prop_type]
        mm = np.column_stack([g0.to_numpy(), n0.to_numpy(), a0.to_numpy(), fl_missing, nb_missing, ptype_missing])
        out["missing_fields"] = [[n for n, m in zip(mnames, r) if m] for r in mm]
        return out

    def to_dict(self):
        return {"ratio": self.ratio, "age": self.age}

    @classmethod
    def from_dict(cls, d, c=COLS):
        o = cls(c)
        for name in ("ratio", "age"):
            t = d[name]
            setattr(o, name, {"global": t["global"],
                              c.district: {int(k): v for k, v in t[c.district].items()},
                              c.neighborhood: {int(k): v for k, v in t[c.neighborhood].items()},
                              **({"default_used": True} if t.get("default_used") else {})})
        return o
