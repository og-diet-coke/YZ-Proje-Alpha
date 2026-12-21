"""Eğitim hattı: kalite işaretleme → zaman/property bazlı bölme → doldurma → Huber-ridge →
conformal kalibrasyon → test metrikleri → tüm veriyle yeniden uydurma. Çıktı: Bundle (JSON'lanabilir)."""
from __future__ import annotations
import hashlib
import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
import numpy as np
import pandas as pd
from . import __version__
from .evaluate import regression_metrics, time_group_split
from .features import month_index, prepare
from .calibration import RegionCalibration
from .kira import RentRatio
from .models import BaselineStats, RidgeLogModel
from .quality import Imputer, flag_price_outliers
from .schema import COLS, CONFIG
from .uncertainty import calibrate, q_for


class InsufficientData(RuntimeError):
    pass


@dataclass
class Bundle:
    meta: dict
    imputer: Imputer
    baseline: BaselineStats | None
    ridge: RidgeLogModel | None
    q_table: dict | None
    metrics: dict = field(default_factory=dict)
    calibration: RegionCalibration | None = None  # eğitim verisi olmayan iller için fiyat düzeyi (calibration.py)
    rent: RentRatio | None = None                  # kira modeli: satış tahmini × il kira/fiyat oranı (kira.py)

    def to_json(self) -> str:
        def default(o):
            if isinstance(o, (np.integer,)): return int(o)
            if isinstance(o, (np.floating,)): return float(o)
            if isinstance(o, np.ndarray): return o.tolist()
            raise TypeError(type(o))
        return json.dumps({"meta": self.meta, "imputer": self.imputer.to_dict(),
                           "baseline": self.baseline.to_dict() if self.baseline else None,
                           "ridge": self.ridge.to_dict() if self.ridge else None,
                           "q_table": self.q_table, "metrics": self.metrics,
                           "calibration": self.calibration.to_dict() if self.calibration else None,
                           "rent": self.rent.to_dict() if self.rent else None},
                          default=default, ensure_ascii=False)

    @classmethod
    def from_json(cls, s: str) -> "Bundle":
        d = json.loads(s)
        return cls(d["meta"], Imputer.from_dict(d["imputer"]),
                   BaselineStats.from_dict(d["baseline"]) if d["baseline"] else None,
                   RidgeLogModel.from_dict(d["ridge"]) if d["ridge"] else None, d["q_table"], d["metrics"],
                   RegionCalibration.from_dict(d["calibration"]) if d.get("calibration") else None,
                   RentRatio.from_dict(d["rent"]) if d.get("rent") else None)


FEATURE_SPEC = {  # model_versions.feature_spec için; sütun adı/anlamı değişirse YENİ sürüm
    "inputs": ["gross_area_m2", "net_area_m2", "building_age", "floor", "district_id", "neighborhood_id",
               "property_type_code", "listed_at", "target_kind", "listing_type"],
    "target": "log(target_price)",
    "transforms": {"log_gross": "ln(gross_area_m2)", "net_gross_ratio": "net/gross (0.3–1.0)",
                   "floor_cat": "bodrum|zemin|1-3|4-7|8+|uygulanamaz|bilinmiyor",
                   "market_time": "ay indeksi (doğrusal, enflasyon)", "is_final": "target_kind=='final'",
                   "location": "ilçe + mahalle one-hot (hiyerarşik büzülme)"},
}


def _clean(df_raw: pd.DataFrame, c=COLS):
    df = df_raw.copy().reset_index(drop=True)
    for col in (c.gross, c.net, c.age, c.floor, c.target, c.district, c.neighborhood):
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df["t"] = month_index(df[c.listed_at])
    has_area = df[c.gross].notna() | df[c.net].notna()
    impossible = ((df[c.gross] <= 0) | (df[c.net] <= 0) | (df[c.net] > df[c.gross]) | (df[c.age] < 0))
    keep = df[c.target].gt(0) & has_area & ~impossible.fillna(False) & df[c.district].notna()
    return df[keep].reset_index(drop=True), int((~keep).sum())


def _baseline_cv(full: pd.DataFrame, cfg, c, k: int = 5, seed: int = 0) -> dict:
    d = full[full[c.gross].notna()].reset_index(drop=True)
    fold = np.random.default_rng(seed).permutation(len(d)) % k
    pred = np.empty(len(d))
    for f in range(k):
        m = BaselineStats().fit(d[fold != f], cfg.confidence_level, c)
        pred[fold == f] = m.predict_price(d[fold == f], c)
    return regression_metrics(d[c.target].to_numpy(float), pred)


