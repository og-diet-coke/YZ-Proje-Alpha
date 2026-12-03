"""Model eğit → Storage'a yükle → taslak kaydet (+ metrikler) → isteğe bağlı aktifleştir.

Kullanım (ortam değişkenleri: ALPHA_DATABASE_URL, ALPHA_SUPABASE_URL, ALPHA_SUPABASE_SERVICE_KEY):
  python scripts/publish_model.py --version 0.1.0                 # DB'deki gerçek veriyle eğit, TASLAK kaydet
  python scripts/publish_model.py --version 0.1.0 --activate      # ... ve aktifleştir (API en geç 5 dk'da alır)
  python scripts/publish_model.py --version 0.0.1 --synthetic-demo --dry-run   # yalnızca yerelde dene, hiçbir şey yazma

`--synthetic-demo`: SENTETİK veriyle eğitilmiş demo modeli. Uzak DB'ye yazılması proje kararıyla
YASAKTI; bu bayrak yalnızca kullanıcı açıkça isterse ve `--i-understand-synthetic` ile birlikte çalışır.
Sentetik modelin ilçe/mahalle kimlikleri gerçek konum tablosuyla eşleşmez → gerçek taşınmazlarda
`unseen_district` uyarısı ve düşük güven verir. Amaç yalnızca uçtan uca hattın çalıştığını görmektir.
"""
from __future__ import annotations
import argparse
import hashlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from alpha_calc import db, storage  # noqa: E402
from alpha_calc.synthetic import make_synthetic  # noqa: E402
from alpha_calc.training import InsufficientData, train  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True, help="anlamsal sürüm, ör. 0.1.0")
    ap.add_argument("--name", default=None, help="model adı (varsayılan: price_sale / demo_synthetic_sale)")
    ap.add_argument("--activate", action="store_true")
    ap.add_argument("--synthetic-demo", action="store_true")
    ap.add_argument("--i-understand-synthetic", action="store_true")
    ap.add_argument("--dry-run", action="store_true", help="eğit ve özetle; Storage/DB'ye yazma")
    a = ap.parse_args()

    name = a.name or ("demo_synthetic_sale" if a.synthetic_demo else "price_sale")
    if a.synthetic_demo:
        if not a.dry_run and not a.i_understand_synthetic:
            print("Sentetik modeli uzak DB'ye yazmak için --i-understand-synthetic gerekli.", file=sys.stderr)
            return 2
        bundle = train(make_synthetic(), label=f"{name}-{a.version} (SENTETİK DEMO)")
    else:
        with db.connect() as conn:
            try:
                bundle = train(db.read_training_dataset(conn, "sale"), label=f"{name}-{a.version}")
            except InsufficientData as e:
                print(f"Eğitim için yeterli veri yok: {e}", file=sys.stderr)
                return 3

    text = bundle.to_json()
    path = f"models/{name}/{a.version}.json"
    m = bundle.meta
    print(f"model: {name}@{a.version}  tier={m['tier']}  n={m['n_train_total']}  "
          f"sha256={hashlib.sha256(text.encode()).hexdigest()[:12]}  → {path}")
    for split, ms in bundle.metrics.items():
        print(f"  {split}: " + ", ".join(f"{k}={v:.4g}" for k, v in ms.items()))
    if a.dry_run:
        print("--dry-run: hiçbir şey yazılmadı.")
        return 0

    storage.upload_text(path, text)  # üzerine yazmaz; aynı sürüm ikinci kez yüklenemez
    with db.connect() as conn:
        mv_id = db.register_model(conn, bundle, name, a.version, artifact_path=path,
                                  notes="SENTETİK DEMO — gerçek piyasayı temsil etmez" if a.synthetic_demo else None)
        print(f"taslak kaydedildi: model_version_id={mv_id}")
        if a.activate:
            print("aktifleştirildi:", db.activate_model(conn, mv_id))
    return 0


if __name__ == "__main__":
    sys.exit(main())
