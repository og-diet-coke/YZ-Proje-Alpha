"""Bölgesel fiyat düzeyi kalibrasyonu (eğitim verisi olmayan iller için).

Sorun: model yalnızca İzmir ilanlarıyla eğitildi. Eğitimde görülmemiş bir ilçe için konum etkisi ≈ 0, yani
tahmin "İzmir ortalaması" düzeyindedir — İstanbul'da düşük, birçok ilde yüksek kalır.

Çözüm: TCMB'nin il (yoksa İBBS-2 bölge, yoksa Türkiye) ortalama konut birim fiyatı (TL/m²) ile
    düzeltme = ln( birim_fiyat(il) / birim_fiyat(referans il = İzmir) )
log tahmine ve "Konum" katkısına eklenir. Yalnızca modelin TANIMADIĞI ilçelerde uygulanır: İzmir ilçeleri
modelin kendi öğrendiği konum etkileriyle kalır.

Belirsizlik: il ortalaması, il içindeki ilçe/mahalle farklarını bilmez. Bu fark, modelin İzmir'de öğrendiği
ilçe + mahalle etkilerinin yayılımıyla (σ, log) yaklaşıklanır ve aralık √(q² + (z·σ)²) olarak genişletilir.

Kalibrasyon model dosyasının (Bundle) PARÇASIDIR → TCMB verisi güncellenince yeni model sürümü yayımlanır;
böylece "aynı model + aynı girdi → aynı sonuç" (tekrar kaydı önleme) bozulmaz.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from statistics import NormalDist
import math
import numpy as np
from .bolge import BOLGE_OF, IL_ADI, ad_coz

REFERANS_IL = 35  # İzmir: modelin eğitildiği il


@dataclass
class RegionCalibration:
    source: str
    period: str
    ref_province: int
    ref_level: float                          # TL/m², referans il
    level: dict[int, float]                   # il → TL/m² (il yoksa bölge/ülke değeriyle doldurulmuş)
    level_kind: dict[int, str]                # il → "il" | "bolge" | "bolge_ort" | "ulke"
    district_province: dict[int, int]         # ilçe kimliği → il (plaka) kodu
    spread_log: float                         # il içi konum yayılımı (σ, log)
    notes: list[str] = field(default_factory=list)

    def adjust(self, district_id) -> tuple[float, dict | None]:
        """(log düzeltme, açıklama). İl bilinmiyorsa ya da referans ilse (0, None)."""
        try:
            il = self.district_province.get(int(district_id))
        except (TypeError, ValueError):
            return 0.0, None
        if il is None or il == self.ref_province or il not in self.level:
            return 0.0, None
        adj = math.log(self.level[il] / self.ref_level)
        return adj, {"province_id": il, "province": IL_ADI.get(il), "level_kind": self.level_kind[il],
                     "tl_m2": self.level[il], "ratio": self.level[il] / self.ref_level, "period": self.period}

    def widen(self, q: float, confidence_level: float) -> float:
        z = NormalDist().inv_cdf((1 + confidence_level) / 2)
        return math.sqrt(q * q + (z * self.spread_log) ** 2)

    def to_dict(self) -> dict:
        return {"source": self.source, "period": self.period, "ref_province": self.ref_province,
                "ref_level": self.ref_level, "level": {str(k): v for k, v in self.level.items()},
                "level_kind": {str(k): v for k, v in self.level_kind.items()},
                "district_province": {str(k): v for k, v in self.district_province.items()},
                "spread_log": self.spread_log, "notes": self.notes}

    @classmethod
    def from_dict(cls, d: dict) -> "RegionCalibration":
        return cls(d["source"], d["period"], int(d["ref_province"]), float(d["ref_level"]),
                   {int(k): float(v) for k, v in d["level"].items()},
                   {int(k): str(v) for k, v in d["level_kind"].items()},
                   {int(k): int(v) for k, v in d["district_province"].items()},
                   float(d["spread_log"]), list(d.get("notes", [])))


def location_spread(ridge) -> float:
    """İl içi konum yayılımı: modelin İzmir'de öğrendiği ilçe ve mahalle etkilerinin standart sapmalarının
    karelerinin toplamının karekökü (log). Ölçülemezse 0,25; makul aralığa [0,10 – 0,50] sıkıştırılır."""
    if ridge is None:
        return 0.25
    d = ridge.design
    var = 0.0
    for k in ("district", "neighborhood"):
        idx = [i for i, s in enumerate(d.src) if s == k]
        if len(idx) >= 3:
            var += float(np.var(np.asarray(ridge.coef)[idx]))
    s = math.sqrt(var) if var > 0 else 0.25
    return float(min(max(s, 0.10), 0.50))


def build(rows: list[tuple[str, float]], period: str, district_province: dict[int, int], spread_log: float,
          source: str = "TCMB Konut Fiyat Endeksi — konut birim fiyatları (TL/m²)",
          ref_province: int | None = REFERANS_IL) -> RegionCalibration:
    """rows: (TCMB'deki ad, TL/m²). Ad il, İBBS-2 bölgesi ya da Türkiye olabilir.
    Her il için öncelik: il değeri → bölge değeri → bölgedeki illerin geometrik ortalaması → Türkiye değeri.
    Referans ilin il ya da bölge değeri ŞART (ref_province=None: referans yok — yalnızca il düzeyleri, ör. kira.py)."""
    il_v, bolge_v, ulke_v, notes = {}, {}, None, []
    for ad, v in rows:
        try:
            v = float(v)
        except (TypeError, ValueError):
            notes.append(f"sayı değil, atlandı: {ad!r}"); continue
        if not math.isfinite(v) or v <= 0:
            notes.append(f"geçersiz değer, atlandı: {ad!r}"); continue
        r = ad_coz(ad)
        if r is None:
            notes.append(f"tanınmayan ad, atlandı: {ad!r}"); continue
        tur, kod = r
        if tur == "il": il_v[kod] = v
        elif tur == "bolge": bolge_v[kod] = v
        else: ulke_v = v
    # Bölgenin il değerlerinin geometrik ortalaması: TCMB'nin bazı küçük illerde (ör. Bayburt) değer vermediği
    # çeyrekler için Türkiye ortalamasından daha yakın bir tahmin (komşu iller).
    komsu: dict[str, list[float]] = {}
    for il, v in il_v.items():
        komsu.setdefault(BOLGE_OF[il], []).append(v)
    level, kind = {}, {}
    for il in IL_ADI:
        b = BOLGE_OF[il]
        if il in il_v:
            level[il], kind[il] = il_v[il], "il"
        elif b in bolge_v:
            level[il], kind[il] = bolge_v[b], "bolge"
        elif komsu.get(b):
            level[il], kind[il] = math.exp(sum(map(math.log, komsu[b])) / len(komsu[b])), "bolge_ort"
        elif ulke_v is not None:
            level[il], kind[il] = ulke_v, "ulke"
    if ref_province is None:
        return RegionCalibration(source, period, 0, float("nan"), level, kind,
                                 {int(k): int(v) for k, v in district_province.items()}, float(spread_log), notes)
    if ref_province not in level or kind[ref_province] not in ("il", "bolge"):
        raise ValueError(f"Referans il ({IL_ADI[ref_province]}) için il ya da bölge birim fiyatı yok — kalibrasyon kurulamaz.")
    return RegionCalibration(source, period, ref_province, level[ref_province], level, kind,
                             {int(k): int(v) for k, v in district_province.items()}, float(spread_log), notes)
