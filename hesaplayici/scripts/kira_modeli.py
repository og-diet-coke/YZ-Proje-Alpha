"""Satış modeli + TCMB il kira/fiyat oranı → kira modeli dosyası (kiralık taşınmazlar için aylık kira önerisi).

  python scripts/tcmb_birim_fiyat.py indir --grup bie_bk --cikti data/tcmb_birim_kira.csv
  python scripts/kira_modeli.py --model models/izmir_0.2.0.json --surum 0.1.0 --out models/kira_0.1.0.json
  python scripts/publish_model.py --name price_rent --version 0.1.0 --from-file models/kira_0.1.0.json --activate

--model: yayındaki SATIŞ modeli dosyası (TCMB il düzeyi kalibrasyonlu olanı). Birim fiyat ve birim kira tabloları
AYNI dönemden olmalı. İlçe → il eşlemesi veri tabanından SALT-OKUNUR okunur (ALPHA_DATABASE_URL). DB'ye yazmaz.
Yaklaşım ve varsayımlar: src/alpha_calc/kira.py başındaki açıklama.
"""
from __future__ import annotations
import argparse
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "scripts"))

from alpha_calc import kira  # noqa: E402
from alpha_calc.bolge import IL_ADI  # noqa: E402
from alpha_calc.envfile import load_dotenv  # noqa: E402
from alpha_calc.training import Bundle  # noqa: E402
from kalibre_et import ilce_il_esleme, oku_birim_fiyat  # noqa: E402


def main() -> int:
    load_dotenv()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", type=Path, required=True, help="satış modeli dosyası, ör. models/izmir_0.2.0.json")
    ap.add_argument("--birim-fiyat", type=Path, default=ROOT / "data" / "tcmb_birim_fiyat.csv")
    ap.add_argument("--birim-kira", type=Path, default=ROOT / "data" / "tcmb_birim_kira.csv")
    ap.add_argument("--surum", required=True, help="kira modeli sürümü, ör. 0.1.0")
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--sigma", type=float, default=kira.KIRA_SIGMA_VARSAYILAN,
                    help=f"konut bazında getiri belirsizliği (log), varsayılan {kira.KIRA_SIGMA_VARSAYILAN}")
    a = ap.parse_args()

    for yol, ne in ((a.model, "Model dosyası"), (a.birim_fiyat, "Birim fiyat dosyası"), (a.birim_kira, "Birim kira dosyası")):
        if not yol.exists():
            var = ", ".join(sorted(p.name for p in yol.parent.glob("*"))) if yol.parent.exists() else "klasör yok"
            print(f"{ne} bulunamadı: {yol}\n  {yol.parent} içinde: {var}", file=sys.stderr)
            return 2
    print("[1/3] satış modeli ve TCMB tabloları okunuyor…", flush=True)
    b = Bundle.from_json(a.model.read_text(encoding="utf-8"))
    if b.rent is not None or b.meta.get("listing_type") == "rent":
        print("--model bir KİRA modeli; satış modelini verin (ör. models/izmir_0.2.0.json).", file=sys.stderr)
        return 2
    fiyat, donem_f = oku_birim_fiyat(a.birim_fiyat)
    kirat, donem_k = oku_birim_fiyat(a.birim_kira)
    if donem_f != donem_k:
        print(f"[UYARI] dönemler farklı: birim fiyat {donem_f}, birim kira {donem_k} — aynı çeyreği indirmeniz önerilir "
              f"(tcmb_birim_fiyat.py indir ... --donem {donem_k[:7]})")
    print("[2/3] ilçe → il eşlemesi veri tabanından okunuyor (salt-okunur)…", flush=True)
    try:
        esleme = ilce_il_esleme()
    except KeyError:
        print("ALPHA_DATABASE_URL tanımlı değil — hesaplayici/.env dosyasına ekle.", file=sys.stderr)
        return 2
    except Exception as e:  # bağlantı dizesi yazdırılmaz
        print(f"Veri tabanına bağlanılamadı: {type(e).__name__}", file=sys.stderr)
        return 3
    print(f"      {len(esleme)} ilçe okundu.\n[3/3] kira/fiyat oranları kuruluyor…\n", flush=True)
    try:
        r = kira.build(fiyat, kirat, donem_k, esleme, a.sigma)
    except ValueError as e:
        print(f"Kurulamadı: {e}", file=sys.stderr)
        return 4
    for n in r.notes:
        print(f"[NOT  ] {n}")
    tur = Counter(r.kind.values())
    print(f"Kaynak: {r.source}  dönem: {r.period}  belirsizlik σ = {r.spread_log:.2f} (log, varsayılan)")
    print(f"İl oranları: {tur.get('il', 0)} il değeri, {tur.get('bolge', 0)} bölge, {tur.get('bolge_ort', 0)} "
          f"bölge ortalaması, {tur.get('ulke', 0)} Türkiye")
    print(f"{'il':<16}{'kaynak':<10}{'aylık oran':>11}{'yıllık getiri':>15}{'10 Mn TL evin kirası':>22}")
    for il in sorted(r.ratio, key=lambda k: -r.ratio[k]):
        print(f"{IL_ADI[il]:<16}{r.kind[il]:<10}{r.ratio[il]:>11.5f}{12 * r.ratio[il]:>14.1%}{1e7 * r.ratio[il]:>20,.0f} TL")

    b.rent = r
    b.meta["listing_type"] = "rent"
    b.meta["rent_from"] = b.meta.get("label", "")
    b.meta["label"] = f"price_rent-{a.surum} (satış modeli × TCMB kira/fiyat oranı {r.period})"
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(b.to_json(), encoding="utf-8")
    print(f"\nYazıldı: {a.out}\nSıradaki adım: python scripts/publish_model.py --name price_rent --version {a.surum} "
          f"--from-file {a.out.as_posix()} --activate")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
