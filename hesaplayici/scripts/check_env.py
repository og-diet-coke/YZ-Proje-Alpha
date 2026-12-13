"""Yerel ortam kontrolü.  Çalıştır:  python scripts/check_env.py
İsteğe bağlı SALT-OKUNUR veri tabanı kontrolü için hesaplayici/.env dosyasına ALPHA_DATABASE_URL yaz
(betik .env'yi kendisi okur; hiçbir şey yazmaz).
Çıktının tamamını Hesaplayıcı'ya yapıştırabilirsin."""
import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "src"))
failed = []


def load_dotenv(path):
    """hesaplayici/.env → ortam değişkenleri (zaten tanımlı olanlar ezilmez). Değerler ekrana yazılmaz."""
    if not os.path.exists(path):
        return []
    keys = []
    with open(path, encoding="utf-8-sig") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k, v = k.strip(), v.split(" #")[0].strip().strip('"').strip("'")
            if k and v and k not in os.environ:
                os.environ[k] = v; keys.append(k)
    return keys


_loaded = load_dotenv(os.path.join(HERE, "..", ".env"))
print(f"[BİLGİ] .env: {', '.join(_loaded) if _loaded else 'bulunamadı veya boş'}")


def step(name, fn):
    try:
        print(f"[OK   ] {name}: {fn()}")
    except Exception as e:  # noqa: BLE001
        failed.append(name); print(f"[HATA ] {name}: {type(e).__name__}: {e}")


def version(mod):
    return lambda: getattr(importlib.import_module(mod), "__version__", "kurulu")


step("python", lambda: sys.version.split()[0])
for m in ("numpy", "pandas", "fastapi", "pydantic", "uvicorn", "httpx", "psycopg"):
    step(f"paket {m}", version(m))


def core():
    from alpha_calc.service import Predictor
    from alpha_calc.synthetic import make_synthetic
    from alpha_calc.training import train
    r = Predictor(train(make_synthetic(n=1500))).predict(dict(
        district_id=3, neighborhood_id=14, property_type_code="apartment", gross_area_m2=120, net_area_m2=104,
        building_age=8, floor=4))
    return f"sentetik eğitim + tahmin: {r['price']:,} TRY [{r['price_lower']:,}–{r['price_upper']:,}] ({r['tier']})"


step("çekirdek hat", core)


def api():
    import tempfile
    from pathlib import Path
    from fastapi.testclient import TestClient
    from alpha_calc import api as a
    from alpha_calc.synthetic import make_synthetic
    from alpha_calc.training import train
    f = Path(tempfile.mkdtemp()) / "m.json"; f.write_text(train(make_synthetic(n=1500)).to_json(), encoding="utf-8")
    from alpha_calc.model_store import ModelCache
    os.environ["ALPHA_MODEL_PATH"] = str(f); a.DEV = True
    a._state["models"], a._state["connect"] = ModelCache(), None
    c = TestClient(a.app)
    r = c.post("/v1/predict", json={"district_id": 3, "neighborhood_id": 14, "gross_area_m2": 120, "net_area_m2": 104,
                                    "building_age": 8, "floor": 4, "property_type_code": "apartment"})
    assert r.status_code == 200, r.text
    bad = c.post("/v1/predict", json={"district_id": 3, "gross_area_m2": 100, "net_area_m2": 200})
    assert bad.status_code == 422, bad.text
    return f"/health={c.get('/health').status_code}  /v1/predict=200  geçersiz girdi=422"


step("FastAPI uçtan uca", api)

url = os.getenv("ALPHA_DATABASE_URL")
if not url:
    print("[ATLA ] veri tabanı: ALPHA_DATABASE_URL tanımlı değil (isteğe bağlı)")
else:
    def dbcheck():
        from alpha_calc import db
        from alpha_calc.schema import COLS
        from alpha_calc.training import InsufficientData, train
        conn = db.connect(url); conn.read_only = True   # SALT-OKUNUR
        with conn.cursor() as cur:
            cur.execute("select current_database(), split_part(version(), ' ', 2)"); name, pg = cur.fetchone()
        df = db.read_training_dataset(conn, "sale")
        need = {COLS.gross, COLS.net, COLS.age, COLS.floor, COLS.district, COLS.neighborhood, COLS.prop_type,
                COLS.listed_at, COLS.listing_type, COLS.target, COLS.target_kind, "floor_applicable"}
        missing = need - set(df.columns)
        assert not missing, f"görünümde beklenen sütun yok: {missing}"
        try:
            b = train(df); res = f"eğitim başarılı: tier={b.meta['tier']}, n={b.meta['n_train_total']}"
        except InsufficientData as e:
            res = f"BEKLENEN: {e}"
        return f"{name} (PG {pg}); v_training_dataset (sale) = {len(df)} satır; {res}"
    step("veri tabanı (salt-okunur)", dbcheck)

if os.getenv("ALPHA_SUPABASE_URL") or os.getenv("ALPHA_SUPABASE_SERVICE_KEY"):
    def supa():
        from alpha_calc import storage
        return storage.check_access()  # biçim denetimi + salt-okunur erişim; anahtar yazdırılmaz
    step("Supabase Storage anahtarı (salt-okunur)", supa)
else:
    print("[ATLA ] Supabase Storage: ALPHA_SUPABASE_URL / ALPHA_SUPABASE_SERVICE_KEY tanımlı değil (model yayını için gerekli)")

if os.getenv("ALPHA_JWT_SECRET"):
    def jwt_secret():
        v = os.environ["ALPHA_JWT_SECRET"].strip()
        assert all(ord(ch) <= 127 for ch in v) and " " not in v, \
            "özel karakter/boşluk içeriyor (belgedeki '…' yer tutucusu mu?) — Supabase'den yeniden kopyalayın"
        assert len(v) >= 32, f"çok kısa ({len(v)} karakter) — eksik kopyalanmış olabilir"
        return f"biçim uygun ({len(v)} karakter; değer yazdırılmadı)"
    step("ALPHA_JWT_SECRET biçimi", jwt_secret)

print("\nSONUÇ:", "her şey yolunda" if not failed else f"{len(failed)} adım başarısız: {', '.join(failed)}")
sys.exit(1 if failed else 0)
