"""Aktif modelin nereden yükleneceği.

* **DB modu** (`ALPHA_DATABASE_URL` var): `model_versions` içindeki aktif + varsayılan satış modeli bulunur,
  dosyası Storage'dan indirilir (yerel önbellek: `ALPHA_MODEL_CACHE`). Tahminler bu modelin kimliğiyle kaydedilir.
  Yeni bir model aktifleştirilirse en geç `ALPHA_MODEL_RECHECK_S` saniye sonra devreye girer.
* **Dosya modu** (DB yok — yerel geliştirme): `ALPHA_MODEL_PATH` okunur. Model kimliği olmadığından
  tahmin KAYDEDİLEMEZ; yalnızca "ya olursa" tahmini yapılır.
"""
from __future__ import annotations
import os
import time
from dataclasses import dataclass
from pathlib import Path

from . import storage
from .service import Predictor
from .training import Bundle


class NoModel(Exception):
    """Henüz aktif model yok → API 503 no_model ('veri toplanıyor')."""


@dataclass
class ActiveModel:
    predictor: Predictor
    model_version_id: str | None  # None → dosya modu, kayıt yapılamaz
    source: str


def load_from_file(path: Path) -> ActiveModel:
    if not path.exists():
        raise NoModel(str(path))
    return ActiveModel(Predictor(Bundle.from_json(path.read_text(encoding="utf-8"))), None, f"file:{path.name}")


def load_from_db(conn, listing_type: str = "sale", cache_dir: Path | None = None) -> ActiveModel:
    from . import db
    mv = db.read_active_model(conn, listing_type)
    if mv is None or not mv["artifact_path"]:
        raise NoModel("aktif model yok")
    text = None
    cached = (cache_dir / mv["id"]).with_suffix(".json") if cache_dir else None
    if cached and cached.exists():
        text = cached.read_text(encoding="utf-8")
    if text is None:
        text = storage.download_text(mv["artifact_path"])
        if cached:
            cached.parent.mkdir(parents=True, exist_ok=True)
            cached.write_text(text, encoding="utf-8")
    return ActiveModel(Predictor(Bundle.from_json(text)), mv["id"], f"db:{mv['name']}@{mv['version']}")


class ModelCache:
    """Süreç içi önbellek; DB modunda aktif modelin değişip değişmediğini aralıklarla denetler."""

    def __init__(self, recheck_s: float | None = None):
        self.recheck_s = float(os.getenv("ALPHA_MODEL_RECHECK_S", "300")) if recheck_s is None else recheck_s
        self.current: ActiveModel | None = None
        self.checked_at = 0.0

    def reset(self) -> None:
        self.current, self.checked_at = None, 0.0

    def get(self, connect=None) -> ActiveModel:
        fresh = self.current is not None and time.monotonic() - self.checked_at < self.recheck_s
        if fresh:
            return self.current
        if connect is None:  # dosya modu
            if self.current is None:
                self.current = load_from_file(Path(os.getenv("ALPHA_MODEL_PATH", "models/active.json")))
            self.checked_at = time.monotonic()
            return self.current
        cache_dir = Path(os.getenv("ALPHA_MODEL_CACHE", "/tmp/alpha-models"))
        with connect() as conn:
            from . import db
            mv = db.read_active_model(conn)
            if self.current is None or mv is None or mv["id"] != self.current.model_version_id:
                self.current = load_from_db(conn, cache_dir=cache_dir)
        self.checked_at = time.monotonic()
        return self.current
