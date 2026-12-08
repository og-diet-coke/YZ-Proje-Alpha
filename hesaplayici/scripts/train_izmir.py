"""İzmir 2024 (Kaggle, MIT) verisiyle model eğit → metrikleri yazdır → models/izmir_<sürüm>.json.

  python scripts/train_izmir.py                       # eğit + değerlendir + yerel dosyaya yaz
  python scripts/train_izmir.py --use-as-active       # ayrıca models/active.json (yerel API bunu kullanır)

İlçe kimlikleri: .env'de ALPHA_DATABASE_URL varsa DB'den (salt-okunur), yoksa
veritabani/veri/ilan/izmir_ilce_kimlikleri.csv anlık görüntüsünden (uzak proje, 2026-12-08).
Uzak DB'ye kayıt/yayın için: scripts/publish_model.py (Storage anahtarı gerekir).
"""
from __future__ import annotations
import argparse
import csv
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / "src"))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from alpha_calc.evaluate import regression_metrics  # noqa: E402
from alpha_calc.service import Predictor  # noqa: E402
from alpha_calc.sources import izmir_kaggle as src  # noqa: E402
from alpha_calc.training import train  # noqa: E402

CSV = ROOT / "veritabani" / "veri" / "ilan" / "izmir_2024_kaggle.csv"
IDS = ROOT / "veritabani" / "veri" / "ilan" / "izmir_ilce_kimlikleri.csv"


def district_ids() -> tuple[dict, str]:
    url = os.getenv("ALPHA_DATABASE_URL")
    env = HERE.parent / ".env"
    if not url and env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            k, _, v = line.strip().partition("=")
            if k.strip() == "ALPHA_DATABASE_URL" and v.strip():
                url = v.split(" #")[0].strip().strip('"').strip("'")
    if url:
        import psycopg
        with psycopg.connect(url) as conn:
            conn.read_only = True
            rows = conn.execute("""select d.id, d.name from public.districts d join public.provinces p
                                    on p.id = d.province_id where p.plate_code = 35""").fetchall()
        return {src.tr_normalize(n): i for i, n in rows}, "DB"
    with IDS.open(encoding="utf-8") as f:
        return {src.tr_normalize(r["ilce"]): int(r["district_id"]) for r in csv.DictReader(f)}, IDS.name


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", default="0.1.0")
    ap.add_argument("--use-as-active", action="store_true")
    a = ap.parse_args()

    ids, ids_src = district_ids()
    df, rep = src.load(CSV, ids)
    print(f"== Veri ({CSV.name}; ilçe kimlikleri: {ids_src}; KFE çarpanı {src.KFE_FACTOR_2024_TO_2026_10})")
    print("\n".join(rep.lines()))

    b = train(df, label=f"price_sale_izmir-{a.version} (Kaggle İzmir 2024, KFE ile güncel)")
    m = b.meta
    print(f"\n== Model: tier={m['tier']}  eğitim={m.get('n_train_split')}  kalibrasyon={m.get('n_calibration')}  "
          f"test={m.get('n_test')}  uç değer dışlanan={m['n_excluded_outliers']}")
    for split, ms in b.metrics.items():
        print(f"  {split:<10} " + "  ".join(f"{k}={v:.3g}" for k, v in ms.items()))

    # Kıyas: aynı test kümesinde naif tahmin (ilçe medyan m² fiyatı × alan)
    from alpha_calc.evaluate import time_group_split
    from alpha_calc.training import _clean
    from alpha_calc.quality import flag_price_outliers
    from alpha_calc.schema import COLS as c, CONFIG
    d, _ = _clean(df, c)
    d = d.join(flag_price_outliers(d, c, CONFIG).drop(columns=[x for x in [] if x]), rsuffix="_q")
    d = d[~d["excluded_from_training"]].reset_index(drop=True)
    tr, ca, te = time_group_split(d, c)
    ppm = (d.loc[tr, c.target] / d.loc[tr, c.gross]).groupby(d.loc[tr, c.district]).median()
    naive = d.loc[te, c.gross] * d.loc[te, c.district].map(ppm).fillna(ppm.median())
    nm = regression_metrics(d.loc[te, c.target].to_numpy(float), naive.to_numpy(float))
    print("  naif(ilçe m² medyanı) " + "  ".join(f"{k}={v:.3g}" for k, v in nm.items()))

    p = Predictor(b)
    ex = {"district_id": ids[src.tr_normalize("Karşıyaka")], "property_type_code": "apartment",
          "gross_area_m2": 120, "building_age": 10}
    r = p.predict(ex)
    print(f"\n== Örnek: Karşıyaka, daire, 120 m² brüt, 10 yaşında → {r['price']:,} TL "
          f"[{r['price_lower']:,} – {r['price_upper']:,}]  uyarılar={r['warnings']}")
    for k in r["contributions"]:
        print(f"   {k['label_tr']:<16}{k['pct_effect']:+6.1f}%  {k['try_effect']:+13,.0f} TL{'  (tahmin edildi)' if k['is_imputed'] else ''}")

    out = HERE.parent / "models" / f"izmir_{a.version}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(b.to_json(), encoding="utf-8")
    if a.use_as_active:
        (HERE.parent / "models" / "active.json").write_text(b.to_json(), encoding="utf-8")
    print(f"\nmodel → {out}{' (+ models/active.json)' if a.use_as_active else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
