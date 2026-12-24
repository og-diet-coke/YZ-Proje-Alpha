"""FastAPI kabuğu. Çekirdek (service.py) web/DB'den bağımsızdır; bu dosya yalnızca ince bir adaptördür.

Çalıştırma (yerel, DB'siz, kimlik denetimi kapalı):  ALPHA_DEV=1 uvicorn alpha_calc.api:app --reload
Ortam değişkenleri için: ../.env.example

İki tahmin biçimi:
* `property_id` ile (web'in ana akışı): taşınmaz DB'den okunur — yalnızca sahibi/oluşturanı/personel —,
  tahmin yapılır ve `predictions` + `prediction_contributions`'a KAYDEDİLİR. Yanıtta `prediction_id` döner.
* Değerler gövdede ("ya olursa"): tahmin yapılır, KAYDEDİLMEZ (`saved: false`).
"""
from __future__ import annotations
import logging
import os
import uuid
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import __version__, db
from .envfile import load_dotenv
from .auth import AuthConfig, AuthError, AuthNotConfigured, bearer, verify_token
from .model_store import ActiveModel, ModelCache, NoModel
from .service import ModelOutputError, ValidationError

log = logging.getLogger("alpha_calc")
from .storage import StorageError

# Barındırma ortamı kendini bildirir: Render → RENDER=true, Cloud Run → K_SERVICE.
ON_HOSTED = bool(os.getenv("RENDER") or os.getenv("K_SERVICE"))
if not ON_HOSTED:
    load_dotenv()  # yerelde hesaplayici/.env otomatik okunur; barındırmada yalnızca ortam değişkenleri
DEV = os.getenv("ALPHA_DEV") == "1" and not ON_HOSTED  # canlıda geliştirici kısayolu ASLA açılmaz
DEV_USER_ID = os.getenv("ALPHA_DEV_USER_ID")           # DEV'de kayıt denemek için gerçek bir profiles.id (UUID)

# Canlıda etkileşimli API belgeleri (/docs, /redoc, /openapi.json) kapalı: sözleşme depoda belgeli,
# saldırgana uç listesini hazır sunmaya gerek yok (güvenlik kontrol listesi, 2026-12-24).
_belge = {} if not ON_HOSTED else {"docs_url": None, "redoc_url": None, "openapi_url": None}
app = FastAPI(title="YZ Proje Alpha — Hesaplayıcı", version=__version__, **_belge)
_origins = [o.strip() for o in os.getenv("ALPHA_CORS_ORIGINS", "").split(",") if o.strip()]
if _origins:  # tarayıcıdan doğrudan çağrı için web adres(ler)i; '*' kullanılmaz
    app.add_middleware(CORSMiddleware, allow_origins=_origins, allow_methods=["GET", "POST"],
                       allow_headers=["Authorization", "Content-Type"])

_state: dict = {"models": ModelCache(), "auth": AuthConfig.from_env(), "jwks_client": None,
                "connect": (lambda: db.connect()) if os.getenv("ALPHA_DATABASE_URL") else None}


def _err(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status, detail={"code": code, "message": message})


# --- Bağımlılıklar -----------------------------------------------------------------------------
def current_user(authorization: str | None = Header(default=None)) -> dict:
    """Supabase oturum anahtarını doğrular; `sub` = kullanıcı kimliği. Anahtar gönderildiyse DEV'de de denetlenir."""
    cfg: AuthConfig = _state["auth"]
    if DEV and not authorization:
        return {"sub": DEV_USER_ID, "dev": True}
    try:
        claims = verify_token(bearer(authorization), cfg, _state["jwks_client"])
    except AuthNotConfigured:
        raise _err(503, "auth_not_configured", "Kimlik doğrulaması sunucuda yapılandırılmamış.")
    except AuthError:
        raise HTTPException(401, detail={"code": "unauthorized", "message": "Oturum geçersiz veya süresi dolmuş."},
                            headers={"WWW-Authenticate": "Bearer"})
    return {"sub": claims["sub"], "email": claims.get("email"), "dev": False}


def _load_model(listing_type: str = "sale") -> ActiveModel:
    try:
        return _state["models"].get(_state["connect"], listing_type)
    except NoModel:
        # Web için: 'model yok' ≠ 'sunucu hatası' → arayüz "veri toplanıyor" / "kira modeli hazırlanıyor" gösterir
        raise _err(503, "no_model", "Henüz eğitilmiş model yok." if listing_type == "sale"
                   else "Kira modeli henüz yayımlanmadı.")
    except StorageError:
        raise _err(503, "model_unavailable", "Model dosyası şu an alınamıyor.")
    except Exception as e:  # DB bağlantı hatası vb.
        if type(e).__module__.startswith("psycopg"):
            raise _err(503, "db_unavailable", "Veri tabanına şu an ulaşılamıyor.")
        raise


