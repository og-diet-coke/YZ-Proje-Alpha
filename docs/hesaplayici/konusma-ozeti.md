# Hesaplayıcı Rolü — Konuşma Özeti

Rol: **Hesaplayıcı** · Dönem: 2026-11-18 → 2026-12-02 · Durum: **taslak v0.3**

## 1. Görev

Veri tabanı geliştiricisinin hazırladığı Supabase/PostgreSQL yapısını ve ileride kurulacak web tarafını gözeterek
modelleme, istatistik ve tahmin servisi katmanını tasarlamak; ön taslak oluşturmak.

## 2. Kullanıcı kararları

| Konu | Karar |
|---|---|
| Dil / API | **Python + FastAPI** |
| Soğuk başlangıç (veri yok) | **Yedek istatistik tahmini + geliştirme için sentetik veri üreticisi** |
| Barındırma | **Karar verilmedi**; önce yerelde geliştirme |
| Kiralık ilanlar | **Şimdilik yapılmayacak**; uygulamanın ilerleyen safhalarında eklenebilir |
| Model dosyaları (depolama) | Kullanıcı ilgili role (Veri tabanı) iletecek |
| Test verisi | Yalnızca yerelde uydurulur, uzak veri tabanına yazılmaz |
| Ücret | Ücretsiz/açık kaynak araçlar tercih edilir |

## 3. Yapılanlar

1. **Analiz:** `YZ Proje Alpha Bağlam ve Roller.md` ve DB `README.md` / `README_1.md` okundu; `README_1.md` güncel kabul edildi (uzak projeye uygulanmış hâl).
2. **Canlı şema doğrulaması (salt-okunur):** Supabase projesi yalnızca `SELECT` ve şema listeleme ile okundu; **hiçbir yazma yapılmadı**.
3. **Çekirdek kütüphane** (`hesaplayici/src/alpha_calc/`): kalite (uç değer + eksik değer), özellikler, Huber-ridge modeli, yedek model, conformal aralık, değerlendirme, eğitim hattı, tahmin servisi.
4. **Adaptörler:** FastAPI kabuğu (`api.py`), psycopg bağdaştırıcısı (`db.py`), zamanlanabilir işler (`jobs.py`).
5. **Testler:** çekirdek (13), DB sözleşmesi (4, sahte bağlantı), API (4).
6. **Yerel kontrol betiği** (`scripts/check_env.py`) — kullanıcı kendi makinesinde çalıştırdı.
7. **Bu belgeler:** diğer rollere talimatlar ve özet GitHub'a yüklendi.

## 4. Teknik kararlar (kısa kayıt)

1. **Model:** `log(fiyat)` üzerinde Huber-ridge; konum = ilçe + mahalle one-hot, mahalleye daha güçlü ceza (seyrek mahalle ilçeye çekilir). Sokak v1'de kullanılmıyor.
2. **Girdiler:** log brüt alan, net/brüt oranı, bina yaşı, kat grubu, taşınmaz türü, zaman, fiyat türü (`final`/`asking`).
3. **Soğuk başlangıç:** <30 kayıt → `InsufficientData`; 30–199 → yedek tahmin (mahalle/ilçe m² medyanı, büzülmeli, geniş aralık, uyarı); ≥200 → regresyon. **Eşikler keyfi başlangıç değerleridir.**
4. **Enflasyon:** doğrusal ay trendi; tahmin her zaman eğitimdeki en güncel aya göre. Düzenli yeniden eğitim gerekir.
5. **Açıklanabilirlik:** log uzayında tam toplamsal ayrışım; TL gösterimi orantılı dağıtımla (Σ katkı = tahmin − baz fiyat).
6. **Eksik değer:** brüt/net oran medyanıyla, yaş grup medyanıyla doldurulur; kat ve mahalle **doldurulmaz**. Villa/müstakil katı "uygulanamaz" ≠ eksik.
7. **Aralık:** split-conformal, varsayılan %80; 0/1/2+ doldurulmuş alan için ayrı kalibrasyon.
8. **Uç değer:** zamandan arındırılmış log(fiyat/m²), mahalle→ilçe→genel grup IQR. 1.5×IQR şüpheli (yalnızca işaret), 3×IQR dışlama. Silme yok; el ile dışlamaya dokunulmaz.
9. **Fiyat türü:** varsayılan tahmin `asking`.
10. **Model saklama:** düz JSON (pickle yok).

