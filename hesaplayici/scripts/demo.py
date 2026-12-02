"""Uçtan uca demo (SENTETİK veri): eğit → metrikler → örnek tahminler → models/active.json"""
import json
from pathlib import Path
from alpha_calc.synthetic import make_synthetic
from alpha_calc.training import train
from alpha_calc.service import Predictor

b = train(make_synthetic(), label="demo-sentetik")
print(json.dumps({"meta": {k: v for k, v in b.meta.items() if k != "feature_spec"}, "metrics": b.metrics}, indent=1, ensure_ascii=False))
Path("models").mkdir(exist_ok=True)
Path("models/active.json").write_text(b.to_json(), encoding="utf-8")
p = Predictor(b)
full = dict(district_id=3, neighborhood_id=14, property_type_code="apartment", gross_area_m2=120, net_area_m2=104, building_age=8, floor=4)
for title, inp in [("Tam girdi", full), ("Net alan, yaş, kat yok", {**full, "net_area_m2": None, "building_age": None, "floor": None})]:
    r = p.predict(inp)
    print(f"\n== {title}: {r['price']:,} TRY  [{r['price_lower']:,} – {r['price_upper']:,}]  ({r['tier']})  uyarı={r['warnings']}")
    for c in r["contributions"]:
        print(f"   {c['label_tr']:<16}{c['pct_effect']:+6.1f}%  {c['try_effect']:+12,.0f} TRY  {'(tahmin edildi)' if c['is_imputed'] else ''}")
