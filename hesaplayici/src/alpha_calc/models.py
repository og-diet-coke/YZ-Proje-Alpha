"""Modeller: BaselineStats (yedek) ve RidgeLogModel (ana). Yalnızca numpy/pandas.

Neden kendi ridge'imiz: (1) blok bazlı ceza (konum hiyerarşisi için), (2) Huber ağırlıklarıyla
sağlamlık (IRLS), (3) katsayılar düz JSON — pickle yok, katkılar tam ve şeffaf hesaplanır.
Tahmin log(fiyat) uzayındadır; katkılar log uzayında toplamsaldır.
"""
from __future__ import annotations
import numpy as np
import pandas as pd
from .features import FLOOR_CATS
from .schema import COLS, CONFIG

NUM = ("log_gross", "net_gross_ratio", "building_age", "market_time", "is_final")
CATS = ("district", "neighborhood", "floor_cat", "property_type")
GROUP_OF = {
    "log_gross": "gross_area", "net_gross_ratio": "net_gross_ratio", "building_age": "building_age",
    "market_time": "market_time", "is_final": "price_basis",
    "district": "location", "neighborhood": "location", "floor_cat": "floor", "property_type": "property_type",
}
HIDDEN_GROUPS = {"market_time", "price_basis"}  # referans = güncel piyasa + istenen fiyat türü → katkı 0


def _degenerate(std: float, mean: float) -> bool:
    """Eğitimde fiilen sabit olan sayısal özellik. Sabit sütunun std'si kayan nokta hatası yüzünden tam 0 değil
    ~1e-16 çıkabilir; ona bölmek katsayıyı patlatır (2026-12-13 hatası: İzmir verisinde net alan yok → oran hep
    0,85; kullanıcı net alan girince tahmin 0 TL). Böyle özellik modelden etkisiz bırakılır."""
    return not np.isfinite(std) or std <= 1e-9 * max(1.0, abs(mean))


class Design:
    def fit(self, P: pd.DataFrame, cfg=CONFIG) -> "Design":
        self.num_mean = {k: float(P[k].mean()) for k in NUM}
        raw = {k: float(P[k].std(ddof=0)) for k in NUM}
        self.degenerate = sorted(k for k in NUM if _degenerate(raw[k], self.num_mean[k]))
        self.num_std = {k: (1.0 if k in self.degenerate else raw[k]) for k in NUM}
        self.cats = {
            "district": sorted(int(x) for x in P["district"].dropna().unique()),
            "neighborhood": sorted(int(x) for x in P["neighborhood"].dropna().unique()),
            "floor_cat": list(FLOOR_CATS),
            "property_type": sorted(str(x) for x in P["property_type"].dropna().unique()),
        }
        self._index(cfg)
        return self

    def _index(self, cfg=CONFIG):
        pen_cat = {"district": cfg.pen_district, "neighborhood": cfg.pen_neighborhood,
                   "floor_cat": cfg.pen_other_cat, "property_type": cfg.pen_other_cat}
        self.names, self.src, self.pen = [], [], []
        for k in NUM:
            self.names.append(k); self.src.append(k); self.pen.append(cfg.pen_numeric)
        for k in CATS:
            for cat in self.cats[k]:
                self.names.append(f"{k}={cat}"); self.src.append(k); self.pen.append(pen_cat[k])
        self.groups = [GROUP_OF[s] for s in self.src]

    def transform(self, P: pd.DataFrame) -> np.ndarray:
        cols = [(P[k].to_numpy(float) - self.num_mean[k]) / self.num_std[k] for k in NUM]
        for k in CATS:
            for cat in self.cats[k]:
                cols.append((P[k] == cat).to_numpy(float))
        return np.column_stack(cols)

    def to_dict(self):
        return {"num_mean": self.num_mean, "num_std": self.num_std, "cats": self.cats, "degenerate": self.degenerate}

    @classmethod
    def from_dict(cls, d, cfg=CONFIG):
        o = cls(); o.num_mean, o.cats = d["num_mean"], d["cats"]
        # Eski model dosyaları (≤0.1.1) "degenerate" içermez: std'den yeniden tespit edilir.
        o.degenerate = sorted(set(d.get("degenerate", [])) |
                              {k for k in NUM if _degenerate(float(d["num_std"][k]), float(d["num_mean"][k]))})
        o.num_std = {k: (1.0 if k in o.degenerate else float(d["num_std"][k])) for k in NUM}
        o._index(cfg); return o

    def degenerate_columns(self) -> list[int]:
        return [self.names.index(k) for k in self.degenerate]


def _ridge_irls(X, y, pen, c=CONFIG.huber_c, n_iter=50):
    """Ağırlıklı ridge (kesişim cezasız) + Huber IRLS. pen: sütun başına 'gözlem-eşdeğeri' ceza."""
    w = np.ones(len(y))
    for _ in range(n_iter):
        sw = w.sum()
        xm = (w[:, None] * X).sum(0) / sw
        ym = (w * y).sum() / sw
        Xc, yc = X - xm, y - ym
        A = (Xc * w[:, None]).T @ Xc + np.diag(pen)
        beta = np.linalg.solve(A, (Xc * w[:, None]).T @ yc)
        icpt = ym - xm @ beta
        r = y - (icpt + X @ beta)
        s = max(1.4826 * np.median(np.abs(r - np.median(r))), 1e-6)
        u = np.abs(r) / s
        w_new = np.where(u <= c, 1.0, c / u)
        done = np.max(np.abs(w_new - w)) < 1e-5
        w = w_new
        if done:
            break
    return beta, float(icpt), xm, float(s)


