"""Supabase Storage (özel `models` kovası) için en küçük REST istemcisi — yalnızca standart kütüphane.

Kova özeldir ve politikası yoktur: yalnızca gizli (service_role / secret) anahtar okuyup yazabilir.
Anahtar ortam değişkeninden (`ALPHA_SUPABASE_SERVICE_KEY`) gelir; depoya, günlüğe veya tarayıcıya gitmez.
`artifact_path` biçimi: `<kova>/<ad>/<sürüm>.json` (ör. `models/price_sale/0.1.0.json`).
"""
from __future__ import annotations
import os
import urllib.error
import urllib.parse
import urllib.request


class StorageError(RuntimeError):
    pass


def _cfg() -> tuple[str, str]:
    url = (os.getenv("ALPHA_SUPABASE_URL") or "").rstrip("/")
    key = os.getenv("ALPHA_SUPABASE_SERVICE_KEY") or ""
    if not url or not key:
        raise StorageError("ALPHA_SUPABASE_URL ve ALPHA_SUPABASE_SERVICE_KEY gerekli")
    return url, key


def _headers(key: str) -> dict:
    h = {"apikey": key}
    if key.startswith("eyJ"):  # eski service_role anahtarı bir JWT'dir; yeni 'sb_secret_' anahtarları yalnızca apikey ister
        h["Authorization"] = f"Bearer {key}"
    return h


def _object_url(base: str, artifact_path: str) -> str:
    bucket, _, name = artifact_path.partition("/")
    if not bucket or not name or ".." in artifact_path:
        raise StorageError(f"geçersiz artifact_path: {artifact_path!r}")
    return f"{base}/storage/v1/object/{urllib.parse.quote(bucket)}/{urllib.parse.quote(name)}"


def download_text(artifact_path: str, timeout: float = 20) -> str:
    base, key = _cfg()
    req = urllib.request.Request(_object_url(base, artifact_path), headers=_headers(key))
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        raise StorageError(f"indirme başarısız ({e.code})") from None


def upload_text(artifact_path: str, text: str, timeout: float = 30) -> None:
    """Var olan dosyanın üzerine YAZMAZ (x-upsert: false): yayımlanmış model dosyası değişmemeli."""
    base, key = _cfg()
    req = urllib.request.Request(_object_url(base, artifact_path), data=text.encode("utf-8"), method="POST",
                                 headers={**_headers(key), "Content-Type": "application/json", "x-upsert": "false"})
    try:
        with urllib.request.urlopen(req, timeout=timeout):
            pass
    except urllib.error.HTTPError as e:
        raise StorageError(f"yükleme başarısız ({e.code})") from None