def active_model(listing_type: Literal["sale", "rent"] = "sale") -> ActiveModel:
    return _load_model(listing_type)


# --- Şemalar -----------------------------------------------------------------------------------
class PredictIn(BaseModel):
    property_id: uuid.UUID | None = None  # verilirse diğer alanlar YOK SAYILIR, DB'den okunur
    district_id: int | None = None        # property_id yoksa zorunlu
    neighborhood_id: int | None = None
    street_id: int | None = None          # v1 modelde kullanılmıyor
    property_type_code: str | None = Field(None, max_length=32)
    gross_area_m2: float | None = Field(None, gt=0)
    net_area_m2: float | None = Field(None, gt=0)
    building_age: int | None = Field(None, ge=0)
    floor: int | None = None
    target_kind: Literal["asking", "final"] = "asking"
    listing_type: Literal["sale", "rent"] = "sale"  # property_id varsa taşınmazın amacından (attributes.listing_intent)


FEATURES = ("district_id", "neighborhood_id", "street_id", "property_type_code",
            "gross_area_m2", "net_area_m2", "building_age", "floor")


# --- Uçlar -------------------------------------------------------------------------------------
@app.get("/health")
def health() -> dict:
    m = _state["models"].current
    return {"status": "ok", "version": __version__, "model_loaded": m is not None,
            "db_configured": _state["connect"] is not None, "auth_configured": _state["auth"].configured}


@app.get("/v1/models/active")
def get_active_model(user: dict = Depends(current_user), m: ActiveModel = Depends(active_model)) -> dict:
    b = m.predictor.b
    return {"model_version_id": m.model_version_id, "source": m.source,
            "meta": {k: v for k, v in b.meta.items() if k != "feature_spec"}, "metrics": b.metrics}


@app.post("/v1/predict")
def predict(body: PredictIn, user: dict = Depends(current_user)) -> dict:
    if body.property_id is None:
        m = _load_model(body.listing_type)
        inp = body.model_dump(include=set(FEATURES))
        return {**_run(m, inp, body.target_kind), "saved": False, "reused": False, "prediction_id": None,
                "property_id": None}

    if _state["connect"] is None:
        raise _err(503, "db_not_configured", "Kayıtlı taşınmazla tahmin için veri tabanı bağlantısı gerekli.")
    if not user.get("sub"):
        raise _err(401, "unauthorized", "Kayıt için kullanıcı kimliği gerekli.")
    pid = str(body.property_id)
    try:
        with _state["connect"]() as conn:
            prop = db.read_property_for_user(conn, pid, user["sub"])
            if prop is None:  # yok ya da başkasının → aynı yanıt (varlık sızdırılmaz)
                raise _err(404, "property_not_found", "Taşınmaz bulunamadı.")
            # Satılık mı kiralık mı: taşınmaz kaydındaki amaç belirler (gövdedeki listing_type yok sayılır).
            m = _load_model("rent" if prop.get("listing_intent") == "rent" else "sale")
            if m.model_version_id is None:
                raise _err(503, "db_not_configured", "Kayıtlı taşınmazla tahmin için veri tabanı bağlantısı gerekli.")
            result = _run(m, {k: prop[k] for k in FEATURES}, body.target_kind)
            # Bilgiler ve model son tahminden beri değişmediyse sonuç birebir aynıdır → kopya kayıt açma.
            pred_id = db.find_reusable_prediction(conn, pid, user["sub"], m.model_version_id, result["input_snapshot"])
            reused = pred_id is not None
            if not reused:
                pred_id = db.write_prediction(conn, result, m.model_version_id, channel="api",
                                              requested_by=user["sub"], property_id=pid)
    except HTTPException:
        raise
    except Exception as e:
        if type(e).__module__.startswith("psycopg"):
            # Nedeni günlüğe yaz (kişisel veri yok: yalnızca hata türü ve taşınmaz kimliği).
            log.error("predict: veri tabanı hatası %s (property_id=%s): %s", type(e).__name__, pid, e)
            if type(e).__name__ in ("OperationalError", "InterfaceError", "ConnectionTimeout", "PoolTimeout"):
                raise _err(503, "db_unavailable", "Veri tabanına şu an ulaşılamıyor.")
            raise _err(500, "db_rejected", "Tahmin kaydedilemedi.")
        raise
    return {**result, "saved": True, "reused": reused, "prediction_id": str(pred_id), "property_id": pid}


def _run(m: ActiveModel, inp: dict, target_kind: str) -> dict:
    try:
        return m.predictor.predict(inp, target_kind)
    except ValidationError as e:
        raise HTTPException(422, detail={"code": "invalid_input", "errors": e.errors})
    except ModelOutputError as e:
        log.error("predict: %s (girdi alanları: %s)", e, sorted(k for k, v in inp.items() if v is not None))
        raise _err(503, "model_output_invalid", "Model bu girdi için geçerli bir fiyat üretemedi.")
