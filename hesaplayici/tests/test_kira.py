"""Kira önerisi (satış tahmini × TCMB il kira/fiyat oranı) testleri. Veriler YEREL ve uydurma; uzak DB'ye yazılmaz."""
import copy
import math

import pytest
from alpha_calc import kira
from alpha_calc.bolge import IL_ADI
from alpha_calc.service import Predictor, ValidationError
from alpha_calc.synthetic import make_synthetic
from alpha_calc.training import Bundle, train

FULL = dict(district_id=3, neighborhood_id=14, property_type_code="apartment",
            gross_area_m2=120, net_area_m2=104, building_age=8, floor=4)
ESLEME = {3: 35, 7: 34}  # sentetik ilçe 3 → İzmir, 7 → İstanbul
FIYAT = [("İzmir", 60000), ("İstanbul", 90000), ("Türkiye", 54000)]
KIRA = [("İzmir", 250), ("İstanbul", 300), ("Türkiye", 225)]   # aylık TL/m² → İzmir %5,0, İstanbul %4,0 yıllık
_c = {}


def satis():
    if "b" not in _c:
        _c["b"] = train(make_synthetic())
    return _c["b"]


def kira_bundle(r=None):
    b = copy.copy(satis())
    b.meta = {**b.meta, "listing_type": "rent"}
    b.rent = r or kira.build(FIYAT, KIRA, "2026-Q3", ESLEME)
    return b


def test_oran_il_degerinden_ve_eksik_il_turkiyeden():
    r = kira.build(FIYAT, KIRA, "2026-Q3", ESLEME)
    assert r.ratio[35] == pytest.approx(250 / 60000) and r.kind[35] == "il"
    assert r.ratio[34] == pytest.approx(300 / 90000)
    assert r.ratio[6] == pytest.approx(225 / 54000) and r.kind[6] == "ulke"   # Ankara tablolarda yok
    assert len(r.ratio) == 81


def test_yillik_kira_serisi_12ye_bolunur():
    yillik = [(a, v * 12) for a, v in KIRA]
    r = kira.build(FIYAT, yillik, "2026-Q3", ESLEME)
    assert r.ratio[35] == pytest.approx(250 / 60000) and r.ratio[6] == pytest.approx(225 / 54000)
    assert any("YILLIK" in n for n in r.notes)


def test_supheli_il_orani_turkiye_oranina_doner():
    r = kira.build(FIYAT + [("Ankara", 50000)], KIRA + [("Ankara", 5)], "2026-Q3", ESLEME)  # yıllık %0,1
    assert r.kind[6] == "ulke" and r.ratio[6] == pytest.approx(225 / 54000)
    assert any("Ankara" in n for n in r.notes)


def test_anlamsiz_kira_serisi_reddedilir():
    with pytest.raises(ValueError, match="getirisi"):
        kira.build(FIYAT, [(a, v * 1000) for a, v in KIRA], "2026-Q3", ESLEME)  # ortanca yıllık ≫ %20


def test_kira_tahmini_satis_tahmini_kere_oran_ve_aralik_genis():
    s = Predictor(satis()).predict(FULL)
    k = Predictor(kira_bundle()).predict(FULL)
    oran = 250 / 60000
    assert k["price"] == pytest.approx(s["price"] * oran, rel=1e-3)
    assert k["base_price"] == pytest.approx(s["base_price"] * oran, rel=1e-3)
    assert math.log(k["price_upper"] / k["price"]) > math.log(s["price_upper"] / s["price"])
    assert "rent_from_sale_ratio" in k["warnings"] and k["listing_type"] == "rent" and k["period"] == "month"
    assert s["listing_type"] == "sale" and s["period"] is None
    # Etkiler log uzayında aynı; TL katkıları kiraya ölçeklenir, toplamları tahmin − baz eder
    assert [c["pct_effect"] for c in k["contributions"]] == pytest.approx([c["pct_effect"] for c in s["contributions"]])
    assert sum(c["try_effect"] for c in k["contributions"]) == pytest.approx(k["price"] - k["base_price"], abs=2)


def test_ili_bilinmeyen_ilcede_kira_onerisi_verilmez():
    with pytest.raises(ValidationError):
        Predictor(kira_bundle()).predict({**FULL, "district_id": 999_999})


def test_model_dosyasi_kira_oraniyla_gidip_gelir():
    b = kira_bundle()
    b2 = Bundle.from_json(b.to_json())
    assert b2.rent is not None and b2.rent.ratio[35] == pytest.approx(b.rent.ratio[35])
    assert Predictor(b2).predict(FULL)["price"] == Predictor(b).predict(FULL)["price"]
    assert Bundle.from_json(satis().to_json()).rent is None


def test_il_adlari_tam():
    assert set(kira.build(FIYAT, KIRA, "2026-Q3", ESLEME).ratio) == set(IL_ADI)
