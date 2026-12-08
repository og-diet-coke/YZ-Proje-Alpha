# YZ Proje Alpha — Hesaplayıcı (modelleme + tahmin servisi)

Rol: **Hesaplayıcı** · Durum: **taslak v0.4 — JWT doğrulaması, kayıtlı taşınmazla tahmin + kayıt, Cloud Run hazırlığı** · Kaynaklar: `YZ Proje Alpha Bağlam ve Roller.md`, `README_1.md` + canlı şema (Supabase projesi, 2026-11-18, **salt-okunur** okundu)

## Çalıştırma

```bash
pip install -e ".[dev,db]"                  # hepsi ücretsiz/açık kaynak
python scripts/check_env.py                 # ortam + çekirdek + FastAPI uçtan uca (+ isteğe bağlı salt-okunur DB kontrolü)
PYTHONPATH=src python scripts/demo.py       # SENTETİK veriyle eğit + örnek tahminler
PYTHONPATH=src python tests/test_core.py    # çekirdek (13 test)   ·   pytest: tümü (+ DB sözleşmesi 4, API 4 test)
ALPHA_DEV=1 uvicorn alpha_calc.api:app --reload
PGBIN=/usr/lib/postgresql/16/bin bash scripts/yerel_pg/yerel_uctan_uca.sh   # GERÇEK şemaya karşı yerel uçtan uca deneme
python scripts/publish_model.py --version 0.0.1 --synthetic-demo --dry-run   # model yayımlama hattını kuru dene
python scripts/train_izmir.py --use-as-active       # GERÇEK veri: İzmir 2024 (Kaggle, MIT) × KFE → models/
```

Ortam değişkenleri: [`.env.example`](.env.example). Sırlar (`ALPHA_DATABASE_URL`, `ALPHA_SUPABASE_SERVICE_KEY`, `ALPHA_JWT_SECRET`) depoya, sohbete, imaja konmaz.

## API (v0.4)

| Uç | Kimlik | Açıklama |
|---|---|---|
| `GET /health` | — | Durum + yapılandırma bayrakları (sır içermez) |
| `POST /v1/predict` `{"property_id": "<uuid>"}` | Supabase JWT | **Web'in ana akışı.** Taşınmaz DB'den okunur (yalnızca sahibi/oluşturanı/personel; değilse **404**), tahmin `predictions` + `prediction_contributions`'a **kaydedilir**; yanıtta `saved: true`, `prediction_id` |
| `POST /v1/predict` (değerler gövdede) | Supabase JWT | "Ya olursa" tahmini; **kaydedilmez** (`saved: false`) |
| `GET /v1/models/active` | Supabase JWT | Aktif model özeti ve metrikleri |

- **JWT:** `Authorization: Bearer <access_token>` (Supabase Auth oturumu). Asimetrik anahtarlar (JWKS, `ALPHA_SUPABASE_URL`) veya eski HS256 gizli anahtarı (`ALPHA_JWT_SECRET`) desteklenir; `aud=authenticated`, `iss`, `exp`, `role=authenticated` denetlenir. `anon`/`service_role` anahtarları kullanıcı yerine geçmez. Ayar yoksa **503 `auth_not_configured`** (kapalı-başarısız).
- **`ALPHA_DEV=1`** yalnızca `Authorization` başlığı yoksa denetimi atlar; Render'da (`RENDER`) ve Cloud Run'da (`K_SERVICE`) **her zaman kapalıdır**.
- **Model kaynağı:** DB modu (`ALPHA_DATABASE_URL`) → aktif + varsayılan satış modeli, dosyası Storage `models` kovasından (yerel önbellek); en geç `ALPHA_MODEL_RECHECK_S` (300 sn) içinde yeni aktif model devreye girer. DB yoksa `ALPHA_MODEL_PATH` dosyası (kayıt yapılamaz).
- **Hata kodları:** 401 `unauthorized` · 404 `property_not_found` · 422 `invalid_input` · 503 `no_model` / `db_not_configured` / `db_unavailable` / `model_unavailable` / `auth_not_configured`.
- **Sahiplik kodda denetlenir:** servis RLS'i atlayan bir rolle bağlandığı için `db.read_property_for_user`, DB'deki `properties_select` politikasının aynı koşulunu uygular.

