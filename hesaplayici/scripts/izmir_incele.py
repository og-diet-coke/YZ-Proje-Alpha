"""Kaggle "Izmir-House-Prices" CSV'sini İNCELER — hiçbir şey yazmaz.

Çalıştır (hesaplayici klasöründe):  python scripts/izmir_incele.py
İsteğe bağlı yol:                   python scripts/izmir_incele.py data/dosya.csv

Çıktının tamamını Hesaplayıcı'ya yapıştır. Çıktıda kişisel veri veya şifre yoktur; yalnızca özet istatistik,
sütun değer örnekleri ve ilçe adlarının veri tabanındaki ilçelerle eşleşip eşleşmediği bulunur.
.env içinde ALPHA_DATABASE_URL varsa ilçe eşleşmesi veri tabanından SALT-OKUNUR denetlenir.
"""
from __future__ import annotations
import os
import re
import sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
_TR = str.maketrans("İIıŞşĞğÜüÖöÇçÂâÎîÛû", "iiissgguuooccaaiiuu")


def norm(s) -> str:
    return re.sub(r"\s+", " ", str(s).translate(_TR).lower()).strip()


def find_csv() -> Path:
    if len(sys.argv) > 1:
        return Path(sys.argv[1])
    files = sorted((ROOT / "data").glob("*.csv"))
    if not files:
        sys.exit("hesaplayici/data/ içinde CSV bulunamadı.")
    if len(files) > 1:
        print(f"[BİLGİ] Birden çok CSV var, ilki kullanılıyor: {[f.name for f in files]}")
    return files[0]


def dsn() -> str | None:
    if os.getenv("ALPHA_DATABASE_URL"):
        return os.environ["ALPHA_DATABASE_URL"]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            k, _, v = line.strip().partition("=")
            if k.strip() == "ALPHA_DATABASE_URL" and v.strip():
                return v.split(" #")[0].strip().strip('"').strip("'")
    return None


def main() -> None:
    path = find_csv()
    df = pd.read_csv(path)
    pd.set_option("display.width", 160); pd.set_option("display.max_columns", 20)
    print(f"== Dosya: {path.name}  satır={len(df)}  sütun={list(df.columns)}")
    print("\n== Veri tipleri ve boş değer sayısı")
    print(pd.DataFrame({"tip": df.dtypes.astype(str), "boş": df.isna().sum(), "farklı": df.nunique()}))

    print("\n== Sayısal sütunlar (yüzdelikler)")
    num = df.select_dtypes("number")
    print(num.describe(percentiles=[.01, .05, .25, .5, .75, .95, .99]).T.round(1))

    for col in df.columns:
        if df[col].nunique() <= 30 or df[col].dtype == object:
            vc = df[col].astype(str).value_counts()
            print(f"\n== '{col}' en sık {min(15, len(vc))} değer (toplam {len(vc)} farklı)")
            print(vc.head(15).to_string())

    if "left" in df.columns:
        print("\n== 'left' sütununun ilk 10 değeri (sıra numarası mı?)")
        print(df["left"].head(10).tolist(), "  artan mı:", bool(df["left"].is_monotonic_increasing))

    if {"price", "area"} <= set(df.columns):
        ppm = (pd.to_numeric(df["price"], errors="coerce") / pd.to_numeric(df["area"], errors="coerce"))
        print("\n== m² fiyatı (TL) yüzdelikleri")
        print(ppm.describe(percentiles=[.01, .05, .25, .5, .75, .95, .99]).round(0).to_string())

    if "district" in df.columns:
        ilceler = sorted(df["district"].dropna().astype(str).unique())
        print(f"\n== Veri setindeki ilçeler ({len(ilceler)}): {ilceler}")
        url = dsn()
        if not url:
            print("[ATLA] DB eşleşmesi: ALPHA_DATABASE_URL yok")
            return
        import psycopg
        with psycopg.connect(url) as conn:
            conn.read_only = True
            with conn.cursor() as cur:
                cur.execute("""select d.name from public.districts d join public.provinces p on p.id = d.province_id
                                where p.plate_code = 35""")
                db = {norm(r[0]): r[0] for r in cur.fetchall()}
        eslesen = [i for i in ilceler if norm(i) in db]
        eslesmeyen = [i for i in ilceler if norm(i) not in db]
        print(f"== DB eşleşmesi (İzmir, {len(db)} ilçe): eşleşen {len(eslesen)} · eşleşmeyen {len(eslesmeyen)}")
        if eslesmeyen:
            print("   eşleşmeyenler:", eslesmeyen)
            print("   DB'deki adlar:", sorted(db.values()))
        cnt = df["district"].astype(str).map(lambda x: norm(x) in db).value_counts()
        print("   satır bazında eşleşen/eşleşmeyen:", cnt.to_dict())


if __name__ == "__main__":
    main()
