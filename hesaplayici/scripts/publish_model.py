"""Model eğit → Storage'a yükle → taslak kaydet (+ metrikler) → isteğe bağlı aktifleştir.

Kullanım (ortam değişkenleri: ALPHA_DATABASE_URL, ALPHA_SUPABASE_URL, ALPHA_SUPABASE_SERVICE_KEY):
  python scripts/publish_model.py --version 0.1.0                 # DB'deki gerçek veriyle eğit, TASLAK kaydet
  python scripts/publish_model.py --version 0.1.0 --activate      # ... ve aktifleştir (API en geç 5 dk'da alır)
  python scripts/publish_model.py --version 0.0.1 --synthetic-demo --dry-run   # yalnızca yerelde dene, hiçbir şey yazma
  python scripts/publish_model.py --version 0.1.0 --from-file models/izmir_0.1.0.json --activate
      # train_izmir.py'nin ürettiği (DB dışı kaynakla eğitilmiş) modeli yayımla — eğitim verisi DB'ye yazılmaz
  python scripts/publish_model.py --name price_rent --version 0.1.0 --from-file models/kira_0.1.0.json --activate
      # kira_modeli.py'nin ürettiği kira modeli (listing_type=rent); yalnızca kiralık modeli değiştirir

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
from alpha_calc.envfile import load_dotenv  # noqa: E402
from alpha_calc.synthetic import make_synthetic  # noqa: E402
from alpha_calc.training import Bundle, InsufficientData, train  # noqa: E402


def main() -> int:
    load_dotenv()  # hesaplayici/.env (tanımlı ortam değişkenlerini ezmez)
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True, help="anlamsal sürüm, ör. 0.1.0")
    ap.add_argument("--name", default=None, help="model adı (varsayılan: price_sale / demo_synthetic_sale)")
    ap.add_argument("--activate", action="store_true")
    ap.add_argument("--synthetic-demo", action="store_true")
    ap.add_argument("--i-understand-synthetic", action="store_true")
    ap.add_argument("--from-file", type=Path, default=None,
                    help="önceden eğitilmiş model dosyası (ör. models/izmir_0.1.0.json); yeniden eğitmez")
    ap.add_argument("--dry-run", action="store_true", help="eğit ve özetle; Storage/DB'ye yazma")
    a = ap.parse_args()

    name = a.name
    notes, segment = None, "all"
    if a.from_file is not None:
        if a.synthetic_demo:
            print("--from-file ile --synthetic-demo birlikte kullanılamaz.", file=sys.stderr)
            return 2
        if not a.from_file.exists():
            print(f"Model dosyası yok: {a.from_file} (önce: python scripts/train_izmir.py --version {a.version})",
                  file=sys.stderr)
            return 2
        bundle = Bundle.from_json(a.from_file.read_text(encoding="utf-8"))
        notes = f"Dosyadan yayımlandı: {a.from_file.name} — {bundle.meta.get('label', '')}"
        if bundle.calibration is not None:
            notes += f" — bölgesel düzey: {bundle.calibration.source}, dönem {bundle.calibration.period}"
        if bundle.rent is not None:
            # Kira ilanı verisi yok → metrikler alttaki SATIŞ modelinindir; kira doğruluğu ölçülmedi.
            notes += (f" — kira: {bundle.rent.source}, dönem {bundle.rent.period}; metrikler satış modelinindir "
                      f"(segment sale_basis), kira doğruluğu ölçülmedi")
            segment = "sale_basis"
    elif a.synthetic_demo:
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

    name = name or ("demo_synthetic_sale" if a.synthetic_demo
                    else "price_rent" if bundle.meta.get("listing_type") == "rent" else "price_sale")
    if (bundle.meta.get("listing_type") == "rent") != name.startswith("price_rent"):
        print(f"Model adı ({name}) ile ilan türü ({bundle.meta.get('listing_type')}) uyuşmuyor.", file=sys.stderr)
        return 2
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

    try:
        storage.upload_text(path, text)  # üzerine yazmaz; aynı sürüm ikinci kez yüklenemez
    except storage.StorageError as e:
        print(f"Storage'a yüklenemedi, hiçbir şey kaydedilmedi: {e}", file=sys.stderr)
        if "409" in str(e) or "400" in str(e):
            print("Bu sürüm daha önce yüklenmiş olabilir; farklı bir --version deneyin.", file=sys.stderr)
        return 4
    with db.connect() as conn:
        mv_id = db.register_model(conn, bundle, name, a.version, artifact_path=path, metric_segment=segment,
                                  notes="SENTETİK DEMO — gerçek piyasayı temsil etmez" if a.synthetic_demo else notes)
        print(f"taslak kaydedildi: model_version_id={mv_id}")
        if a.activate:
            print("aktifleştirildi:", db.activate_model(conn, mv_id))
    return 0


if __name__ == "__main__":
    sys.exit(main())