class RidgeLogModel:
    def fit(self, P: pd.DataFrame, y_log: np.ndarray, cfg=CONFIG) -> "RidgeLogModel":
        self.design = Design().fit(P, cfg)
        X = self.design.transform(P)
        self.coef, self.intercept, self.x_mean, self.scale = _ridge_irls(
            X, np.asarray(y_log, float), np.array(self.design.pen), cfg.huber_c)
        self._zero_degenerate()
        self.t_ref = float(P["market_time"].max())
        return self

    def predict_log(self, P: pd.DataFrame) -> np.ndarray:
        return self.intercept + self.design.transform(P) @ self.coef

    def explain(self, P1: pd.DataFrame, is_final: bool):
        """Tek satır için tam toplamsal ayrışım (log uzayı).
        Referans: eğitim ortalaması taşınmaz, güncel piyasa zamanı, istenen fiyat türü.
        log_tahmin = base_log + sum(katkılar)."""
        d = self.design
        z = d.transform(P1)[0]
        zref = self.x_mean.copy()
        zref[d.names.index("market_time")] = (self.t_ref - d.num_mean["market_time"]) / d.num_std["market_time"]
        zref[d.names.index("is_final")] = (float(is_final) - d.num_mean["is_final"]) / d.num_std["is_final"]
        contrib = self.coef * (z - zref)
        groups: dict[str, float] = {}
        for g, v in zip(d.groups, contrib):
            groups[g] = groups.get(g, 0.0) + float(v)
        base = float(self.intercept + self.coef @ zref)
        return base, {g: v for g, v in groups.items() if g not in HIDDEN_GROUPS}

    def known(self, col: str, value) -> bool:
        return value is not None and not pd.isna(value) and int(value) in set(self.design.cats[col])

    def to_dict(self):
        return {"design": self.design.to_dict(), "coef": self.coef.tolist(), "intercept": self.intercept,
                "x_mean": self.x_mean.tolist(), "scale": self.scale, "t_ref": self.t_ref}

    @classmethod
    def from_dict(cls, d, cfg=CONFIG):
        o = cls(); o.design = Design.from_dict(d["design"], cfg)
        o.coef, o.x_mean = np.array(d["coef"]), np.array(d["x_mean"])
        o.intercept, o.scale, o.t_ref = d["intercept"], d["scale"], d["t_ref"]
        o._zero_degenerate()
        return o

    def _zero_degenerate(self) -> None:
        """Sabit özelliğin katsayısı 0: eğitimde bilgi taşımadı, tahminde de etkisi olmamalı.
        Eğitim satırlarında sütun sabit (= x_mean) olduğundan β·(z − x̄) zaten 0'dı; kesişimdeki −β·x̄ payı
        geri eklenir → eğitim verisi üzerindeki tahminler birebir aynı kalır."""
        for i in self.design.degenerate_columns():
            self.intercept = float(self.intercept + self.coef[i] * self.x_mean[i])
            self.coef[i] = 0.0
            self.x_mean[i] = 0.0


class BaselineStats:
    """Yedek tahmin (veri azken): zamandan arındırılmış log(fiyat/m²) medyanı,
    mahalle → ilçe → genel hiyerarşisinde büzülmeli (shrinkage). Fiyat türünü ayırt etmez."""
    K = 10

    def fit(self, d: pd.DataFrame, level: float, c=COLS) -> "BaselineStats":
        lp = np.log(d[c.target] / d[c.gross])
        t = d["t"]
        mm = lp.groupby(t).median().dropna()
        self.slope = float(np.polyfit(mm.index.values, mm.values, 1)[0]) if len(mm) >= 3 else 0.0
        self.t_ref = float(t.max())
        adj = lp + self.slope * (self.t_ref - t)
        self.g = float(adj.median())
        self.median_gross = float(d[c.gross].median())
        K = self.K
        gd = adj.groupby(d[c.district]).agg(["median", "count"])
        self.dist = {int(k): float((r["median"] * r["count"] + K * self.g) / (r["count"] + K)) for k, r in gd.iterrows()}
        parent = d.drop_duplicates(c.neighborhood).set_index(c.neighborhood)[c.district]
        gn = adj.groupby(d[c.neighborhood]).agg(["median", "count"])
        self.nb = {}
        for k, r in gn.iterrows():
            p = self.dist.get(int(parent.get(k)), self.g) if not pd.isna(parent.get(k)) else self.g
            self.nb[int(k)] = float((r["median"] * r["count"] + K * p) / (r["count"] + K))
        est = self._est(d[c.district], d[c.neighborhood])
        self.q = float(np.quantile(np.abs(adj - est), level)) * 1.3  # örneklem içi iyimserlik payı
        return self

    def _est(self, district, neighborhood) -> pd.Series:
        e = neighborhood.map(self.nb)
        return e.fillna(district.map(self.dist)).fillna(self.g)

    def predict_price(self, d: pd.DataFrame, c=COLS) -> np.ndarray:
        """Satır başına fiyat; her satırın KENDİ ayına göre (CV değerlendirmesi için)."""
        lp = np.log(d[c.gross].astype(float)) + self._est(d[c.district], d[c.neighborhood]) - self.slope * (self.t_ref - d["t"])
        return np.exp(lp).to_numpy()

    def explain(self, gross: float, district, neighborhood):
        est = float(self._est(pd.Series([district]), pd.Series([neighborhood])).iloc[0])
        base = self.g + np.log(self.median_gross)
        return base, {"gross_area": float(np.log(gross) - np.log(self.median_gross)), "location": est - self.g}

    def to_dict(self):
        return {k: getattr(self, k) for k in ("slope", "t_ref", "g", "median_gross", "dist", "nb", "q")}

    @classmethod
    def from_dict(cls, d):
        o = cls()
        for k, v in d.items():
            setattr(o, k, {int(a): b for a, b in v.items()} if k in ("dist", "nb") else v)
        return o
