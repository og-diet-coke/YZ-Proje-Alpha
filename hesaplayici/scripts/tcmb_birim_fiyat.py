"""TCMB EVDS'ten il/bölge konut birim fiyatlarını (TL/m²) indir → data/tcmb_birim_fiyat.csv
(kiralık için birim kiralar: --grup bie_bk --cikti data/tcmb_birim_kira.csv)

Anahtar: evds3.tcmb.gov.tr → üye ol → giriş → profil → "API Anahtarı" (evds2'den alınan eski anahtar geçmeyebilir).
hesaplayici/.env içine:  TCMB_EVDS_ANAHTARI=...   (depoya/sohbete YAZMA; bu betik ekrana yazmaz)

Kullanım (hesaplayici klasöründe):
  python scripts/tcmb_birim_fiyat.py kesfet                  # adında "birim"/"konut" geçen veri gruplarını listele
  python scripts/tcmb_birim_fiyat.py seriler --grup bie_xxx  # gruptaki serileri ve çözülen il/bölge adlarını göster
  python scripts/tcmb_birim_fiyat.py indir --grup bie_xxx [--seri-ara "birim fiyat"] [--donem 2026-10]
  python scripts/tcmb_birim_fiyat.py indir --grup bie_bk --cikti data/tcmb_birim_kira.csv   # kiralık modül

Elle hazırlanmış CSV de olur (EVDS web arayüzünden Excel indirip): sütunlar  ad;tl_m2;donem
  ör.  İzmir;52340;2026-10     "TR32 Aydın, Denizli, Muğla";38110;2026-10     Türkiye;40150;2026-10

Not: EVDS adresleri resmî "EVDS Web Service Usage Guide"a göre yazıldı (önce evds3, olmazsa evds2 denenir;
TCMB_EVDS_TABAN ile başka adres verilebilir); seri kodları keşifle bulunur (denenmedi:
bu ortamdan tcmb.gov.tr'ye erişilemiyor). Kaynak gösterimi: "Kaynak: TCMB EVDS".
"""
from __future__ import annotations
import argparse
import csv
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from alpha_calc.bolge import IL_ADI, ad_coz, normal  # noqa: E402
from alpha_calc.envfile import load_dotenv  # noqa: E402

# EVDS 2026'da evds3'e taşındı (kullanıcı doğruladı, 2026-12-15). evds3 API yolu topluluk kaynağından
# (DOĞRULANMADI); olmazsa eski evds2 adresi denenir. Başka adres: .env'de TCMB_EVDS_TABAN=...
TABANLAR = [t for t in (os.getenv("TCMB_EVDS_TABAN"),
                        "https://evds3.tcmb.gov.tr/igmevdsms-dis/",
                        "https://evds2.tcmb.gov.tr/service/evds/") if t]
CIKTI = ROOT / "data" / "tcmb_birim_fiyat.csv"
_calisan: list[str] = []  # JSON döndüren ilk taban (sonraki isteklerde yalnızca o kullanılır)


def _ozet(govde: bytes, anahtar: str) -> str:
    t = govde.decode("utf-8", "replace").replace(anahtar, "[ANAHTAR]")
    t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", t, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", t).strip()[:300] or "(boş yanıt)"