## 5. Canlı şemadan çıkan bulgular

- `v_training_dataset` **satış ve kiralığı birlikte** içerir → ayrı modeller; şimdilik yalnızca satış.
- Tür kodları İngilizce (`apartment`, `villa`, `detached_house`, `duplex`, `residence`, `studio`, `other`); kat uygulanamaz olanlar `villa`, `detached_house`.
- Görünüm zaten süzülmüş (dışlanmamış, `active/completed`, TRY); uç değer işi bu yüzden `v_listing_features`'ı okur.
- `activate_model_version` en az bir `validation/test/cv/backtest` metriği ister → yedek model 5-kat CV (`cv`) ile kaydedilir.
- `artifact_path` taslak dışında değişmez; `predictions.model_version_id` zorunlu.

## 6. Bu süreçte bulunan ve düzeltilen hata

Boş veri tabanında eğitim, görünümün kendi `excluded_from_training` sütunuyla çakışıp `ValueError` veriyordu (sentetik veride bu sütun olmadığı için testlerde görünmemişti). Düzeltildi; boş veride artık `InsufficientData` verir. Testler gerçek görünümün sütunlarıyla sertleştirildi.

## 7. Doğrulama durumu (dürüst)

| Parça | Durum |
|---|---|
| Çekirdek | Çalıştırıldı, 13 test geçti — **yalnızca sentetik veride** |
| `db.py` | **Sahte bağlantıyla** test edildi; gerçek veri tabanına karşı **çalıştırılmadı** |
| `api.py` | Kullanıcının makinesinde `check_env.py` ile uçtan uca geçti (200 / 422); JWT doğrulaması yok (kapalı-başarısız) |
| `jobs.py` | Çalıştırılmadı |
| Kullanıcı ortamı | Python 3.13.3, numpy 2.5.5, pandas 3.1.1, fastapi 0.165.0, pydantic 2.14.4, uvicorn 0.54.0, httpx 0.28.1, psycopg 3.3.9 — hepsi sorunsuz; sentetik tahmin birebir aynı (7.944.040 TRY) |

Sentetik ölçümler (MdAPE ≈ %9, ±%10 isabet ≈ %52, aralık kapsaması %77,7 / hedef %80; uç değer yakalama 39/39 kolay senaryoda) hattın çalıştığını gösterir; **gerçek piyasa doğruluğu hakkında bilgi vermez**.

## 8. Açık maddeler

1. Salt-okunur DB kontrolü (`ALPHA_DATABASE_URL` ile `check_env.py`) kullanıcı tarafından henüz çalıştırılmadı.
2. **Geri alınan yazma testi** için kullanıcıdan izin istendi (tek işlemde model sürümü + metrikler + tahmin + katkılar yazıp bilerek geri alma); **yanıt gelmedi, yapılmadı.**
3. Model dosyası depolama kovası (Veri tabanı rolü).
4. Supabase JWT doğrulaması; `api.py` içinde `write_prediction` bağlantısı; `property_id` ile okuma.
5. `scripts/train_from_db.py` ve zamanlanmış `flag_outliers` işi.
6. Gerçek veri gelince eşik/ceza ayarı; yeterliyse gradient boosting rakip modeli.
7. Kiralık ilanlar için ayrı model (ertelendi).
8. Barındırma kararı (aday: Render ücretsiz katman veya Google Cloud Run; fiyat/limit bilgileri üçüncü taraf özetlerine dayanıyor, kayıt öncesi resmi sayfadan teyit edilmeli).

## 9. Maliyet notu (2026-11-18 itibarıyla)

Kullanılan tüm kütüphaneler ücretsiz/açık kaynak. Supabase organizasyon planı **free** (500 MB veri tabanı, 1 GB depolama; 7 gün hareketsizlikte proje duraklatılır).
