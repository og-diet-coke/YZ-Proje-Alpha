# Hesaplayıcı Rolü — Konuşma Özeti

Rol: **Hesaplayıcı** · Dönem: 2026-11-18 → 2026-12-03 · Durum: **taslak v0.4**

## 1. Görev

Veri tabanı geliştiricisinin hazırladığı Supabase/PostgreSQL yapısını ve ileride kurulacak web tarafını gözeterek
modelleme, istatistik ve tahmin servisi katmanını tasarlamak; ön taslak oluşturmak.

## 2. Kullanıcı kararları

| Konu | Karar |
|---|---|
| Dil / API | **Python + FastAPI** |
| Soğuk başlangıç (veri yok) | **Yedek istatistik tahmini + geliştirme için sentetik veri üreticisi** |
| Barındırma | **Render ücretsiz** (2026-12-08; Cloud Run 1.500 TL ön ödeme istediği için bırakıldı). `Dockerfile` aynen kullanılır; `PORT` Render tarafından verilir. `ALPHA_DEV` Render'da da (`RENDER=true`) otomatik kapanır; yine de Render'da tanımlanmamalı |
| Kiralık ilanlar | ~~Şimdilik yapılmayacak~~ → **yapıldı (2026-12-21, oran yöntemiyle; bkz. 10.15)** — kiralık ilan verisi yok, kira = satış tahmini × TCMB kira/fiyat oranı |
| Eğitim verisi (2026-12-03) | Herkese açık veri seti aranacak; bulunamazsa hattın çalıştığını görmek için **sentetik demo modeli** |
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

---

## 10. 2026-12-03 oturumu (v0.4)

### 10.1 İstenen
Web ilk sürümünün ana akışı (ev sahibi taşınmaz kaydeder → tahmin alır) için `501` dönen iki parçayı tamamlamak:
Supabase JWT doğrulaması ve `property_id` ile tahmin + kayıt.

