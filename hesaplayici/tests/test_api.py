"""API uçtan uca: JWT doğrulaması, 'ya olursa' tahmini, property_id ile tahmin + kayıt (sahte DB)."""
import contextlib
import time
import uuid

import pytest

pytest.importorskip("fastapi"); pytest.importorskip("httpx"); jwt = pytest.importorskip("jwt")
from fastapi.testclient import TestClient  # noqa: E402
from alpha_calc import api, db  # noqa: E402
from alpha_calc.auth import AuthConfig  # noqa: E402
from alpha_calc.model_store import ActiveModel, ModelCache  # noqa: E402
from alpha_calc.service import Predictor  # noqa: E402
from alpha_calc.synthetic import make_synthetic  # noqa: E402
from alpha_calc.training import train  # noqa: E402

SECRET = "test-secret-yalnizca-testler-icin-en-az-32-bayt!!"
URL = "https://ornek.supabase.co"
BODY = {"district_id": 3, "neighborhood_id": 14, "property_type_code": "apartment",
        "gross_area_m2": 120, "net_area_m2": 104, "building_age": 8, "floor": 4}
OWNER = str(uuid.uuid4())
PROP = str(uuid.uuid4())


@pytest.fixture(scope="module")
def bundle():
    return train(make_synthetic(n=1500))


def token(sub=OWNER, role="authenticated", aud="authenticated", exp_in=600, key=SECRET, alg="HS256", **extra):
    now = int(time.time())
    claims = {"sub": sub, "role": role, "aud": aud, "iss": f"{URL}/auth/v1", "iat": now, "exp": now + exp_in, **extra}
    return jwt.encode(claims, key, algorithm=alg)


def auth(t):
    return {"Authorization": f"Bearer {t}"}


class StubModels:
    def __init__(self, m, rent=None): self.current, self.rent = m, rent
    def get(self, connect=None, listing_type="sale"):
        if listing_type == "rent":
            if self.rent is None:
                from alpha_calc.model_store import NoModel
                raise NoModel("kira modeli yok")
            return self.rent
        return self.current


@pytest.fixture()
def client(tmp_path, monkeypatch, bundle):
    f = tmp_path / "m.json"; f.write_text(bundle.to_json(), encoding="utf-8")
    monkeypatch.setenv("ALPHA_MODEL_PATH", str(f))
    monkeypatch.setattr(api, "DEV", False)
    monkeypatch.setitem(api._state, "models", ModelCache())
    monkeypatch.setitem(api._state, "auth", AuthConfig(supabase_url=URL, jwt_secret=SECRET))
    monkeypatch.setitem(api._state, "connect", None)
    return TestClient(api.app)


# --- Kimlik doğrulaması ----------------------------------------------------------------------
def test_valid_token_predicts_without_saving(client):
    r = client.post("/v1/predict", json=BODY, headers=auth(token()))
    assert r.status_code == 200
    j = r.json()
    assert j["price_lower"] < j["price"] < j["price_upper"] and j["currency"] == "TRY"
    assert j["saved"] is False and j["prediction_id"] is None
    assert {"feature", "label_tr", "pct_effect", "try_effect", "is_imputed", "value_num", "value_text"} <= set(j["contributions"][0])


@pytest.mark.parametrize("hdr", [
    {},                                                           # başlık yok
    {"Authorization": "Basic abc"},                               # Bearer değil
    {"Authorization": "Bearer bozuk.anahtar"},                    # biçim hatalı
    auth(token(exp_in=-120)),                                     # süresi dolmuş
    auth(token(key="baska-bir-gizli-anahtar-en-az-32-bayt-uzun!")),  # yanlış imza
    auth(token(aud="baska")),                                     # yanlış hedef kitle
    auth(token(role="anon")),                                     # anon anahtarı kullanıcı değildir
    auth(token(role="service_role")),                             # service_role da kullanıcı yerine geçmez
    auth(token(iss="https://saldirgan.example/auth/v1")),         # yanlış yayıncı
    auth(jwt.encode({"sub": OWNER, "role": "authenticated", "aud": "authenticated",
                     "exp": int(time.time()) + 600}, key=None, algorithm="none")),  # imzasız
])
def test_bad_or_missing_token_is_401(client, hdr):
    r = client.post("/v1/predict", json=BODY, headers=hdr)
    assert r.status_code == 401 and r.json()["detail"]["code"] == "unauthorized"


def test_auth_not_configured_fails_closed(client, monkeypatch):
    monkeypatch.setitem(api._state, "auth", AuthConfig(supabase_url=None, jwt_secret=None))
    r = client.post("/v1/predict", json=BODY, headers=auth(token()))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "auth_not_configured"


