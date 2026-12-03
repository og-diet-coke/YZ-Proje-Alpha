"""Supabase oturum anahtarı (JWT) doğrulaması.

Web, Supabase Auth'tan aldığı erişim anahtarını `Authorization: Bearer <jwt>` ile gönderir.
İki doğrulama yolu desteklenir (hangisinin kullanılacağı Supabase projesinin ayarına bağlıdır):

* **Asimetrik imza anahtarları (önerilen, yeni projelerde varsayılan):** `ALPHA_SUPABASE_URL` verilir;
  açık anahtarlar `<url>/auth/v1/.well-known/jwks.json` adresinden alınır ve önbelleğe konur. Gizli bilgi gerekmez.
* **Eski ortak gizli anahtar (HS256):** `ALPHA_JWT_SECRET` verilir (Supabase → JWT Keys → Legacy JWT secret).
  Bu bir SIRDIR: yalnızca ortam değişkeni / Secret Manager; depoya konmaz.

Her iki yolda da imza, süre (`exp`), hedef kitle (`aud = authenticated`) ve — URL verildiyse —
yayıncı (`iss = <url>/auth/v1`) denetlenir. Hata ayrıntısı istemciye sızdırılmaz.
"""
from __future__ import annotations
import os
from dataclasses import dataclass
from functools import lru_cache

import jwt

ASYMMETRIC_ALGS = ["RS256", "ES256", "EdDSA"]


class AuthError(Exception):
    """Anahtar yok/geçersiz/süresi dolmuş → 401."""


class AuthNotConfigured(Exception):
    """Sunucuda doğrulama ayarı yok → 503 (kapalı-başarısız)."""


@dataclass(frozen=True)
class AuthConfig:
    supabase_url: str | None
    jwt_secret: str | None
    audience: str = "authenticated"
    leeway_s: int = 30

    @classmethod
    def from_env(cls) -> "AuthConfig":
        url = (os.getenv("ALPHA_SUPABASE_URL") or "").rstrip("/") or None
        return cls(supabase_url=url, jwt_secret=os.getenv("ALPHA_JWT_SECRET") or None,
                   audience=os.getenv("ALPHA_JWT_AUDIENCE", "authenticated"))

    @property
    def issuer(self) -> str | None:
        return f"{self.supabase_url}/auth/v1" if self.supabase_url else None

    @property
    def configured(self) -> bool:
        return bool(self.supabase_url or self.jwt_secret)


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)


def verify_token(token: str, cfg: AuthConfig, jwks_client: jwt.PyJWKClient | None = None) -> dict:
    """Geçerliyse JWT içeriğini (claims) döndürür; `sub` = Supabase kullanıcı kimliği (profiles.id)."""
    if not cfg.configured:
        raise AuthNotConfigured("JWT doğrulaması yapılandırılmamış")
    if not token:
        raise AuthError("anahtar yok")
    try:
        alg = jwt.get_unverified_header(token).get("alg")
    except jwt.PyJWTError as e:
        raise AuthError("biçim hatalı") from e

    opts = {"require": ["exp", "sub", "aud"]}
    common = dict(audience=cfg.audience, issuer=cfg.issuer, leeway=cfg.leeway_s, options=opts)
    try:
        if alg == "HS256":
            if not cfg.jwt_secret:
                raise AuthError("HS256 anahtarı kabul edilmiyor")
            claims = jwt.decode(token, cfg.jwt_secret, algorithms=["HS256"], **common)
        elif alg in ASYMMETRIC_ALGS:
            if not (cfg.supabase_url or jwks_client):
                raise AuthError("asimetrik anahtar kabul edilmiyor")
            client = jwks_client or _jwks_client(f"{cfg.supabase_url}/auth/v1/.well-known/jwks.json")
            key = client.get_signing_key_from_jwt(token).key
            claims = jwt.decode(token, key, algorithms=ASYMMETRIC_ALGS, **common)
        else:  # 'none' dahil her şey reddedilir
            raise AuthError("desteklenmeyen algoritma")
    except jwt.PyJWTError as e:
        raise AuthError("geçersiz anahtar") from e

    if claims.get("role") != "authenticated":  # anon / service_role anahtarları kullanıcı yerine geçemez
        raise AuthError("kullanıcı oturumu değil")
    return claims


def bearer(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AuthError("Bearer anahtarı yok")
    return authorization.split(" ", 1)[1].strip()