def _tek_istek(taban: str, yol: str, anahtar: str):
    """(veri, None) ya da (None, tanı metni). Tanı metni anahtarı İÇERMEZ."""
    req = urllib.request.Request(taban + yol, headers={"key": anahtar, "User-Agent": "alpha-calc",
                                                       "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            govde, tur, son = r.read(), r.headers.get("Content-Type", "?"), r.geturl()
            kod = r.status
    except urllib.error.HTTPError as e:
        ipucu = " (anahtar hatalı/eksik olabilir)" if e.code in (401, 403) else ""
        return None, f"HTTP {e.code}{ipucu} — {_ozet(e.read() or b'', anahtar)}"
    except urllib.error.URLError as e:
        return None, f"bağlanılamadı: {e.reason}"
    try:
        return json.loads(govde.decode("utf-8-sig")), None
    except ValueError:
        u = urllib.parse.urlsplit(son)
        return None, (f"JSON değil — HTTP {kod}, tür {tur}, son adres {u.scheme}://{u.netloc}{u.path[:80]}\n"
                      f"          içerik: {_ozet(govde, anahtar)}")


def _istek(yol: str):
    anahtar = (os.getenv("TCMB_EVDS_ANAHTARI") or "").strip()
    if not anahtar:
        sys.exit("TCMB_EVDS_ANAHTARI tanımlı değil — hesaplayici/.env dosyasına ekle (bkz. dosya başı).")
    hatalar = []
    for taban in (_calisan or TABANLAR):
        veri, hata = _tek_istek(taban, yol, anahtar)
        if hata is None:
            if not _calisan:
                _calisan.append(taban)
                print(f"[EVDS ] çalışan adres: {taban}")
            return veri
        hatalar.append(f"  {taban}\n          {hata}")
    sys.exit("EVDS'ten JSON alınamadı (istek: " + yol.split("&")[0] + "):\n" + "\n".join(hatalar)
             + "\nBu çıktıyı olduğu gibi paylaşabilirsin; anahtar yazılmıyor.")


def _ad(s: dict, *anahtarlar) -> str:
    for k in anahtarlar:
        if s.get(k):
            return str(s[k])
    return ""


def bolge_bul(seri_adi: str):
    """Seri adından il/bölge/Türkiye çöz: önce tamamı, sonra ' - ', ':', '(' ile ayrılmış parçalar (sondan başa)."""
    r = ad_coz(seri_adi)
    if r:
        return r
    parcalar = [p.strip(" )") for p in re.split(r"\s+-\s+|:|\(|\)|\|", seri_adi) if p.strip(" )")]
    for p in reversed(parcalar):
        r = ad_coz(p)
        if r:
            return r
    # evds3 adları "İzmir Konut Birim Fiyatları" biçiminde → seri türünü anlatan sözcükleri at, kalanı çöz
    kalan = " ".join(w for w in normal(seri_adi).split() if w not in _TUR_SOZCUKLERI)
    return ad_coz(kalan) if kalan else None


_TUR_SOZCUKLERI = {"konut", "konutlar", "konutlari", "konutlarin", "birim", "fiyat", "fiyati", "fiyatlari", "tl",
                   "m2", "m", "yeni", "olmayan", "ortalama", "ortalamasi", "degerleme", "degerlemesi", "yapilan",
                   "kira", "kiralar", "kiralari", "kirasi", "aylik"}


def _goster(r) -> str:
    if r is None:
        return "—"
    tur, kod = r
    return {"ulke": "Türkiye", "bolge": f"bölge {kod}", "il": f"il {IL_ADI.get(kod, kod)}"}[tur]


def kesfet(a):
    gruplar = _istek("datagroups/mode=0&type=json")
    terimler = [t.lower() for t in a.ara]
    n = 0
    for g in gruplar:
        ad = _ad(g, "DATAGROUP_NAME", "DATAGROUP_NAME_ENG")
        if any(t in ad.lower() for t in terimler):
            print(f"{g.get('DATAGROUP_CODE', '?'):<28} {ad}  [{g.get('FREQUENCY_STR', '')}]")
            n += 1
    print(f"\n{n} grup bulundu. Sıradaki adım: python scripts/tcmb_birim_fiyat.py seriler --grup <KOD>")


def _seriler(grup: str, ara: str | None):
    liste = _istek(f"serieList/type=json&code={urllib.parse.quote(grup)}")
    out = []
    for s in liste:
        ad = _ad(s, "SERIE_NAME", "SERIE_NAME_ENG")
        if ara and ara.lower() not in ad.lower():
            continue
        out.append((s.get("SERIE_CODE"), ad, bolge_bul(ad)))
    return out


def seriler(a):
    for kod, ad, r in _seriler(a.grup, a.seri_ara):
        print(f"{kod:<30} {_goster(r):<22} {ad}")


def indir(a):
    ss = [s for s in _seriler(a.grup, a.seri_ara) if s[2] is not None]
    if not ss:
        sys.exit("Bu grupta il/bölge adı çözülebilen seri yok (önce: seriler --grup ...).")
    bitis = date.today()
    bas = date(bitis.year - 2, 1, 1)
    deger: dict[str, tuple[str, float]] = {}
    for i in range(0, len(ss), 20):  # istek başına ≤20 seri
        kodlar = [k for k, _, _ in ss[i:i + 20]]
        veri = _istek(f"series={'-'.join(kodlar)}&startDate={bas:%d-%m-%Y}&endDate={bitis:%d-%m-%Y}&type=json")
        for satir in veri.get("items", []):
            tarih = str(satir.get("Tarih", ""))
            for k in kodlar:
                v = satir.get(k.replace(".", "_"))
                if v in (None, "", "null"):
                    continue
                if a.donem and not tarih.startswith(a.donem):
                    continue
                deger[k] = (tarih, float(v))  # tarih artan → en günceli kalır
    cikti = a.cikti or CIKTI
    cikti.parent.mkdir(parents=True, exist_ok=True)
    with cikti.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["ad", "tl_m2", "donem", "seri", "seri_adi"])
        for kod, ad, r in ss:
            if kod not in deger:
                print(f"[ATLA ] değer yok: {kod} {ad}")
                continue
            tarih, v = deger[kod]
            tur, k = r
            etiket = "Türkiye" if tur == "ulke" else (k if tur == "bolge" else IL_ADI[k])
            w.writerow([etiket, f"{v:.2f}", tarih, kod, ad])
            print(f"{_goster(r):<22} {v:>12,.0f} TL/m²  {tarih}")
    sonraki = "kira_modeli.py" if "kira" in cikti.name else "kalibre_et.py"
    print(f"\nYazıldı: {cikti}  — sıradaki adım: python scripts/{sonraki} --help")


def main():
    load_dotenv()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    alt = ap.add_subparsers(dest="komut", required=True)
    k = alt.add_parser("kesfet"); k.add_argument("--ara", nargs="+", default=["birim", "konut"])
    k.set_defaults(f=kesfet)
    for ad, f in (("seriler", seriler), ("indir", indir)):
        p = alt.add_parser(ad); p.add_argument("--grup", required=True); p.add_argument("--seri-ara")
        if ad == "indir":
            p.add_argument("--donem", help="ör. 2026-10 (varsayılan: en güncel dönem)")
            p.add_argument("--cikti", type=Path, help="çıktı CSV (varsayılan: data/tcmb_birim_fiyat.csv)")
        p.set_defaults(f=f)
    a = ap.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
