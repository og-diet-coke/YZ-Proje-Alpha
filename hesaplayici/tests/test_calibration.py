"""Bölgesel fiyat düzeyi kalibrasyonu (TCMB il/bölge birim fiyatı) testleri. Tüm veriler YEREL ve uydurma;
hiçbir şey uzak DB'ye yazılmaz."""
import copy
import math
import sys
from pathlib import Path

import pytest
from alpha_calc import calibration as kal
from alpha_calc.bolge import BOLGE_OF, IBBS2, IL_ADI, ad_coz, il_kodu
from alpha_calc.service import Predictor
from alpha_calc.synthetic import make_synthetic
from alpha_calc.training import Bundle, train

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from tcmb_birim_fiyat import bolge_bul  # noqa: E402

FULL = dict(district_id=3, neighborhood_id=14, property_type_code="apartment",
            gross_area_m2=120, net_area_m2=104, building_age=8, floor=4)
UNSEEN = 900_001  # sentetik modelin tanımadığı ilçe kimliği
_c = {}


def bundle():
    if "b" not in _c:
        _c["b"] = train(make_synthetic())
    return _c["b"]


def cal(district_province=None, rows=None):
    rows = rows or [("İzmir", 40000), ("İstanbul", 60000), ("TR32 Aydın, Denizli, Muğla", 30000), ("Türkiye", 35000)]
    return kal.build(rows, "2026-10", district_province or {UNSEEN: 34, 3: 35}, 0.3)


def with_cal(c):
    b = copy.copy(bundle()); b.calibration = c
    return b


# --- bolge.py ---------------------------------------------------------------------------------
def test_81_il_26_bolge_eksiksiz():
    assert len(IL_ADI) == 81 and len(IBBS2) == 26
    assert sorted(p for ps in IBBS2.values() for p in ps) == list(range(1, 82))
    assert BOLGE_OF[35] == "TR31" and BOLGE_OF[34] == "TR10"


@pytest.mark.parametrize("ad,beklenen", [
    ("İSTANBUL", ("il", 34)), ("Afyon", ("il", 3)), ("K.Maraş", ("il", 46)), ("Şanlıurfa", ("il", 63)),
    ("TR32 Aydın, Denizli, Muğla", ("bolge", "TR32")), ("Aydın, Denizli, Muğla", ("bolge", "TR32")),
    ("Kırıkkale-Aksaray-Niğde-Nevşehir-Kırşehir", ("bolge", "TR71")), ("Türkiye", ("ulke", "TR")),
    ("Aydın, Denizli", None), ("Atlantis", None)])
def test_ad_cozumleme(ad, beklenen):
    assert ad_coz(ad) == beklenen


def test_seri_adindan_bolge_bulma():
    assert bolge_bul("Konut Birim Fiyatları (TL/m2) - İzmir") == ("il", 35)
    assert bolge_bul("Konut Birim Fiyatı (TL/m2): Türkiye") == ("ulke", "TR")
    assert il_kodu("izmir") == 35


# --- build ------------------------------------------------------------------------------------
def test_oncelik_il_sonra_bolge_sonra_ulke():
    c = cal()
    assert c.level_kind[34] == "il" and c.level[34] == 60000
    assert c.level_kind[48] == "bolge" and c.level[48] == 30000       # Muğla ← TR32
    assert c.level_kind[6] == "ulke" and c.level[6] == 35000          # Ankara ← Türkiye
    assert c.ref_level == 40000


def test_referans_il_yoksa_kurulamaz():
    with pytest.raises(ValueError):
        kal.build([("İstanbul", 60000), ("Türkiye", 35000)], "2026-10", {}, 0.3)


def test_gecersiz_satirlar_atlanir_ve_not_dusulur():
    c = kal.build([("İzmir", 40000), ("Atlantis", 1), ("Ankara", -5), ("Bursa", "abc")], "x", {}, 0.3)
    assert len(c.notes) == 3 and 6 not in c.level


