"""FastAPI kabuğu (TASLAK — çalıştırılarak test edilmedi, ortamda fastapi yoktu).
Çekirdek (service.py) web/DB'den bağımsızdır; bu dosya yalnızca ince bir adaptördür.
Çalıştırma:  ALPHA_DEV=1 uvicorn alpha_calc.api:app --reload
"""
from __future__ import annotations
import os
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from . import __version__
from .service import Predictor, ValidationError
from .training import Bundle

MODEL_PATH = Path(os.getenv("ALPHA_MODEL_PATH", "models/active.json"))
DEV = os.getenv("ALPHA_DEV") == "1"

app = FastAPI(title="YZ Proje Alpha — Hesaplayıcı", version=__version__)
_state: dict = {"predictor": None}


def get_predictor() -> Predictor:
    if _state["predictor"] is None:
        if not MODEL_PATH.exists():
            # Web için: 'model yok' ≠ 'sunucu hatası' → arayüz "veri toplanıyor" durumunu gösterebilir
            raise HTTPException(503, detail={"code": "no_model", "message": "Henüz eğitilmiş model yok."})
        _state["predictor"] = Predictor(Bundle.from_json(MODEL_PATH.read_text(encoding="utf-8")))
    return _state["predictor"]


def current_user(authorization: str | None = Header(default=None)) -> dict:
    """TODO: Supabase JWT doğrulaması (JWKS), rol: profiles.role. service_role anahtarı yalnızca
    bu serviste durur, tarayıcıya asla gitmez. Doğrulama gelene kadar kapalı (fail-closed)."""
    if DEV:
        return {"sub": "dev", "role": "staff"}
    raise HTTPException(501, "JWT doğrulaması henüz uygulanmadı (yerelde ALPHA_DEV=1).")


class PredictIn(BaseModel):
    district_id: int
    neighborhood_id: int | None = None
    street_id: int | None = None  # v1 modelde kullanılmıyor
    property_type_code: str | None = None
    gross_area_m2: float | None = Field(None, gt=0)
    net_area_m2: float | None = Field(None, gt=0)
    building_age: int | None = Field(None, ge=0)
    floor: int | None = None
    target_kind: Literal["asking", "final"] = "asking"
    property_id: str | None = None  # ileride: DB'den oku + tahmini kaydet


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": __version__, "model_loaded": MODEL_PATH.exists()}


@app.get("/v1/models/active")
def active_model(user: dict = Depends(current_user), p: Predictor = Depends(get_predictor)) -> dict:
    return {"meta": {k: v for k, v in p.b.meta.items() if k != "feature_spec"}, "metrics": p.b.metrics}


@app.post("/v1/predict")
def predict(body: PredictIn, user: dict = Depends(current_user), p: Predictor = Depends(get_predictor)) -> dict:
    if body.property_id:
        raise HTTPException(501, "property_id ile okuma/kayıt DB bağdaştırıcısı gelince eklenecek.")
    try:
        # TODO: sonucu predictions + prediction_contributions'a yaz (service_role, tek işlem)
        return p.predict(body.model_dump(exclude={"target_kind", "property_id"}), body.target_kind)
    except ValidationError as e:
        raise HTTPException(422, detail={"code": "invalid_input", "errors": e.errors})