def test_dev_bypass_only_without_header(client, monkeypatch):
    monkeypatch.setattr(api, "DEV", True)
    assert client.post("/v1/predict", json=BODY).status_code == 200
    assert client.post("/v1/predict", json=BODY, headers={"Authorization": "Bearer x.y.z"}).status_code == 401


def test_asymmetric_jwks_es256(client, monkeypatch):
    from cryptography.hazmat.primitives.asymmetric import ec
    priv = ec.generate_private_key(ec.SECP256R1())

    class FakeJWKS:  # gerçekte <url>/auth/v1/.well-known/jwks.json
        def get_signing_key_from_jwt(self, t):
            return type("K", (), {"key": priv.public_key()})()

    monkeypatch.setitem(api._state, "auth", AuthConfig(supabase_url=URL, jwt_secret=None))
    monkeypatch.setitem(api._state, "jwks_client", FakeJWKS())
    assert client.post("/v1/predict", json=BODY, headers=auth(token(key=priv, alg="ES256"))).status_code == 200
    # HS256 kabul edilmemeli (gizli anahtar yapılandırılmadı)
    assert client.post("/v1/predict", json=BODY, headers=auth(token())).status_code == 401


# --- Girdi ve model ----------------------------------------------------------------------------
def test_invalid_input_is_422(client):
    h = auth(token())
    assert client.post("/v1/predict", json={**BODY, "net_area_m2": 999}, headers=h).status_code == 422
    assert client.post("/v1/predict", json={"gross_area_m2": 100}, headers=h).status_code == 422   # district_id
    assert client.post("/v1/predict", json={"property_id": "1234"}, headers=h).status_code == 422  # UUID değil


def test_no_model_is_503_with_code(client, monkeypatch, tmp_path):
    monkeypatch.setenv("ALPHA_MODEL_PATH", str(tmp_path / "yok.json"))
    r = client.post("/v1/predict", json=BODY, headers=auth(token()))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "no_model"


# --- property_id ile tahmin + kayıt ------------------------------------------------------------
@pytest.fixture()
def with_db(client, monkeypatch, bundle):
    calls = {"read": [], "write": [], "latest": None}
    props = {PROP: {"id": PROP, "owner": OWNER, **{k: BODY.get(k) for k in api.FEATURES}}}

    def fake_read(conn, pid, uid):
        calls["read"].append((pid, uid))
        p = props.get(pid)
        return p if p and p["owner"] == uid else None

    def fake_write(conn, result, mv_id, channel="api", requested_by=None, property_id=None, listing_id=None):
        calls["write"].append({"mv": mv_id, "by": requested_by, "pid": property_id, "price": result["price"]})
        new_id = f"99999999-9999-9999-9999-{len(calls['write']):012d}"
        calls["latest"] = {"id": new_id, "mv": mv_id, "pid": property_id, "by": requested_by,
                           "snap": result["input_snapshot"]}
        return new_id

    def fake_reuse(conn, pid, uid, mv_id, snap):  # db.find_reusable_prediction'ın anlamı
        last = calls["latest"]
        if last and last["pid"] == pid and last["by"] == uid and last["mv"] == mv_id and last["snap"] == snap:
            return last["id"]
        return None

    monkeypatch.setattr(db, "read_property_for_user", fake_read)
    monkeypatch.setattr(db, "write_prediction", fake_write)
    monkeypatch.setattr(db, "find_reusable_prediction", fake_reuse)
    monkeypatch.setitem(api._state, "connect", lambda: contextlib.nullcontext(object()))
    monkeypatch.setitem(api._state, "models", StubModels(ActiveModel(Predictor(bundle), "mv-1", "test")))
    return calls


def test_owner_gets_prediction_saved(client, with_db):
    r = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token()))
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["saved"] is True and j["reused"] is False and j["prediction_id"] and j["property_id"] == PROP
    assert with_db["write"] == [{"mv": "mv-1", "by": OWNER, "pid": PROP, "price": j["price"]}]


def test_unchanged_property_and_model_reuses_last_prediction(client, with_db, monkeypatch, bundle):
    """Kullanıcı geri bildirimi 2026-12-14: aynı bilgilerle yeniden istemek kopya kayıt üretmemeli."""
    r1 = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token())).json()
    r2 = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token())).json()
    assert r2["reused"] is True and r2["prediction_id"] == r1["prediction_id"] and r2["price"] == r1["price"]
    assert len(with_db["write"]) == 1
    # Model değişince yeni kayıt açılır.
    monkeypatch.setitem(api._state, "models", StubModels(ActiveModel(Predictor(bundle), "mv-2", "test")))
    r3 = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token())).json()
    assert r3["reused"] is False and r3["prediction_id"] != r1["prediction_id"] and len(with_db["write"]) == 2


