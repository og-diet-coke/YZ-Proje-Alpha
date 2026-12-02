# YZ Proje Alpha — Hesaplayıcı (modelleme + tahmin servisi)

Rol: **Hesaplayıcı** · Durum: **taslak v0.3 — gerçek şemaya uyarlandı, yerel kontrol betiği eklendi** · Kaynaklar: `YZ Proje Alpha Bağlam ve Roller.md`, `README_1.md` + canlı şema (Supabase projesi, 2026-11-18, **salt-okunur** okundu)

## Çalıştırma

```bash
pip install -e ".[dev,db]"                  # hepsi ücretsiz/açık kaynak
python scripts/check_env.py                 # ortam + çekirdek + FastAPI uçtan uca (+ isteğe bağlı salt-okunur DB kontrolü)
PYTHONPATH=src python scripts/demo.py       # SENTETİK veriyle eğit + örnek tahminler
PYTHONPATH=src python tests/test_core.py    # çekirdek (13 test)   ·   pytest: tümü (+ DB sözleşmesi 4, API 4 test)
ALPHA_DEV=1 uvicorn alpha_calc.api:app --reload
```

DB kontrolü (salt-okunur, hiçbir şey yazmaz): `ALPHA_DATABASE_URL` ayarla. IPv4 ağında doğrudan bağlantı çalışmazsa Supabase panelindeki **Session pooler** bağlantı dizesini kullan. Bağlantı dizesi ve anahtarlar depoya/sohbete konmaz.

## Yapı

```
src/alpha_calc/
  schema.py       DB sütun adları + eşikler TEK yerde (canlı şemayla doğrulandı)
  features.py · quality.py · models.py · uncertainty.py · evaluate.py   (çekirdek, yalnızca numpy/pandas)
  training.py     eğitim hattı → Bundle (JSON)     service.py  Predictor (web/DB'den bağımsız)
  db.py           psycopg bağdaştırıcısı: okuma · model kaydı · tahmin yazımı · bayrak yazımı
  jobs.py         flag_outliers · train_and_register           api.py  FastAPI kabuğu
  synthetic.py    SENTETİK veri (yalnızca yerel test; DB'ye ASLA yazılmaz)
tests/            test_core.py · test_db_contract.py (sahte bağlantı + canlı şema anlık görüntüsü)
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
| `api.py` | `tests/test_api.py` ve `check_env.py` yazıldı ama **burada çalıştırılamadı** (fastapi yok). Yerelde çalıştırılmalı. JWT doğrulaması yok (kapalı-başarısız) |
| `jobs.py` | Çalıştırılmadı |

Sentetik sonuçlar (MdAPE ≈ %9, ±%10 isabet ≈ %52, aralık kapsaması %77,7) hattın çalıştığını gösterir; **gerçek piyasa doğruluğunu göstermez**. Uç değer yakalama (39/39) kolay senaryoda ölçüldü.

## Maliyet (2026-11-18 itibarıyla; üçüncü taraf özetler, kayıt öncesi resmi sayfadan teyit edin)

Kullanılan kütüphanelerin hepsi ücretsiz/açık kaynak (FastAPI, Uvicorn, Pydantic, NumPy, pandas, psycopg). Para gerektirebilecek tek kalem barındırma ve Supabase planı:

- **Supabase Free** (organizasyon planı: free): 500 MB veri tabanı, 1 GB dosya depolama, 5 GB çıkış, 2 aktif proje; **7 gün hareketsizlikte proje duraklatılır** (diğer proje `INACTIVE` — bu yüzden). Model JSON'ları için Storage yeterli.
- **Servis barındırma (şimdilik gerekmez, yerelde geliştiriliyor):** Render ücretsiz (kartsız; 15 dk hareketsizlikte uyur, ilk istek ~30 sn) · Google Cloud Run (kart ister; aylık 2 milyon istek ücretsiz, sıfıra ölçeklenir). Fly.io ücretsiz katmanı yok; Hugging Face Docker Spaces temmuz 2026'dan beri ücretli.

## Sonraki adımlar

1. Model dosyası depolama kararı (Supabase Storage özel kova `models/`) → `artifact_path`
2. JWT doğrulama (Supabase) + `api.py` içinde `write_prediction` bağlantısı
3. `scripts/train_from_db.py` + zamanlanmış `flag_outliers`
4. Gerçek veri gelince eşik/ceza ayarı; yeterliyse gradient boosting rakip modeli