DB kontrolü (salt-okunur, hiçbir şey yazmaz): `ALPHA_DATABASE_URL` ayarla. IPv4 ağında doğrudan bağlantı çalışmazsa Supabase panelindeki **Session pooler** bağlantı dizesini kullan. Bağlantı dizesi ve anahtarlar depoya/sohbete konmaz.

## Yapı

```
src/alpha_calc/
  schema.py       DB sütun adları + eşikler TEK yerde (canlı şemayla doğrulandı)
  features.py · quality.py · models.py · uncertainty.py · evaluate.py   (çekirdek, yalnızca numpy/pandas)
  training.py     eğitim hattı → Bundle (JSON)     service.py  Predictor (web/DB'den bağımsız)
  db.py           psycopg bağdaştırıcısı: okuma · model kaydı · tahmin yazımı · bayrak yazımı
  jobs.py         flag_outliers · train_and_register           api.py  FastAPI kabuğu
  auth.py         Supabase JWT doğrulaması (JWKS / HS256)      model_store.py  aktif model (DB+Storage / dosya)
  storage.py      Storage REST (models kovası; yalnızca standart kütüphane)
  synthetic.py    SENTETİK veri (yalnızca yerel test; DB'ye ASLA yazılmaz)
scripts/          check_env.py · demo.py · publish_model.py · yerel_pg/ (gerçek şemayla yerel uçtan uca)
tests/            test_core.py · test_db_contract.py · test_api.py · test_storage.py
Dockerfile        Cloud Run imajı (sırlar imaja konmaz)
```

## Canlı şemadan çıkan bulgular (ve kararlar)

1. **`v_training_dataset` satış + kiralığı birlikte içerir** (`listing_type`). Fiyat ölçekleri tamamen farklı → **ayrı modeller**; `train(listing_type="sale")` yalnızca satışı kullanır. Şimdilik yalnızca **satış**.
2. **Tür kodları İngilizce:** `apartment, detached_house, duplex, other, residence, studio, villa`. Katı olmayanlar (`floor_applicable=false`): `villa`, `detached_house`. Görünümde `floor_applicable` yok → `db.read_training_dataset` `property_types`'tan birleştirir.
3. **Görünüm zaten süzülmüş:** `NOT excluded_from_training`, `status ∈ (active, completed)`, `TRY`. Bu yüzden uç değer işi **`v_listing_features`**'ı okur (dışlanmışları da görsün, otomatik dışlamayı geri alabilsin).
4. **El ile dışlamaya dokunulmaz:** otomatik dışlama `exclusion_reason = 'auto:…'` ile yazılır; yalnızca `not excluded` veya `auto:` ile başlayan kayıtlar güncellenir; yalnızca `ppm2_*` bayrakları yenilenir, diğerleri korunur.
5. **`model_versions`:** taslak dışında tanım alanları **ve `artifact_path` değişmez** → model dosyası önce yüklenir, yol taslağa yazılır. `activate_model_version` en az bir `validation/test/cv/backtest` metriği ister → yedek (baseline) model **5-kat CV** metriğiyle `cv` olarak kaydedilir; böylece soğuk başlangıç tahminleri de kaydedilebilir (`predictions.model_version_id` ZORUNLU).
6. **`prediction_contributions.contribution`** = log uzayı etkisi, `contribution_try` = TL etkisi (orantılı dağıtım; Σ = tahmin − `baseline_price`). `warnings`, `latency_ms`, `channel` doldurulur.
7. `analytics.neighborhood_price_stats` (mahalle m² p25/medyan/p75, zaman-ayarsız) web'de "bölge özeti" için uygun; yedek model kendi zaman-ayarlı istatistiğini kullanır.
8. `v_prediction_accuracy` (tahmin vs gerçekleşen, `within_interval`) → ileride model izleme/geri-test için hazır bir geri bildirim döngüsü.

## Önceki kararlar (geçerli)

Python + FastAPI · log(fiyat) Huber-ridge, hiyerarşik konum büzülmesi · soğuk başlangıç: <30 yetersiz, 30–199 yedek, ≥200 regresyon (keyfi eşikler) · enflasyon: doğrusal ay trendi, tahmin en güncel eğitim ayına göre · katkılar log uzayında tam toplamsal · eksik: brüt/net/yaş doldurulur, kat/mahalle doldurulmaz · split-conformal %80, doldurulan alan sayısına göre kovalı · uç değer: zamandan arındırılmış log(fiyat/m²) grup IQR (1.5× şüpheli, 3× dışlama) · varsayılan tahmin türü `asking`.