def test_body_values_ignored_when_property_id_given(client, with_db):
    r1 = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token())).json()
    r2 = client.post("/v1/predict", json={"property_id": PROP, **{**BODY, "gross_area_m2": 999}},
                     headers=auth(token())).json()
    assert r1["price"] == r2["price"]


@pytest.mark.parametrize("sub,pid", [(str(uuid.uuid4()), PROP),      # başkasının taşınmazı
                                     (OWNER, str(uuid.uuid4()))])     # olmayan taşınmaz
def test_foreign_or_missing_property_is_404_and_not_saved(client, with_db, sub, pid):
    r = client.post("/v1/predict", json={"property_id": pid}, headers=auth(token(sub=sub)))
    assert r.status_code == 404 and r.json()["detail"]["code"] == "property_not_found"
    assert with_db["write"] == []


def test_property_flow_needs_db(client):
    r = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token()))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "db_not_configured"


def test_health_reports_configuration(client):
    j = client.get("/health").json()
    assert j["status"] == "ok" and j["auth_configured"] is True and j["db_configured"] is False


def test_dev_flag_ignored_on_hosting(monkeypatch):
    import importlib
    monkeypatch.setenv("ALPHA_DEV", "1"); monkeypatch.setenv("RENDER", "true")
    try:
        assert importlib.reload(api).DEV is False
    finally:
        monkeypatch.delenv("RENDER"); monkeypatch.delenv("ALPHA_DEV"); importlib.reload(api)


# --- Kiralık: taşınmazın amacı modeli seçer ----------------------------------------------------
def _kira_bundle(bundle):
    import copy
    from alpha_calc import kira
    b = copy.copy(bundle)
    b.meta = {**b.meta, "listing_type": "rent"}
    b.rent = kira.build([("İzmir", 60000), ("Türkiye", 54000)], [("İzmir", 250), ("Türkiye", 225)], "2026-Q3", {3: 35})
    return b


def test_rent_property_uses_rent_model(client, with_db, monkeypatch, bundle):
    import alpha_calc.db as dbm
    eski = dbm.read_property_for_user
    monkeypatch.setattr(dbm, "read_property_for_user", lambda c, p, u: (lambda r: r and {**r, "listing_intent": "rent"})(eski(c, p, u)))
    monkeypatch.setitem(api._state, "models", StubModels(ActiveModel(Predictor(bundle), "mv-sale", "t"),
                                                         ActiveModel(Predictor(_kira_bundle(bundle)), "mv-rent", "t")))
    j = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token())).json()
    assert j["listing_type"] == "rent" and "rent_from_sale_ratio" in j["warnings"]
    assert with_db["write"][-1]["mv"] == "mv-rent"


def test_rent_without_rent_model_is_503_no_model(client, with_db, monkeypatch):
    import alpha_calc.db as dbm
    eski = dbm.read_property_for_user
    monkeypatch.setattr(dbm, "read_property_for_user", lambda c, p, u: (lambda r: r and {**r, "listing_intent": "rent"})(eski(c, p, u)))
    r = client.post("/v1/predict", json={"property_id": PROP}, headers=auth(token()))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "no_model"
    assert with_db["write"] == []


def test_body_listing_type_rent_in_file_mode(client, monkeypatch, tmp_path, bundle):
    assert client.post("/v1/predict", json={**BODY, "listing_type": "rent"}, headers=auth(token())).status_code == 503
    f = tmp_path / "rent.json"; f.write_text(_kira_bundle(bundle).to_json(), encoding="utf-8")
    monkeypatch.setenv("ALPHA_RENT_MODEL_PATH", str(f))
    monkeypatch.setitem(api._state, "models", ModelCache())
    j = client.post("/v1/predict", json={**BODY, "listing_type": "rent"}, headers=auth(token())).json()
    s = client.post("/v1/predict", json=BODY, headers=auth(token())).json()
    assert j["listing_type"] == "rent" and j["price"] < s["price"] / 100


def test_barindirmada_api_belgeleri_kapali(monkeypatch):
    import importlib
    import alpha_calc.api as api_mod
    monkeypatch.setenv("RENDER", "true")
    try:
        m = importlib.reload(api_mod)
        from fastapi.testclient import TestClient
        c = TestClient(m.app)
        assert c.get("/docs").status_code == 404
        assert c.get("/openapi.json").status_code == 404
    finally:
        monkeypatch.delenv("RENDER")
        importlib.reload(api_mod)


def test_tur_kodu_uzunluk_siniri():
    from alpha_calc.api import PredictIn
    import pydantic
    try:
        PredictIn(district_id=1, property_type_code="x" * 33)
    except pydantic.ValidationError:
        return
    raise AssertionError("33 karakterlik tür kodu kabul edildi")
