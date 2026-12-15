"""İl plaka kodları, adları ve İBBS Düzey 2 bölgeleri (TÜİK sınıflaması). Statik, herkese açık başvuru verisi.

DB'deki public.provinces.id = plaka kodu (2026-12-15 doğrulandı: 81/81). TCMB'nin birim fiyat tablolarında
il ve bölge adları farklı yazımlarla gelebilir ("İSTANBUL", "Istanbul", "Afyon", "TR10 İstanbul", "Aydın, Denizli,
Muğla") → ad_kodu() bunları plaka koduna / bölge koduna çevirir.
"""
from __future__ import annotations
import re
import unicodedata

IL_ADI: dict[int, str] = {
    1: "Adana", 2: "Adıyaman", 3: "Afyonkarahisar", 4: "Ağrı", 5: "Amasya", 6: "Ankara", 7: "Antalya", 8: "Artvin",
    9: "Aydın", 10: "Balıkesir", 11: "Bilecik", 12: "Bingöl", 13: "Bitlis", 14: "Bolu", 15: "Burdur", 16: "Bursa",
    17: "Çanakkale", 18: "Çankırı", 19: "Çorum", 20: "Denizli", 21: "Diyarbakır", 22: "Edirne", 23: "Elazığ",
    24: "Erzincan", 25: "Erzurum", 26: "Eskişehir", 27: "Gaziantep", 28: "Giresun", 29: "Gümüşhane", 30: "Hakkari",
    31: "Hatay", 32: "Isparta", 33: "Mersin", 34: "İstanbul", 35: "İzmir", 36: "Kars", 37: "Kastamonu", 38: "Kayseri",
    39: "Kırklareli", 40: "Kırşehir", 41: "Kocaeli", 42: "Konya", 43: "Kütahya", 44: "Malatya", 45: "Manisa",
    46: "Kahramanmaraş", 47: "Mardin", 48: "Muğla", 49: "Muş", 50: "Nevşehir", 51: "Niğde", 52: "Ordu", 53: "Rize",
    54: "Sakarya", 55: "Samsun", 56: "Siirt", 57: "Sinop", 58: "Sivas", 59: "Tekirdağ", 60: "Tokat", 61: "Trabzon",
    62: "Tunceli", 63: "Şanlıurfa", 64: "Uşak", 65: "Van", 66: "Yozgat", 67: "Zonguldak", 68: "Aksaray", 69: "Bayburt",
    70: "Karaman", 71: "Kırıkkale", 72: "Batman", 73: "Şırnak", 74: "Bartın", 75: "Ardahan", 76: "Iğdır", 77: "Yalova",
    78: "Karabük", 79: "Kilis", 80: "Osmaniye", 81: "Düzce",
}

# İBBS Düzey 2 (26 bölge) → plaka kodları
IBBS2: dict[str, tuple[int, ...]] = {
    "TR10": (34,), "TR21": (59, 22, 39), "TR22": (10, 17), "TR31": (35,), "TR32": (9, 20, 48),
    "TR33": (45, 3, 43, 64), "TR41": (16, 26, 11), "TR42": (41, 54, 81, 14, 77), "TR51": (6,), "TR52": (42, 70),
    "TR61": (7, 32, 15), "TR62": (1, 33), "TR63": (31, 46, 80), "TR71": (71, 68, 51, 50, 40), "TR72": (38, 58, 66),
    "TR81": (67, 78, 74), "TR82": (37, 18, 57), "TR83": (55, 60, 19, 5), "TR90": (61, 52, 28, 53, 8, 29),
    "TRA1": (25, 24, 69), "TRA2": (4, 36, 76, 75), "TRB1": (44, 23, 12, 62), "TRB2": (65, 49, 13, 30),
    "TRC1": (27, 2, 79), "TRC2": (63, 21), "TRC3": (47, 72, 73, 56),
}
BOLGE_OF: dict[int, str] = {il: b for b, iller in IBBS2.items() for il in iller}

_TR = str.maketrans({"ı": "i", "İ": "i", "I": "i", "ş": "s", "Ş": "s", "ğ": "g", "Ğ": "g", "ü": "u", "Ü": "u",
                     "ö": "o", "Ö": "o", "ç": "c", "Ç": "c", "â": "a", "Â": "a", "î": "i", "û": "u"})


def normal(s: str) -> str:
    """Türkçe harf/büyük-küçük/aksan farklarını kaldırır: "İSTANBUL" = "Istanbul" = "istanbul"."""
    s = unicodedata.normalize("NFC", str(s)).translate(_TR).lower()
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


_ADLAR = {normal(ad): il for il, ad in IL_ADI.items()}
_ADLAR.update({"afyon": 3, "icel": 33, "k maras": 46, "maras": 46, "urfa": 63, "antep": 27, "hakkari": 30})


def il_kodu(ad: str) -> int | None:
    """Tek bir il adı → plaka kodu (bilinmiyorsa None)."""
    return _ADLAR.get(normal(ad))


def ad_coz(ad: str) -> tuple[str, int | str] | None:
    """TCMB tablosundaki bir satır adını çözer:
    ("ulke", "TR") | ("bolge", "TR32") | ("il", 48) | None.
    Bölge: "TR32" kodu geçiyorsa ya da ad bir bölgenin illerinin TAMAMINI sayıyorsa (ör. "Aydın, Denizli, Muğla")."""
    n = normal(ad)
    if n in {"turkiye", "tr", "turkiye geneli", "toplam"}:
        return ("ulke", "TR")
    m = re.search(r"\btr\s?([0-9a-c]{2})\b", n)
    if m and f"TR{m.group(1).upper()}" in IBBS2:
        return ("bolge", f"TR{m.group(1).upper()}")
    if n in _ADLAR:
        il = _ADLAR[n]
        # Tek ilden oluşan bölgeler (İstanbul, İzmir, Ankara) il olarak döner.
        return ("il", il)
    ham = re.sub(r"\bTR\s?[0-9A-Ca-c]{2}\b", " ", str(ad))
    parcalar = [normal(p) for p in re.split(r"[,;/\-–]| ve ", ham) if normal(p)]
    iller = {_ADLAR.get(p) for p in parcalar}
    if None not in iller and len(iller) > 1:
        for b, b_iller in IBBS2.items():
            if set(b_iller) == iller:
                return ("bolge", b)
    return None
