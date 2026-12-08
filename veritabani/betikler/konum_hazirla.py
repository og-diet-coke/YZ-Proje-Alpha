"""PTT kaynaklı il/ilçe/mahalle listesini temizleyip depodaki CSV'ye çevirir.

Girdi (biri):
  * turkey-neighbourhoods npm paketindeki `src/data/neighbourhoods.json`  (MIT, PTT posta kodu listesinden üretilmiş)
      satır: [plaka, il, ilçe, mahalle, posta_kodu]
  * PTT'nin güncel listesi: https://postakodu.ptt.gov.tr/Dosyalar/pk_list.zip içindeki .xlsx
      sütunlar: il, ilçe, semt_bucak_belde, Mahalle, PK   (okumak için: pip install openpyxl)

Çıktı: veritabani/veri/konum/mahalleler.csv  (plaka, il, ilce, mahalle, posta_kodu)

Temizlik kuralları (kaynakta veri DEĞİŞTİRİLMEZ, yalnızca yazım düzeltilir):
  * "Mah" → "Mahallesi"; çoklu boşluk → tek boşluk
  * Parantez içi ve noktadan sonraki ilk harf büyük (Türkçe kurallarıyla: i → İ)
      "Yeşiltepe Mah (koçaklı Köyü)" → "Yeşiltepe Mahallesi (Koçaklı Köyü)"
      "B.hayrettin Paşa Mah"         → "B.Hayrettin Paşa Mahallesi"
  * Parantezdeki bilgi (eski köy/belde adı) KORUNUR: aynı ilçede aynı adlı iki mahalleyi ayırır.

Kullanım:
  python veritabani/betikler/konum_hazirla.py --json <yol>/neighbourhoods.json
  python veritabani/betikler/konum_hazirla.py --ptt-xlsx <yol>/pk_list.xlsx
"""
from __future__ import annotations
import argparse
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "veri" / "konum" / "mahalleler.csv"


def tr_upper_first(s: str) -> str:
    if not s:
        return s
    c = s[0]
    return ({"i": "İ", "ı": "I"}.get(c) or c.upper()) + s[1:]


def tr_title(s: str) -> str:
    """PTT büyük harfli ham veri için: her kelime Türkçe kurallarla baş harfi büyük."""
    low = s.replace("I", "ı").replace("İ", "i").lower()
    return " ".join(tr_upper_first(w) for w in low.split())


def clean(name: str) -> str:
    s = re.sub(r"\s+", " ", name).strip()
    s = re.sub(r"\(\s*", "(", s)
    s = re.sub(r"\(([^\W\d_])", lambda m: "(" + tr_upper_first(m.group(1)), s)       # (koçaklı → (Koçaklı
    s = re.sub(r"\.([^\W\d_])", lambda m: "." + tr_upper_first(m.group(1)), s)      # B.hayrettin → B.Hayrettin
    s = re.sub(r"\bMah\b\.?", "Mahallesi", s)
    s = re.sub(r"\)(\S)", r") \1", s)                                                  # "Mah)osb" → "Mah) Osb"
    s = re.sub(r"\) ([^\W\d_])", lambda m: ") " + tr_upper_first(m.group(1)), s)
    return s


_TR = str.maketrans("İIıŞşĞğÜüÖöÇçÂâÎîÛû", "iiissgguuooccaaiiuu")


def tr_normalize(s: str) -> str:
    """DB'deki public.tr_normalize() ile aynı anahtar (benzersizlik bu anahtar üzerinden)."""
    return re.sub(r"\s+", " ", s.translate(_TR).lower()).strip()


def from_json(path: Path) -> list[tuple]:
    rows = json.loads(path.read_text(encoding="utf-8"))
    return [(r[0], r[1].strip(), r[2].strip(), clean(r[3]), r[4]) for r in rows]


def from_ptt_xlsx(path: Path) -> list[tuple]:
    from openpyxl import load_workbook
    ws = load_workbook(path, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = [str(h).strip() for h in next(it)]
    ix = {k: head.index(k) for k in ("il", "ilçe", "Mahalle", "PK")}
    out = []
    for r in it:
        if not r or not r[ix["PK"]]:
            continue
        pk = str(r[ix["PK"]]).strip().zfill(5)
        out.append((pk[:2], tr_title(str(r[ix["il"]])), tr_title(str(r[ix["ilçe"]])),
                    clean(tr_title(str(r[ix["Mahalle"]]))), pk))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--json", type=Path)
    g.add_argument("--ptt-xlsx", type=Path)
    ap.add_argument("--out", type=Path, default=OUT)
    a = ap.parse_args()
    rows = from_json(a.json) if a.json else from_ptt_xlsx(a.ptt_xlsx)
    # Aynı (il, ilçe, mahalle) birden çok posta koduyla veya yazım farkıyla ("Cuhalar"/"Çuhalar") gelebilir.
    # DB benzersizliği tr_normalize anahtarıyla → aynı anahtarda Türkçe karakteri çok olan yazım, sonra en küçük posta kodu.
    best: dict = {}
    for r in rows:
        k = (r[0], tr_normalize(r[2]), tr_normalize(r[3]))
        score = (sum(ch in "çğıöşüÇĞİÖŞÜ" for ch in r[3]), "-" + r[4])
        if k not in best or score > best[k][0]:
            best[k] = (score, r)
    uniq = sorted((v[1] for v in best.values()), key=lambda r: (int(r[0]), r[2], r[3]))
    a.out.parent.mkdir(parents=True, exist_ok=True)
    with a.out.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["plaka", "il", "ilce", "mahalle", "posta_kodu"])
        w.writerows(uniq)
    print(f"{len(uniq)} satır · {len({r[0] for r in uniq})} il · {len({(r[0], r[2]) for r in uniq})} ilçe → {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