### 10.2 Yapılanlar
1. **`auth.py`:** Supabase JWT doğrulaması — JWKS (asimetrik, önerilen) ve eski HS256. `aud`, `iss`, `exp`, `role=authenticated` denetlenir; `none` algoritması, `anon` ve `service_role` anahtarları reddedilir. Ayar yoksa 503 (kapalı-başarısız). `ALPHA_DEV` Cloud Run'da kendiliğinden kapalı.
2. **`api.py`:** `property_id` → taşınmaz DB'den okunur, **sahiplik kodda** (`properties_select` politikasıyla aynı koşul) denetlenir, başkasının/olmayan kayıt → 404 (ayırt edilmez), tahmin `write_prediction` ile kaydedilir (`requested_by` = JWT `sub`). Gövde değerleriyle "ya olursa" tahmini kaydedilmez. Hata kodları belgelendi.
3. **`model_store.py` + `storage.py`:** aktif + varsayılan model DB'den bulunur, dosyası Storage `models` kovasından indirilir (yerel önbellek, 300 sn'de bir değişiklik denetimi). Cloud Run'ın geçici diski için gerekli.
4. **`scripts/publish_model.py`:** eğit → Storage'a yükle (üzerine yazmaz) → taslak + metrikler → isteğe bağlı aktifleştir. Sentetik model yalnızca `--synthetic-demo --i-understand-synthetic` ile uzak DB'ye yazılabilir.
5. **`Dockerfile`** (Cloud Run; sırlar imaja girmez), `.env.example` güncellendi, `pyjwt[crypto]` bağımlılığı eklendi.
6. **Testler:** 17 → **44** (JWT senaryoları, ES256/JWKS, sahiplik, kayıt, Storage yolları, yeni SQL'ler).
7. **`scripts/yerel_pg/yerel_uctan_uca.sh`:** projenin 10 migration'ı yerel PostgreSQL 16'ya uygulandı (Supabase `auth`/`storage` taklit), psycopg ile model kaydı/aktifleştirme, gerçek uvicorn + JWT'li HTTP.

### 10.3 Doğrulama (dürüst)

| Denendi | Sonuç |
|---|---|
| pytest | 44/44 geçti |
| Yerel PostgreSQL 16 + gerçek migration'lar | anahtarsız 401 · başkası 404 · sahibi 200 → 1 tahmin + 6 katkı kaydı; Σ katkı TL − (tahmin − baz) = 0,41 TRY; RLS: sahibi 1 kayıt görüyor, başkası 0 |
| psycopg sürücüsü | **İlk kez gerçek sunucuya karşı** çalıştı (yerel): `register_model`, `activate_model`, `read_active_model`, `read_property_for_user`, `write_prediction` |

| Denenmedi | Neden |
|---|---|
| Uzak Supabase'e karşı çalışma | Bu bulut ortamından Supabase'e HTTP/5432 erişimi kapalı; bağlantı dizesi kullanıcıda |
| Gerçek JWKS (asimetrik) anahtarlarla | Aynı neden; ES256 sahte JWKS ile test edildi |
| Storage'a gerçek yükleme/indirme | Aynı neden |
| Docker imajı derlemesi | Bu ortamda Docker yok |

Sentetik demo modeli yalnızca **yerel** veri tabanına kaydedildi; uzak veri tabanına hiçbir şey yazılmadı.

### 10.4 Herkese açık eğitim verisi araştırması
- Resmî kaynaklar (TÜİK, BETAM/sahibinden raporları) yalnızca **toplu** istatistik veriyor; ilan düzeyinde veri yok.
- Kaggle'da ilan düzeyinde birkaç veri seti var; çoğunun lisansı **"Unknown"** (İstanbul/emlakjet, İstanbul/sahibinden vb.) → kullanılmaz.
- **Aday:** Kaggle "Izmir-House-Prices" (furkanbt) — arama özetinde lisans **MIT** görünüyor; **içerik, sütunlar ve lisans doğrulanmadı** (bu ortamdan Kaggle'a erişim yok, indirme hesap ister).
- Kısıt: Veri, DB'deki gerçek ilçe/mahalle kimlikleriyle eşlenmeli → önce **konum verisi** yüklenmeli (Veri tabanı rolü).
- Sonuç: Şimdilik **sentetik demo modeliyle** hat çalışır gösterildi (yerelde).

### 10.5 Kullanıcının yapacakları (elle)
Ayrıntılı adımlar konuşmada verildi; özet:
1. Supabase panelinden: JWT anahtar türü, proje URL'si, gizli (secret) anahtar, Session pooler bağlantı dizesi.
2. Kendi makinesinde `.env` doldurma, `pytest`, `check_env.py` (salt-okunur DB kontrolü).
3. Veri tabanı rolü konuşmasını açıp konum verisi yüklemesini başlatma.
4. Kaggle İzmir veri setini indirip lisansını teyit etme (konum verisinden sonra kullanılacak).
5. Google Cloud hesabı + sanal kart + 1 USD bütçe uyarısı (servis yayına alınmadan önce).
6. Sentetik demo modelinin uzak DB'ye yazılıp yazılmayacağına karar (öneri: konum verisi gelene kadar bekle).

### 10.6 Açık maddeler (güncel)
1. Uzak Supabase'e karşı ilk gerçek çalıştırma (kullanıcı bilgileriyle).
2. Servis DB rolü kararı (v0.4 ayrıca `properties` ve `profiles.role` okur).
3. Gerçek konum verisi (DB rolü) → gerçek eğitim verisi içe aktarma.
4. Cloud Run kurulumu, bütçe koruması, `ALPHA_CORS_ORIGINS`.
5. `train_from_db` / `flag_outliers` zamanlaması; kiralık model (ertelendi).

### 10.7 2026-12-08 — kullanıcı geri bildirimi
- Kullanıcının makinesinde (Windows, Python 3.13.3): `pytest` **44/44**; `check_env.py` uzak Supabase'e **session pooler** ile bağlandı (PG 17.11), `v_training_dataset` satış = 0 satır (beklenen). Uzak DB'ye karşı ilk gerçek **salt-okunur** psycopg bağlantısı başarılı.
- Uyarı: `StarletteDeprecationWarning` (httpx ↔ TestClient) — yalnızca testleri etkiler, zararsız.
- Kaggle "Izmir-House-Prices": lisans **MIT** (kullanıcı teyit etti). Sütunlar: `left, price, room, salon, area, age, province, district`. Mahalle, kat, net/brüt ayrımı ve ilan tarihi **yok** → yalnızca İzmir, ilçe düzeyinde model; `area`'nın brüt mü net mi olduğu belirsiz; `left` sütununun anlamı belirsiz.
- Google Cloud 1.500 TL ön ödeme istedi → Cloud Run askıda (bkz. `docs/web/konusma-ozeti.md`).

### 10.8 2026-12-08 — İzmir veri seti incelemesi (kullanıcının makinesinde `izmir_incele.py`)
- 5.841 satır, tek il (İzmir), 30 ilçenin hepsi DB'deki ilçelerle eşleşti (adlarda baş/son boşluk).
- `left` = **taşınmaz türü** (Daire 4.295, Villa 787, Müstakil 402, Yazlık 172, Bina 90, Residence 38, Köy 20, Yalı 13, diğer küçük gruplar).
- `area`: medyan 130 m², 3+1 ağırlıklı → **brüt alan** varsayıldı (net alan yok).
- Fiyat: medyan 3,95 M TL; m² fiyatı medyan 32.917 TL (İzmir 2024 düzeyiyle tutarlı). Uç değerler var: en düşük 650 TL (kiralık/yanlış giriş olası), en yüksek 10 milyar TL; m² fiyatı 10 TL – 83 M TL.
- Plan: tür eşlemesi (Daire→apartment, Villa/Yalı→villa, Müstakil/Köy→detached_house, Residence→residence, Yazlık/diğer→other; **Bina, Çiftlik, Dağ, Kooperatif, Prefabrik dışarıda**), sert eleme (m² fiyatı < 5.000 veya > 500.000 TL, alan < 20 veya > 1.000 m², yaş > 120), ardından mevcut IQR uç değer işaretlemesi.
- Kısıt: `properties.neighborhood_id` zorunlu ve veri setinde mahalle yok → veri DB'ye ilan olarak **yazılmaz**; model doğrudan CSV'den eğitilir. Fiyatlar 2024 düzeyinde → 2026'ya taşıma yöntemi kullanıcı kararı.
- **Karar (2026-12-08):** İzmir verisi **yalnızca Hesaplayıcı modelinin eğitimi** içindir; uygulamanın asıl verisi web kurulunca doğrudan kullanıcılardan gelecek (C). O zamana kadar 2024 fiyatları **TCMB Konut Fiyat Endeksi (İzmir)** ile güncellenir (A); ekranda bu not gösterilir.

### 10.9 2026-12-08 — İlk gerçek veriyle model (İzmir 2024, KFE ×1,674)
- **Kod:** `alpha_calc/sources/izmir_kaggle.py` (temizlik + eşleme), `scripts/train_izmir.py`, `tests/test_izmir_source.py`. Veri: `veritabani/veri/ilan/izmir_2024_kaggle.csv` (kullanıcı GitHub web arayüzüyle yükledi).
- **Temizlik:** 5.841 → **5.522** (kapsam dışı tür 111, alan dışı 33, yaş>120 10, m² fiyatı dışı 40, birebir tekrar 125); IQR uç değer dışlama 17.
- **Bulunan hata ve düzeltme:** eğitim verisinde net alan HİÇ yokken net/brüt oran medyanı NaN → tüm tahminler NaN. `Imputer` artık `CONFIG.default_net_gross_ratio = 0,85` (keyfi, belgelenmiş) kullanır ve alanı "tahmin edildi" işaretler.
- **Bölme:** tarih yok → sabit tohumlu karıştırma + `time_group_split` kararlı sıralama (70/15/15). Zaman trendi bu veride öğrenilemez (tek tarih).

| Test kümesi (n=826) | Model (Huber-ridge) | Naif: ilçe m² medyanı × alan |
|---|---|---|
| MdAPE | **%22,6** | %24,4 |
| MAPE | %30,3 | %33,4 |
| R² (log) | 0,709 | 0,662 |
| ±%10 isabet | %24,0 | %20,3 |
| ±%20 isabet | %44,4 | %42,3 |
| %80 aralık kapsaması | **%81,4** | — |

- **Yorum (dürüst):** Model naif yöntemden biraz iyi; aralık kalibrasyonu doğru (%81 ≈ hedef %80) ama **geniş** (örnek: Karşıyaka 120 m² daire 7,98 M TL, aralık 4,99–12,76 M). Nedenleri: mahalle, kat, net alan, oda sayısı ve ilan tarihi yok; veri tek il. Kullanıcıların gerçek verisi geldikçe (mahalle dahil) daralması beklenir.
- **Kapsam:** yalnızca İzmir ilçeleri; diğer illerde `unseen_district` uyarısı ve yedek davranış. Fiyatlar 2024 ilan fiyatı × KFE; ekranda not gösterilmeli.
- **Yayın:** Model yerelde (`models/izmir_0.1.0.json`); uzak DB/Storage'a **yayımlanmadı** (Storage anahtarı Render kurulumunda verilecek).
- **İyileştirme adayları:** oda sayısını özellik olarak eklemek (veri setinde var; DB'de `properties.attributes` içinde tutulabilir) — şema/özellik kararı gerektirir.

### 10.10 2026-12-08 — Web bağlantısı için model yayını

- Web iskeleti kayıtlı taşınmazla tahmin istiyor (`property_id`) → bu yol yalnızca **DB'de aktif model sürümü** varken çalışır (`model_version_id` zorunlu; dosya modunda `503 db_not_configured`).
- `publish_model.py` önceden yalnızca DB'deki eğitim verisiyle (`v_training_dataset`, şu an 0 satır) eğitiyordu → **`--from-file` seçeneği eklendi**: `train_izmir.py`'nin ürettiği modeli yeniden eğitmeden Storage'a yükler, taslak kaydeder, `--activate` ile aktifleştirir. Eğitim verisinin kendisi DB'ye yazılmaz; sürüm notuna kaynak dosya ve etiket yazılır.
- **Denendi:** `--from-file models/izmir_0.1.0.json --dry-run` (metrikler 10.9 ile aynı), olmayan dosyada çıkış kodu 2; testler 49/49. **Denenmedi:** gerçek yükleme (gizli anahtar kullanıcıda).
- API (`uvicorn`) ve `publish_model.py` artık **`hesaplayici/.env`'yi kendiliğinden okur** (`alpha_calc/envfile.py`; tanımlı ortam değişkenini ezmez; Render/Cloud Run'da devre dışı). Testler `tests/conftest.py` ile `.env`'yi okumaz — **denendi:** sahte bir `.env` varken 51/51 test geçti, API içe aktarılınca `.env` okundu.

### 10.11 2026-12-13 — Kullanıcının ilk yayın denemesi

- `train_izmir.py` kullanıcının makinesinde (ilçe kimlikleri DB'den) **geliştirme ortamıyla birebir aynı** metrikleri verdi (test MdAPE %22,6, aralık kapsaması %81,4; Karşıyaka örneği 7.980.405 TL) → DB kimlikleri ile anlık görüntü dosyası tutarlı.
- `publish_model.py --version 0.1.1 --from-file …` → `UnicodeEncodeError: 'latin-1' … '…'`: `ALPHA_SUPABASE_SERVICE_KEY` değeri `…` ile başlıyordu (talimattaki yer tutucu karaktere karışmış). İstek gönderilmeden çöktüğü için **Storage'a ve DB'ye hiçbir şey yazılmadı**.
- Düzeltmeler: `storage.config_problems()` (URL/anahtar biçimi; mesajlar anahtarı içermez), `publish_model.py` hatayı Türkçe mesaj + çıkış kodu 4 ile bildirir, `check_env.py` anahtarı **salt-okunur** Storage isteğiyle (`GET /storage/v1/bucket/models`) ve `ALPHA_JWT_SECRET` biçimini denetler; `train_izmir.py`'deki Pandas4Warning giderildi. Testler 53/53.

### 10.12 2026-12-14 — HATA: net alan girilince tahmin 0 TL → `db_unavailable` (kullanıcı testi)

- **Belirti (kullanıcı):** yeni hesap, Bursa / Osmangazi, daire 100 m² brüt **93 m² net**, 30 yaş, 2/6 kat → web "Hesaplayıcıya ulaşılamıyor (db_unavailable)", uvicorn `503`.
- **Kök neden (denendi, yeniden üretildi):** İzmir verisinde net alan hiç yok → eğitimde net/brüt oranı hep 0,85 (varsayılan) → sabit sütunun std'si kayan nokta hatasıyla ~1e-16 (tam 0 değil; `or 1.0` koruması tetiklenmedi) → oran 0,85'ten saptığında log etkisi ≈ −5·10¹³ → fiyat 0 → `predictions_price_chk` ihlali → psycopg `CheckViolation` → API her psycopg hatasını `db_unavailable` sayıyordu. Bursa/yeni hesapla ilgisi yok; önceki denemede net alan boş olduğu için görünmemişti.
- **Düzeltme:**
  1. `models.py`: eğitimde fiilen sabit sayısal özellik (`std ≤ 1e-9·max(1,|ortalama|)`) `degenerate` olarak işaretlenir, std=1, katsayı 0 (kesişim düzeltilerek → eğitim noktasındaki tahminler aynı). **Eski model dosyaları (yayındaki 0.1.1) yüklenirken aynı onarım yapılır** → yeniden yayın gerekmez.
  2. `service.py`: güvenlik ağı — sonlu olmayan, 1.000 TL altı / 10 milyar TL üstü fiyat ya da tek özellikte 1000 kattan büyük etki → `ModelOutputError` → `503 model_output_invalid`, DB'ye yazılmaz.
  3. `api.py`: veri tabanı hataları türü ve taşınmaz kimliğiyle günlüğe yazılır; bağlantı hataları `503 db_unavailable`, kural ihlalleri `500 db_rejected`.
- **Sonuç:** aynı girdi → 4.821.144 TL [3,01–7,71 Mn], `unseen_district`. Karşıyaka örneği 7.980.405 → 7.984.439 (eski dosya onarımla), yeniden eğitimde 7.982.457; test ölçütleri değişmedi (MdAPE %22,6, kapsama %80,9). Testler 56/56 (3 yeni).
- **Not:** İzmir dışı iller için model İzmir ortalamasına dayanır (`unseen_district` + "düşük güven" etiketi). Gerçek kullanıcı verisi gelene kadar böyle.

### 10.13 2026-12-14 — Aynı girdiyle yeniden tahmin yeni kayıt açmaz (web isteği)

- **İstek (kullanıcı geri bildirimi, web üzerinden):** aynı taşınmaz için "yeniden öner"e basıldığında geçmiş aynı sonuçlarla dolmasın.
- **Davranış:** `POST /v1/predict {property_id}` hesapladıktan sonra bu kullanıcının bu taşınmaz için **en son** tahminine bakar (`db.find_reusable_prediction`). Model sürümü **ve** `input_snapshot` (jsonb eşitliği) aynıysa yeni satır yazılmaz; yanıt aynı hesap + `"reused": true` + o kaydın `prediction_id`'si. Biri farklıysa (taşınmaz düzenlendi ya da yeni model) her zamanki gibi yazılır, `"reused": false`. `property_id`'siz uç da `"reused": false` döndürür.
- **Neden Hesaplayıcı'da:** model kimliğini ve modele giren anlık görüntüyü yalnızca bu servis biliyor; web bunu güvenilir biçimde karşılaştıramaz.
- **Denendi:** jsonb sayı eşitliği (`{"a":100.0}` = `{"a":100}` → doğru) ve sorgu sözdizimi uzak DB'de salt-okunur; birim testleri (aynı model → yeniden kullanım, yeni model → yeni satır; sorgunun kullanıcı ve taşınmazla sınırlı olduğu). Testler 58/58. **Denenmedi:** gerçek DB'ye yazma yolu (kullanıcının makinesinde).

### 10.14 2026-12-15 — İzmir dışı iller: TCMB il/bölge birim fiyatıyla fiyat düzeyi kalibrasyonu

- **Sorun:** model yalnızca İzmir ilanlarıyla eğitildi; tanımadığı ilçede konum etkisi ≈ 0 → her ilde "İzmir ortalaması" (İstanbul'da düşük, birçok ilde yüksek).
- **Karar (kullanıcı onayı: "evet, kalibrasyona başla"):** ilan kazıma ya da bot ile sahte ilan YOK; resmî açık veri: **TCMB EVDS konut birim fiyatları (TL/m²)**.
- **Yöntem (`alpha_calc/calibration.py`, `alpha_calc/bolge.py`):**
  - Yalnızca model ilçeyi tanımıyorsa (`unseen_district`): `düzeltme = ln(birim_fiyat(il) / birim_fiyat(İzmir))` → log tahmine ve "Konum" katkısına eklenir; baz fiyat değişmez, katkıların toplamı yine tahmin − baz.
  - İl değeri yoksa İBBS-2 bölgesinin değeri, o da yoksa Türkiye değeri kullanılır (kaynak türü model dosyasında saklanır).
  - Aralık: `q' = √(q² + (z·σ)²)`; σ = modelin İzmir'de öğrendiği ilçe + mahalle etkilerinin yayılımı (log, [0,10–0,50] arası). İl ortalaması ilçe/mahalle farkını bilmediği için dürüst biçimde genişler.
  - Yeni uyarı kodu `regional_price_level` (web metni `UYARI_METNI`); `unseen_district` korunur → "düşük güven" etiketi sürer.
  - Kalibrasyon **model dosyasının parçası** (`Bundle.calibration`, eski dosyalar alan olmadan yüklenir) → TCMB verisi değişince yeni model sürümü; aynı-girdi yeniden kullanım kuralı bozulmaz. İlçe → il eşlemesi kalibrasyon anında DB'den salt-okunur alınıp dosyaya yazılır; API'nin girdisi değişmez.
- **Betikler:** `scripts/tcmb_birim_fiyat.py` (`kesfet` / `seriler` / `indir`; anahtar `TCMB_EVDS_ANAHTARI`, başlıkta gönderilir, ekrana yazılmaz; elle hazırlanmış CSV de olur), `scripts/kalibre_et.py` (il tablosunu yazdırır, yeni model dosyası üretir) → `publish_model.py --from-file … --activate`.
- **Denendi:** 21 yeni test (ad çözümleme, öncelik sırası, yalnızca tanınmayan ilçede uygulama, referans ilde 0, genişletme formülü, model dosyası gidiş-dönüş); toplam 79/79. Gerçek İzmir 0.1.2 dosyası + **uydurma** CSV ile yerel deneme: İstanbul'daki 120 m² daire 6,53 Mn → 8,86 Mn TL (oran 71.000/52.340 = 1,36), aralık [4,1–10,4] → [4,7–16,7] Mn.
- **Kullanıcı doğruladı (2026-12-15):** EVDS evds3.tcmb.gov.tr adresine taşınmış; evds2 isteği JSON döndürmedi (JSONDecodeError). Betik önce evds3, sonra evds2 dener; JSON gelmezse yanıtın özetini (anahtar maskeli) yazdırır.
- **Varsayıldı / denenmedi:** evds3 API yolu (`/igmevdsms-dis/`) topluluk kaynağından; EVDS uç adresleri resmî evds2 kılavuzuna göre yazıldı ama bu ortamdan `tcmb.gov.tr`'ye erişilemiyor; seri kodları ve seri adlarının biçimi kullanıcının makinesinde `kesfet`/`seriler` ile doğrulanacak. TCMB'nin il düzeyinde değil yalnızca bölge düzeyinde yayımladığı iller bölge değerini alır.
- **Kaynak gösterimi:** "Kaynak: TCMB EVDS" (uyarı metninde TCMB adı geçiyor).
- **Kullanıcının makinesinde (2026-12-15):** `kesfet` → evds3 çalıştı; grup `bie_birimfiyat` (üç aylık, 81 il + Türkiye; arşiv `bie_tcbf` kullanılmadı; `bie_bk` birim kiralar ileride kiralık modül için). Seri adları "<İl> Konut Birim Fiyatları" biçiminde → ad çözümleme düzeltildi. `indir` → 2026-Q3: İzmir 57.562, İstanbul 90.740 (oran 1,58), Muğla 85.869 (1,49), Ankara 49.195 (0,85), Türkiye 53.848 TL/m². Gümüşhane, Hakkari, Tunceli, Bayburt, Ardahan için değer yok → **bölgedeki illerin geometrik ortalaması** (`bolge_ort`; Türkiye değeri bu illerde ~2 kat yüksek kalırdı). İl içi yayılım σ = 0,337 → %80 aralığı örneğin ±0,25'ten ±0,50'ye (log) genişliyor.
- `kalibre_et.py` kullanıcıda takılı kaldı (çıktı yok). Kendi denememde dosya eksikse hemen hata veriyor; asıl neden **belirsiz** (DB bağlantısının yanıt vermemesi olası). Adım adım ilerleme çıktısı, 20 sn bağlantı zaman aşımı ve eksik dosyada mevcut dosyaların listesi eklendi.
- **Yayın (2026-12-15):** kod main'e alındı (b36e3b7); kullanıcı `kalibre_et.py` ile `izmir_0.2.0.json` üretti (973 ilçe, 76 il değeri + 5 `bolge_ort`) ve `price_sale 0.2.0`'ı yayımlayıp etkinleştirdi (0.1.0 → retired; DB'den salt-okunur doğrulandı). Yayın anında 0.2.0 ile kayıtlı tahmin yoktu → kalibrasyonsuz eski kodla yazılmış 0.2.0 kaydı oluşmadı. Uyanık tutma görevi: elle çalıştırma `HTTP 200 · 18 sn` (soğuk başlangıç).

### 10.15 2026-12-21 — Kiralık modül: satış tahmini × TCMB il kira/fiyat oranı

- **İstek (kullanıcı):** "Kiralık modülüne başla". Önceki "kiralık ertelendi" kararı bununla değişti.
- **Sorun:** kiralık ilan verisi yok; kira modeli eğitilemez. Kazıma / sahte ilan yok (10.14 ile aynı ilke).
- **Yöntem (`alpha_calc/kira.py`):** aylık kira = satış modelinin tahmini × **il kira/fiyat oranı**. Oran, aynı değerleme raporlarından gelen iki TCMB EVDS serisinden: `bie_bk` (Değerlemesi Yapılan Konutların Birim Kiraları, TL/m²) / `bie_birimfiyat` (TL/m²).
  - Öncelik: il → İBBS-2 bölge → bölge illerinin geometrik ortalaması → Türkiye (kalibrasyonla aynı; iki tablodan zayıf olanın türü saklanır).
  - Oran log uzayında tahmine **ve baz değere** eklenir → katkı yüzdeleri değişmez, TL'ler kiraya ölçeklenir.
  - Aralık `√(q² + (z·σ)²)`, σ = 0,15 (log) ile genişler.
  - Yanıtta uyarı `rent_from_sale_ratio`, `listing_type: "rent"`, `period: "month"`.
  - Oran **model dosyasının parçası** (`Bundle.rent`); kira modeli ayrı sürüm (`price_rent`, `model_versions.listing_type = 'rent'`) → şema değişikliği yok. Etkinleştirme için zorunlu metrik satırı satış modelinin doğrulama metriğinden, segment `sale_basis`.
- **API:** `POST /v1/predict` gövdesinde `listing_type: "sale" | "rent"`; `property_id` ile istekte `properties.attributes.listing_intent` okunur. Etkin kira modeli yoksa `503 no_model` ("Kira modeli henüz yayımlanmadı.").
- **Betikler:** `tcmb_birim_fiyat.py indir --grup bie_bk --cikti data/tcmb_birim_kira.csv`; yeni `kira_modeli.py` (satış model dosyası + iki CSV → kira model dosyası, il getiri tablosu yazdırır); `publish_model.py --name price_rent …`.
- **Denendi:** 11 yeni test (oran, öncelik, yıllık seri algılama, şüpheli il → Türkiye, gidiş-dönüş, API kira/satış seçimi, 503); toplam 94/94. Gerçek İzmir 0.2.0 dosyası + **uydurma** kira/fiyat tabloları ile `kira_modeli.py` kuru çalıştırma: İzmir 110 m² → 19.941 TL/ay (12.036–33.039).
- **Varsayıldı:** `bie_bk` değerleri **aylık** TL/m² (seri adı "birim kira"; medyan oran 0,01–0,20 arasındaysa betik yıllık sayıp 12'ye böler); σ = 0,15; makul yıllık brüt getiri %1–20 (dışındaki il Türkiye oranını alır). Kira/fiyat oranının ilçe ve ev türüne göre değişmediği (gerçekte lüks/merkezî evlerde getiri daha düşüktür) — bu yüzden aralık geniş ve uyarı açık.
- **Gerçek veri (kullanıcının makinesinde, 2026-12-24):** `bie_bk` 2026-Q3 indirildi, `kira_modeli.py` çalıştı: 74 il değeri + 7 `bolge_ort` (Bayburt, Ardahan, Şırnak, Gümüşhane, Tunceli, Hakkari, Bingöl), Türkiye'ye düşen il yok. Aylık oran 0,0042–0,0058 → yıllık brüt getiri **%5,0–7,0** (en yüksek Şanlıurfa, en düşük Bingöl; İstanbul %6,3, İzmir %6,2, Ankara %6,2). Oran medyanı 0,01'in altında kaldığından betik seriyi aylık saydı; getirilerin bilinen Türkiye düzeyiyle uyumlu olması **aylık birim varsayımını destekliyor** (kesin teyit değil).
- **Yayın (2026-12-24):** `price_rent 0.1.0` yayımlandı ve etkinleştirildi (`listing_type = 'rent'`, varsayılan; 15 metrik satırı; `price_sale 0.2.0` etkin kaldı) — DB'den salt-okunur sorguyla doğrulandı. Kod main'de (02a1a2e); Render ve Vercel yayını tamamlandı.
- **Denenmedi:** canlı uçtan uca kira önerisi (kullanıcı deneyecek).