# --- tahmin -----------------------------------------------------------------------------------
def test_taninmayan_ilcede_duzey_kaydirilir_ve_aralik_genisler():
    p0, p1 = Predictor(bundle()), Predictor(with_cal(cal()))
    r0, r1 = p0.predict({**FULL, "district_id": UNSEEN}), p1.predict({**FULL, "district_id": UNSEEN})
    oran = r1["price"] / r0["price"]
    assert abs(oran - 1.5) < 0.01                                       # İstanbul/İzmir = 60000/40000
    assert "regional_price_level" in r1["warnings"] and "unseen_district" in r1["warnings"]
    assert (r1["price_upper"] / r1["price_lower"]) > (r0["price_upper"] / r0["price_lower"])
    assert r1["base_price"] == r0["base_price"]
    loc = lambda r: next(c["log_effect"] for c in r["contributions"] if c["feature"] == "location")
    assert abs(loc(r1) - loc(r0) - math.log(1.5)) < 1e-9
    assert abs(sum(c["try_effect"] for c in r1["contributions"]) - (r1["price"] - r1["base_price"])) < 5


def test_bilinen_ilcede_ve_ili_bilinmeyende_degismez():
    p0, p1 = Predictor(bundle()), Predictor(with_cal(cal({UNSEEN: 34, 3: 34})))
    assert p0.predict(FULL)["price"] == p1.predict(FULL)["price"]       # model ilçeyi tanıyor → dokunma
    assert "regional_price_level" not in p1.predict(FULL)["warnings"]
    r = p1.predict({**FULL, "district_id": 900_002})                    # il eşlemesi yok
    assert r["price"] == p0.predict({**FULL, "district_id": 900_002})["price"]
    assert "regional_price_level" not in r["warnings"]


def test_referans_ilde_duzeltme_yok():
    c = cal({UNSEEN: 35})
    assert c.adjust(UNSEEN) == (0.0, None)


def test_genisletme_formulu():
    c = cal()
    z = 1.2815515655446004
    assert abs(c.widen(0.2, 0.8) - math.sqrt(0.04 + (z * 0.3) ** 2)) < 1e-12


def test_yayilim_makul_aralikta():
    s = kal.location_spread(bundle().ridge)
    assert 0.10 <= s <= 0.50
    assert kal.location_spread(None) == 0.25


def test_model_dosyasi_kalibrasyonla_ve_kalibrasyonsuz_gidip_gelir():
    b = with_cal(cal())
    b2 = Bundle.from_json(b.to_json())
    assert b2.calibration is not None and b2.calibration.level == b.calibration.level
    q = {**FULL, "district_id": UNSEEN}
    assert Predictor(b2).predict(q)["price"] == Predictor(b).predict(q)["price"]
    eski = Bundle.from_json(bundle().to_json().replace(', "calibration": null', ""))  # alan hiç yok (eski dosya)
    assert eski.calibration is None


def test_evds3_seri_adlari_81_il_ve_turkiye():
    # EVDS3 bie_birimfiyat grubundaki ad biçimi (kullanıcının çıktısı, 2026-12-15): "<İl> Konut Birim Fiyatları"
    sonuc = {bolge_bul(f"{ad} Konut Birim Fiyatları") for ad in IL_ADI.values()}
    assert sonuc == {("il", k) for k in IL_ADI}
    assert bolge_bul("Türkiye Konut Birim Fiyatları") == ("ulke", "TR")


def test_degeri_olmayan_il_bolgedeki_illerin_ortalamasini_alir():
    # 2026-Q3'te TCMB Bayburt'a değer vermedi; TRA1 = Erzurum, Erzincan, Bayburt
    c = kal.build([("İzmir", 57562), ("Erzurum", 28220), ("Erzincan", 35938), ("Türkiye", 53848)], "2026-Q3", {}, 0.3)
    assert c.level_kind[69] == "bolge_ort"
    assert abs(c.level[69] - math.sqrt(28220 * 35938)) < 1e-6
    assert c.level_kind[6] == "ulke"                                   # Ankara bölgesinde hiç il değeri yok
