"""Supabase Storage (özel `models` kovası) için en küçük REST istemcisi — yalnızca standart kütüphane.

Kova özeldir ve politikası yoktur: yalnızca gizli (service_role / secret) anahtar okuyup yazabilir.
Anahtar ortam değişkeninden (`ALPHA_SUPABASE_SERVICE_KEY`) gelir; depoya, günlüğe veya tarayıcıya gitmez.
`artifact_path` biçimi: `<kova>/<ad>/<sürüm>.json` (ör. `models/price_sale/0.1.0.json`).
"""
from __future__ import annotations
import os
import re
import urllib.error
import urllib.parse
import urllib.request


class StorageError(RuntimeError):
    pass


def config_problems(url: str, key: str) -> list[str]:
    """Ayar biçimi denetimi. Mesajlar anahtarın değerini ASLA içermez (yalnızca türü/uzunluğu)."""
    p = []
    if not url:
        p.append("ALPHA_SUPABASE_URL tanımlı değil")
    elif not re.fullmatch(r"https://[A-Za-z0-9.-]+", url):
        p.append("ALPHA_SUPABASE_URL biçimi hatalı: 'https://<proje-kimliği>.supabase.co' olmalı "
                 "(sonunda yol/boşluk/yer tutucu '…' olmamalı)")
    if not key:
        p.append("ALPHA_SUPABASE_SERVICE_KEY tanımlı değil")
    else:
        if any(ord(ch) > 127 for ch in key):
            p.append("ALPHA_SUPABASE_SERVICE_KEY Türkçe/özel karakter içeriyor (ör. belgelerdeki '…' yer tutucusu "
                     "kopyalanmış olabilir) — Supabase'den anahtarın tamamını yeniden kopyalayın")
        if re.search(r"\s", key):
            p.append("ALPHA_SUPABASE_SERVICE_KEY içinde boşluk var")
        if not (key.startswith("sb_secret_") or key.startswith("eyJ")):
            p.append("ALPHA_SUPABASE_SERVICE_KEY 'sb_secret_' (yeni) ya da 'eyJ' (eski service_role) ile başlamalı"
                     + (" — bu bir publishable anahtar; gizli (secret) anahtar gerekli" if key.startswith("sb_publishable_") else ""))
        elif len(key) < 30:
            p.append(f"ALPHA_SUPABASE_SERVICE_KEY çok kısa ({len(key)} karakter) — eksik kopyalanmış olabilir")
    return p


def _cfg() -> tuple[str, str]:
    url = (os.getenv("ALPHA_SUPABASE_URL") or "").strip().rstrip("/")
    key = (os.getenv("ALPHA_SUPABASE_SERVICE_KEY") or "").strip()
    problems = config_problems(url, key)
    if problems:
        raise StorageError("; ".join(problems))
    return url, key


def check_access(bucket: str = "models", timeout: float = 15) -> str:
    """SALT-OKUNUR: anahtarın kovayı görebildiğini doğrular (hiçbir şey yazmaz)."""
    base, key = _cfg()
    req = urllib.request.Request(f"{base}/storage/v1/bucket/{urllib.parse.quote(bucket)}", headers=_headers(key))
    try:
        with urllib.request.urlopen(req, timeout=timeout):
            return f"'{bucket}' kovasına erişim var"
    except urllib.error.HTTPError as e:
        hint = {400: "anahtar geçersiz ya da kova yok", 401: "anahtar reddedildi", 403: "anahtar reddedildi",
                404: "kova bulunamadı"}.get(e.code, "")
        raise StorageError(f"Storage erişimi başarısız ({e.code}{': ' + hint if hint else ''})") from None
    except urllib.error.URLError as e:
        raise StorageError(f"Supabase adresine ulaşılamadı ({e.reason})") from None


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
