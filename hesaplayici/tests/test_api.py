"""API uçtan uca (fastapi + httpx kuruluysa; değilse atlanır)."""
import pytest

pytest.importorskip("fastapi"); pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402
from alpha_calc import api  # noqa: E402
from alpha_calc.synthetic import make_synthetic  # noqa: E402
from alpha_calc.training import train  # noqa: E402

BODY = {"district_id": 3, "neighborhood_id": 14, "property_type_code": "apartment",
        "gross_area_m2": 120, "net_area_m2": 104, "building_age": 8, "floor": 4}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    f = tmp_path / "m.json"; f.write_text(train(make_synthetic(n=1500)).to_json(), encoding="utf-8")
    monkeypatch.setattr(api, "MODEL_PATH", f); monkeypatch.setattr(api, "DEV", True)
    monkeypatch.setitem(api._state, "predictor", None)
    return TestClient(api.app)


def test_predict_ok_and_response_contract(client):
    r = client.post("/v1/predict", json=BODY); assert r.status_code == 200
    j = r.json()
    assert j["price_lower"] < j["price"] < j["price_upper"] and j["currency"] == "TRY"
    assert {"feature", "label_tr", "pct_effect", "try_effect", "is_imputed", "value_num", "value_text"} <= set(j["contributions"][0])


def test_invalid_input_is_422(client):
    assert client.post("/v1/predict", json={**BODY, "net_area_m2": 999}).status_code == 422
    assert client.post("/v1/predict", json={"gross_area_m2": 100}).status_code == 422   # district_id zorunlu


def test_no_model_is_503_with_code(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "MODEL_PATH", tmp_path / "yok.json"); monkeypatch.setattr(api, "DEV", True)
    monkeypatch.setitem(api._state, "predictor", None)
    r = TestClient(api.app).post("/v1/predict", json=BODY)
    assert r.status_code == 503 and r.json()["detail"]["code"] == "no_model"


def test_auth_fails_closed_without_dev_flag(client, monkeypatch):
    monkeypatch.setattr(api, "DEV", False)
    assert client.post("/v1/predict", json=BODY).status_code == 501
