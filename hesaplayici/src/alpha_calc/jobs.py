"""Zamanlanabilir işler: uç değer işaretleme, eğitim + yayın. (DB'ye karşı çalıştırılmadı.)"""
from __future__ import annotations
import pandas as pd
from . import db
from .quality import flag_price_outliers
from .schema import COLS, CONFIG
from .training import _clean, train


def flag_outliers(conn, listing_type: str = "sale", cfg=CONFIG, c=COLS) -> int:
    df = db.read_listings_for_flagging(conn, listing_type)
    reason = df["exclusion_reason"].fillna("")
    manual = df["excluded_from_training"] & ~reason.str.startswith("auto:")  # el ile dışlananlara dokunma
    df = df[~manual]
    clean, _ = _clean(df, c)
    qf = flag_price_outliers(clean, c, cfg)
    rows = []
    for lid, flags, excl in zip(clean[c.listing_id], qf["quality_flags"], qf["excluded_from_training"]):
        why = "auto:" + ",".join(f for f in flags if "extreme" in f) if excl else None
        rows.append((flags, bool(excl), why, lid))
    db.write_listing_flags(conn, rows)
    return len(rows)


def train_and_register(conn, listing_type: str = "sale", name: str = "price_sale", version: str = "0.1.0",
                       artifact_path: str | None = None, label: str | None = None):
    """Eğit → model dosyasını (artifact) yükle → taslak + metrikler kaydet. Aktifleştirme AYRI ve bilinçli adım."""
    df = db.read_training_dataset(conn, listing_type)
    bundle = train(df, label=label or f"{name}-{version}", listing_type=listing_type)
    mv_id = db.register_model(conn, bundle, name, version, artifact_path)
    return bundle, mv_id