def train(df_raw: pd.DataFrame, cfg=CONFIG, c=COLS, label: str = "draft", listing_type: str = "sale") -> Bundle:
    """listing_type: satış ve kiralık fiyatları ASLA aynı modelde karışmaz (model_versions.listing_type)."""
    n_raw = len(df_raw)
    if c.listing_type in df_raw.columns:
        df_raw = df_raw[df_raw[c.listing_type] == listing_type]
    n_other_type = n_raw - len(df_raw)
    data_hash = None
    if c.listing_id in df_raw.columns:
        data_hash = hashlib.sha256(",".join(sorted(map(str, df_raw[c.listing_id]))).encode()).hexdigest()
    df, n_dropped = _clean(df_raw, c)
    qf = flag_price_outliers(df, c, cfg)
    df = df.drop(columns=[x for x in qf.columns if x in df.columns]).join(qf)  # görünümün kendi sütunuyla çakışma
    n_excl = int(df["excluded_from_training"].sum())
    use = df[~df["excluded_from_training"]].reset_index(drop=True)
    n = len(use)
    if n < cfg.min_rows_baseline:
        raise InsufficientData(f"Eğitim için {n} kullanılabilir kayıt var; en az {cfg.min_rows_baseline} gerekir.")

    meta = {"label": label, "code_version": __version__, "trained_at": datetime.now(timezone.utc).isoformat(),
            "listing_type": listing_type, "n_raw": n_raw, "n_other_listing_type": n_other_type,
            "data_hash": data_hash, "n_dropped_invalid": n_dropped, "n_excluded_outliers": n_excl,
            "n_train_total": n, "t_ref": float(use["t"].max()),
            "kind_counts": use[c.target_kind].value_counts().to_dict(),
            "confidence_level": cfg.confidence_level, "feature_spec": FEATURE_SPEC}

    imp_all = Imputer(c).fit(use)
    full = imp_all.transform(use)
    baseline = BaselineStats().fit(full[full[c.gross].notna()], cfg.confidence_level, c)

    if n < cfg.min_rows_regression:
        meta["tier"] = "baseline"
        return Bundle(meta, imp_all, baseline, None, None, {"cv": _baseline_cv(full, cfg, c)})

    tr, ca, te = time_group_split(use, c)
    imp = Imputer(c).fit(use.loc[tr])

    def frame(idx, imputer):
        d2 = imputer.transform(use.loc[idx])
        d2 = d2[d2[c.gross].notna()]
        P = prepare(d2, d2["t"], d2[c.target_kind] == "final", c)
        return d2, P, np.log(d2[c.target].to_numpy(float))

    d_tr, P_tr, y_tr = frame(tr, imp)
    m_split = RidgeLogModel().fit(P_tr, y_tr, cfg)
    d_ca, P_ca, y_ca = frame(ca, imp)
    d_te, P_te, y_te = frame(te, imp)
    res_ca = np.abs(y_ca - m_split.predict_log(P_ca))
    q_tab = calibrate(res_ca, d_ca["imputed_fields"].map(len), cfg.confidence_level, m_split.scale)
    pred_ca, pred_te = np.exp(m_split.predict_log(P_ca)), np.exp(m_split.predict_log(P_te))
    q_te = np.array([q_for(q_tab, k) for k in d_te["imputed_fields"].map(len)])
    cover = float((np.abs(y_te - np.log(pred_te)) <= q_te).mean())
    metrics = {"validation": regression_metrics(np.exp(y_ca), pred_ca),
               "test": {**regression_metrics(np.exp(y_te), pred_te), "interval_coverage": cover}}

    # Nihai model: tüm temiz veriyle yeniden uydur (zaman trendi için en güncel veri önemli).
    d_all, P_all, y_all = frame(use.index, imp_all)
    ridge = RidgeLogModel().fit(P_all, y_all, cfg)
    meta.update(tier="regression", n_train_split=len(d_tr), n_calibration=len(d_ca), n_test=len(d_te),
                metrics_note="Metrikler bölünmüş (zaman bazlı) modele aittir; nihai model tüm veriyle yeniden uydurulmuştur.")
    return Bundle(meta, imp_all, baseline, ridge, q_tab, metrics)
