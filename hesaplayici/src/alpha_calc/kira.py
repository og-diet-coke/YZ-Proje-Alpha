"""Kira önerisi: satış tahmini × il kira/fiyat oranı (TCMB değerleme raporları).

Sorun: kiralık ilan verimiz yok → doğrudan kira modeli eğitilemez.

Yaklaşım: TCMB, aynı değerleme raporlarından il (yoksa İBBS-2 bölge, Türkiye) düzeyinde iki seri yayımlıyor:
  * Konut birim fiyatları        (bie_birimfiyat, TL/m²)
  * Konut birim kiraları         (bie_bk, TL/m² — AYLIK varsayıldı; bkz. build())
Aynı kaynak ve aynı dönem olduğu için oranları, o ildeki "aylık kira / satış değeri" (brüt kira getirisi/12)
için tutarlı bir tahmindir:
    aylık kira ≈ satış fiyatı tahmini × oran(il)
Satış modelinin öğrendiği etkiler (alan, yaş, kat, konum, tür) log uzayında olduğu gibi kalır; yalnızca
"başlangıç noktası" kiraya çevrilir. Yani bu, kira ilanlarıyla eğitilmiş bir model DEĞİLDİR → arayüz bunu söyler
(uyarı: rent_from_sale_ratio).

Belirsizlik: tek bir konutun kira getirisi il ortalamasından sapar (küçük daireler daha yüksek, lüks konutlar
daha düşük getiri). Bu sapma için ayrı veri yok → σ (log) VARSAYILDI (0,15) ve aralık √(q² + (z·σ)²) genişletilir.

Oran tablosu model dosyasının (Bundle.rent) parçasıdır → TCMB verisi güncellenince yeni kira modeli sürümü.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from statistics import NormalDist, median
import math

from . import calibration as kal
from .bolge import IL_ADI

KIRA_SIGMA_VARSAYILAN = 0.15          # konut bazında getiri sapması (log) — VARSAYILDI
YILLIK_GETIRI_ARALIGI = (0.01, 0.20)  # bunun dışındaki il oranı şüpheli → Türkiye oranı kullanılır
_SIRA = {"il": 0, "bolge": 1, "bolge_ort": 2, "ulke": 3}


@dataclass
class RentRatio:
    source: str
    period: str
    ratio: dict[int, float]            # il → aylık kira / satış değeri
    kind: dict[int, str]               # il → oranın en zayıf kaynağı: "il" | "bolge" | "bolge_ort" | "ulke"
    district_province: dict[int, int]  # ilçe → il
    spread_log: float = KIRA_SIGMA_VARSAYILAN
    notes: list[str] = field(default_factory=list)

    def for_district(self, district_id) -> tuple[float, dict] | None:
        try:
            il = self.district_province.get(int(district_id))
        except (TypeError, ValueError):
            return None
        if il is None or il not in self.ratio:
            return None
        r = self.ratio[il]
        return r, {"province_id": il, "province": IL_ADI.get(il), "kind": self.kind[il], "monthly_ratio": r,
                   "annual_yield": 12 * r, "period": self.period}

    def widen(self, q: float, confidence_level: float) -> float:
        z = NormalDist().inv_cdf((1 + confidence_level) / 2)
        return math.sqrt(q * q + (z * self.spread_log) ** 2)

    def to_dict(self) -> dict:
        return {"source": self.source, "period": self.period, "ratio": {str(k): v for k, v in self.ratio.items()},
                "kind": {str(k): v for k, v in self.kind.items()},
                "district_province": {str(k): v for k, v in self.district_province.items()},
                "spread_log": self.spread_log, "notes": self.notes}

    @classmethod
    def from_dict(cls, d: dict) -> "RentRatio":
        return cls(d["source"], d["period"], {int(k): float(v) for k, v in d["ratio"].items()},
                   {int(k): str(v) for k, v in d["kind"].items()},
                   {int(k): int(v) for k, v in d["district_province"].items()},
                   float(d.get("spread_log", KIRA_SIGMA_VARSAYILAN)), list(d.get("notes", [])))


def build(fiyat_rows: list[tuple[str, float]], kira_rows: list[tuple[str, float]], period: str,
          district_province: dict[int, int], spread_log: float = KIRA_SIGMA_VARSAYILAN,
          source: str = "TCMB EVDS — değerlemesi yapılan konutların birim kiraları / birim fiyatları") -> RentRatio:
    """fiyat_rows / kira_rows: (TCMB'deki ad, TL/m²). İl → bölge → bölge ortalaması → Türkiye önceliği
    (calibration.build ile aynı). Kira birimi AYLIK varsayılır; oranların ortancası yıllık %1–20 getiri yerine
    aylık %1–20 gibi görünüyorsa (yani seri YILLIK kira ise) 12'ye bölünür ve not düşülür."""
    f = kal.build(fiyat_rows, period, district_province, 0.0, ref_province=None)
    k = kal.build(kira_rows, period, district_province, 0.0, ref_province=None)
    notes = [f"fiyat: {n}" for n in f.notes] + [f"kira: {n}" for n in k.notes]
    ortak = sorted(set(f.level) & set(k.level))
    if not ortak:
        raise ValueError("Birim fiyat ve birim kira tablolarında ortak il yok — oran kurulamaz.")
    ratio = {il: k.level[il] / f.level[il] for il in ortak}
    kind = {il: max(f.level_kind[il], k.level_kind[il], key=_SIRA.__getitem__) for il in ortak}

    orta = median(ratio.values())
    bolen = 1
    if YILLIK_GETIRI_ARALIGI[0] <= orta <= YILLIK_GETIRI_ARALIGI[1]:
        bolen = 12
        ratio = {il: r / 12 for il, r in ratio.items()}
        notes.append(f"kira serisi YILLIK görünüyor (ortanca oran {orta:.3f}) → 12'ye bölündü")
    lo, hi = YILLIK_GETIRI_ARALIGI
    orta_yillik = 12 * median(ratio.values())
    if not lo <= orta_yillik <= hi:
        raise ValueError(f"Ortanca yıllık brüt kira getirisi %{orta_yillik * 100:.1f} — beklenen %{lo * 100:g}–%{hi * 100:g}. "
                         "Birim kira serisi yanlış seçilmiş olabilir (birim/dönem kontrol edilmeli).")

    # Ülke oranı: Türkiye satırı iki tabloda da varsa onunla, yoksa illerin geometrik ortalaması.
    ulke = None
    tf = [v for a, v in fiyat_rows if _ulke_mu(a)]
    tk = [v for a, v in kira_rows if _ulke_mu(a)]
    if tf and tk:
        ulke = float(tk[0]) / float(tf[0]) / bolen
    if ulke is None or not lo <= 12 * ulke <= hi:
        ulke = math.exp(sum(map(math.log, ratio.values())) / len(ratio))
    for il in list(ratio):
        if not lo <= 12 * ratio[il] <= hi:
            notes.append(f"{IL_ADI[il]}: yıllık getiri %{12 * ratio[il] * 100:.1f} şüpheli → Türkiye oranı kullanıldı")
            ratio[il], kind[il] = ulke, "ulke"
    for il in IL_ADI:  # iki tablodan birinde hiç olmayan il → Türkiye oranı
        if il not in ratio:
            ratio[il], kind[il] = ulke, "ulke"
    return RentRatio(source, period, ratio, kind, {int(a): int(b) for a, b in district_province.items()},
                     float(spread_log), notes)


def _ulke_mu(ad: str) -> bool:
    from .bolge import ad_coz
    r = ad_coz(ad)
    return r is not None and r[0] == "ulke"