## Doğrulama durumu (dürüst)

| Parça | Durum |
|---|---|
| Çekirdek (kalite, model, aralık, katkı, JSON turu, boş veri) | **Çalıştırıldı**, 13 test geçti — yalnızca **sentetik** veride. Boş görünümde `InsufficientData` verir (çökmez) |
| `db.py` SQL'leri | **Sahte bağlantıyla** test edildi: yer tutucu sayısı, sütun adları ve zorunlu sütunlar canlı şemayla uyumlu. **Gerçek DB'ye karşı çalıştırılmadı** (psycopg ve ağ yoktu) |
| `api.py` + `auth.py` | **44 test geçti** (2026-12-03): geçerli/geçersiz/süresi dolmuş/yanlış imza/yanlış `aud`/`iss`/`anon`/`service_role`/imzasız anahtar, ES256 (JWKS), sahiplik (başkasının/olmayan taşınmaz → 404, kayıt yok), kayıt çağrısı |
| Gerçek şemaya karşı (yerel) | `scripts/yerel_pg/yerel_uctan_uca.sh`: projenin **10 migration'ı yerel PostgreSQL 16'ya** uygulandı; psycopg ile model kaydı + aktifleştirme, gerçek uvicorn + JWT'li HTTP: anahtarsız 401, başkası 404, sahibi 200 + **1 tahmin + 6 katkı kaydı**, Σ katkı TL farkı 0,41 TRY; RLS: sahibi kendi tahminini görüyor, başkası görmüyor. Supabase'e özgü `auth`/`storage` nesneleri **taklit** edildi |
| Uzak Supabase'e karşı | **Çalıştırılmadı** (bu ortamdan Supabase'e HTTP/PostgreSQL erişimi yok; bağlantı dizesi kullanıcıda) |
| `storage.py` | Yol/başlık birim testleri; **gerçek Storage'a yükleme/indirme denenmedi** |
| `jobs.py` | Çalıştırılmadı |

Sentetik sonuçlar (MdAPE ≈ %9, ±%10 isabet ≈ %52, aralık kapsaması %77,7) hattın çalıştığını gösterir; **gerçek piyasa doğruluğunu göstermez**. Uç değer yakalama (39/39) kolay senaryoda ölçüldü.

## Maliyet (2026-11-18 itibarıyla; üçüncü taraf özetler, kayıt öncesi resmi sayfadan teyit edin)

Kullanılan kütüphanelerin hepsi ücretsiz/açık kaynak (FastAPI, Uvicorn, Pydantic, NumPy, pandas, psycopg). Para gerektirebilecek tek kalem barındırma ve Supabase planı:

- **Supabase Free** (organizasyon planı: free): 500 MB veri tabanı, 1 GB dosya depolama, 5 GB çıkış, 2 aktif proje; **7 gün hareketsizlikte proje duraklatılır** (diğer proje `INACTIVE` — bu yüzden). Model JSON'ları için Storage yeterli.
- **Servis barındırma (şimdilik gerekmez, yerelde geliştiriliyor):** Render ücretsiz (kartsız; 15 dk hareketsizlikte uyur, ilk istek ~30 sn) · Google Cloud Run (kart ister; aylık 2 milyon istek ücretsiz, sıfıra ölçeklenir). Fly.io ücretsiz katmanı yok; Hugging Face Docker Spaces temmuz 2026'dan beri ücretli.

## Sonraki adımlar

1. Kullanıcı: Supabase bağlantı bilgileri ve JWT anahtar türü → uzak DB'ye karşı ilk gerçek çalıştırma (bkz. `docs/hesaplayici/konusma-ozeti.md` "Kullanıcının yapacakları")
2. Veri tabanı rolü: gerçek ilçe/mahalle verisi (taşınmaz kaydı buna bağlı) ve servis DB rolü kararı
3. Gerçek eğitim verisi (aday: Kaggle İzmir veri seti, MIT — lisans ve içerik doğrulanacak) → içe aktarma
4. Cloud Run kurulumu (bütçe koruması önce) · `train_from_db` zamanlaması · `flag_outliers`
5. Kiralık model (ertelendi)
