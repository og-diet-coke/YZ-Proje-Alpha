"""Model dosyasına TCMB il/bölge konut birim fiyatı kalibrasyonu ekle → yeni model dosyası (yeni sürüm).

  python scripts/kalibre_et.py --model models/izmir_0.1.2.json --birim-fiyat data/tcmb_birim_fiyat.csv \
      --surum 0.2.0 --out models/izmir_0.2.0.json
  python scripts/publish_model.py --version 0.2.0 --from-file models/izmir_0.2.0.json --activate

İlçe → il eşlemesi veri tabanından SALT-OKUNUR okunur (ALPHA_DATABASE_URL; public.districts). DB'ye yazmaz.
Ne yapar / neden: src/alpha_calc/calibration.py başındaki açıklama.
"""
from __future__ import annotations
import argparse
import csv
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from alpha_calc import calibration as kal  # noqa: E402
from alpha_calc.bolge import IL_ADI, ad_coz  # noqa: E402
from alpha_calc.envfile import load_dotenv  # noqa: E402
from alpha_calc.training import Bundle  # noqa: E402


def oku_birim_fiyat(path: Path) -> tuple[list[tuple[str, float]], str]:
    text = path.read_text(encoding="utf-8-sig")
    ayrac = ";" if text.splitlines()[0].count(";") >= text.splitlines()[0].count(",") else ","
    rows, donemler = [], Counter()
    for r in csv.DictReader(text.splitlines(), delimiter=ayrac):
        ad, v = (r.get("ad") or "").strip(), (r.get("tl_m2") or "").strip()
        if not ad or not v:
            continue
        if "," in v and ayrac == ";":  # Türkçe biçim: 52.340,50
            v = v.replace(".", "").replace(",", ".")
        rows.append((ad, v))
        if r.get("donem"):
            donemler[r["donem"].strip()] += 1
    cozulen = Counter(ad_coz(a) for a, _ in rows if ad_coz(a))
    tekrar = [k for k, n in cozulen.items() if n > 1]
    if tekrar:
        sys.exit(f"Aynı il/bölge için birden çok satır var: {tekrar} — tek tür seri seç (ör. --seri-ara 'birim fiyat').")
    if len(donemler) > 1:
        print(f"[UYARI] Birden çok dönem karışık: {dict(donemler)}")
    return rows, (donemler.most_common(1)[0][0] if donemler else "belirtilmedi")


def ilce_il_esleme() -> dict[int, int]:
    from alpha_calc import db
    with db.connect(connect_timeout=20) as conn, conn.cursor() as cur:
        cur.execute("select id, province_id from public.districts")
        return {int(i): int(p) for i, p in cur.fetchall()}


def main() -> int:
    load_dotenv()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", type=Path, required=True)
    ap.add_argument("--birim-fiyat", type=Path, default=ROOT / "data" / "tcmb_birim_fiyat.csv")
    ap.add_argument("--surum", required=True, help="yeni model sürümü, ör. 0.2.0 (etikete yazılır)")
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()

    for yol, ne in ((a.model, "Model dosyası"), (a.birim_fiyat, "Birim fiyat dosyası")):
        if not yol.exists():
            var = ", ".join(sorted(p.name for p in yol.parent.glob("*"))) if yol.parent.exists() else "klasör yok"
            print(f"{ne} bulunamadı: {yol}\n  {yol.parent} içinde: {var}", file=sys.stderr)
            return 2
    print("[1/3] model okunuyor…", flush=True)
    b = Bundle.from_json(a.model.read_text(encoding="utf-8"))
    rows, donem = oku_birim_fiyat(a.birim_fiyat)
    print("[2/3] ilçe → il eşlemesi veri tabanından okunuyor (salt-okunur)…", flush=True)
    try:
        esleme = ilce_il_esleme()
    except KeyError:
        print("ALPHA_DATABASE_URL tanımlı değil — hesaplayici/.env dosyasına ekle.", file=sys.stderr)
        return 2
    except Exception as e:  # bağlantı/zaman aşımı; bağlantı dizesi yazdırılmaz
        print(f"Veri tabanına bağlanılamadı: {type(e).__name__}", file=sys.stderr)
        return 3
    print(f"      {len(esleme)} ilçe okundu.\n[3/3] kalibrasyon kuruluyor…\n", flush=True)
    spread = kal.location_spread(b.ridge)
    cal = kal.build(rows, donem, esleme, spread)
    for n in cal.notes:
        print(f"[NOT  ] {n}")

    print(f"Kaynak: {cal.source}  dönem: {cal.period}")
    print(f"Referans: {IL_ADI[cal.ref_province]} = {cal.ref_level:,.0f} TL/m²   il içi yayılım σ = {spread:.3f} (log)")
    tur = Counter(cal.level_kind.values())
    print(f"İl düzeyleri: {tur.get('il', 0)} il değeri, {tur.get('bolge', 0)} bölge değeri, "
          f"{tur.get('bolge_ort', 0)} bölgedeki illerin ortalaması, {tur.get('ulke', 0)} Türkiye değeri; "
          f"{81 - len(cal.level)} il eksik (bu illerde düzeltme yapılmaz)")
    print(f"{'il':<16}{'kaynak':<10}{'TL/m²':>10}{'oran':>8}")
    for il in sorted(cal.level, key=lambda k: -cal.level[k]):
        print(f"{IL_ADI[il]:<16}{cal.level_kind[il]:<10}{cal.level[il]:>10,.0f}{cal.level[il] / cal.ref_level:>8.2f}")

    b.calibration = cal
    eski = b.meta.get("label", "")
    b.meta["label"] = f"price_sale_izmir-{a.surum} (Kaggle İzmir 2024 + TCMB il düzeyi {donem})"
    b.meta["calibrated_from"] = eski
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(b.to_json(), encoding="utf-8")
    print(f"\nYazıldı: {a.out}\nSıradaki adım: python scripts/publish_model.py --version {a.surum} --from-file {a.out.as_posix()} --activate")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
