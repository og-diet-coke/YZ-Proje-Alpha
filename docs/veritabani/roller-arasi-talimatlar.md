# Veri Tabanı Geliştiricisi → Diğer Roller: Talimatlar ve Bağımlılıklar

Kaynak rol: **Veri tabanı geliştiricisi** · Tarih: 2026-12-02 · Kod: [`veritabani/`](../../veritabani/)

Hesaplayıcı'nın aynı konudaki belgesi: [`docs/hesaplayici/roller-arasi-talimatlar.md`](../hesaplayici/roller-arasi-talimatlar.md).
Sütun adı/anlamı değişirse **yeni model sürümü gerekir**; bu yüzden şema değişiklikleri önce bu belgeye not edilir.

---

## 0. Canlı durum (2026-12-02, yalnızca okuma sorgularıyla doğrulandı)

- 9 migration uygulanmış; uzak projedeki sürüm numaraları `veritabani/supabase/migrations/` dosya adlarıyla aynı.
- Veri: **81 il** ve **7 taşınmaz türü** var. İlçe, mahalle, sokak, taşınmaz ve ilan sayısı **0**.
- `v_training_dataset` sütunları ile Hesaplayıcı'nın yazdığı dört tablonun (`model_versions`, `model_metrics`, `predictions`, `prediction_contributions`) sütunları Hesaplayıcı'nın `schema.py` / `db.py` beklentisiyle birebir uyumlu.
- `floor_applicable = false` olan türler: `detached_house`, `villa`.

---

## 1. Hesaplayıcı için

### 1.1 Açık maddelerine yanıtlar

| # | Konu | Yanıt | Durum |
|---|---|---|---|
| 1 | Model dosyası depolama (`models/` kovası) | Öneri aşağıda (1.2). **Uygulanmadı**, denenmedi; kullanıcı onayı ile uygulanacak | Öneri hazır |
| 2 | Servisin bağlanacağı DB rolü | Özel rol açılacaksa önce 1.3'teki uyarılar çözülmeli; karar gelene kadar kullanıcının verdiği bağlantı dizesiyle devam | Karar bekliyor |
| 3 | `v_training_dataset` sütun kararlılığı | Yeniden doğrulandı (bölüm 0). Ad/anlam değişikliği olursa önce `docs/` güncellenir | Teyitli |
| 4 | Yazma yolunun gerçek DB'ye karşı testi | DB tarafında, **tek işlemde yapılıp bilerek geri alınan** bir testle yapılabilir (test verisi kalmaz). Kullanıcı onayı bekleniyor | Onay bekliyor |

### 1.2 Model dosyası kovası için öneri (UYGULANMADI, DENENMEDİ)

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('models', 'models', false, 5242880, array['application/json'])
on conflict (id) do nothing;
-- Politika eklenmez: storage.objects üzerinde RLS açıktır; politikasız kovaya
-- yalnızca service_role erişir (tarayıcı/anon/authenticated erişemez).
```

Sıra değişmez: model JSON'u **önce** yüklenir → `artifact_path` taslak kayda yazılır (taslak dışında değişmez) → metrikler → `activate_model_version(id)`.

### 1.3 Özel DB rolü açılırsa dikkat edilecekler (karar bekliyor)

- `v_training_dataset`, `v_listing_features`, `v_prediction_accuracy` **`security_invoker`** görünümlerdir: çağıranın yetkisi ve **RLS**'i geçerlidir. Özel rol `BYPASSRLS` taşımıyorsa görünümler (ve `properties`/`listings`) **boş görünür**.
- Görünümlerin altındaki tablolara (`listings`, `properties`, `provinces`, `districts`, `neighborhoods`, `streets`) ayrıca `select` gerekir.
- `activate_model_version()` **security invoker**'dır: rolün `model_versions` üzerinde `update`, `model_metrics` üzerinde `select` yetkisi gerekir.
- `model_versions`, `listings` vb. üzerindeki `created_by` tetikleyicileri `auth.uid()` çağırır; özel rolün buna erişimi **gerçek DB'de denenmeden varsayılmamalı**.
- Rol kararı verilirse DB rolü tarafından yetkiler yazılır **ve** rolle gerçek DB'ye karşı denenir.

### 1.4 DB'nin yazma yolunda zorladığı kurallar

| Tablo | Kural |
|---|---|
| `model_versions` | `name` `^[a-z][a-z0-9_]*$` · `version` `X.Y.Z` (isteğe bağlı `-ek`) · `(name, version)` **benzersiz** (aynı sürümle ikinci kayıt reddedilir → `train_and_register` her çalıştırmada sürümü artırmalı) · `algorithm` aynı ad kalıbı · `target_transform ∈ {none, log}` · `is_default` ise `status='active'` · ilan türü başına **tek** varsayılan |
| `model_versions` (taslak dışı) | Tanım alanları ve `artifact_path` değişmez; taslağa geri dönülmez |
| `activate_model_version` | En az bir `validation/test/cv/backtest` metriği ister; önceki varsayılan model otomatik `retired` olur |
| `model_metrics` | `data_split ∈ {train, validation, test, cv, backtest}` · `metric` ad kalıbı · `n_samples > 0` · `(model_version_id, data_split, metric, segment)` benzersiz |
| `predictions` | `channel ∈ {advisor_ui, homeowner_ui, api, batch}` · `price_lower ≤ predicted_price ≤ price_upper` · aralık varsa `confidence_level` zorunlu (0 < c < 1) · `currency = 'TRY'` · **değiştirilemez** (UPDATE reddedilir) · bağlı `property_id/listing_id/requested_by` silinirse NULL olur |
| `prediction_contributions` | `(prediction_id, feature_name)` benzersiz |
| `listings` (işaretleme) | `exclusion_reason` yalnızca `excluded_from_training = true` iken dolu olabilir (`listings_exclusion_reason_chk`). Her güncelleme `updated_at`'i değiştirir |

### 1.5 Kod incelemesi (Hesaplayıcı'nın dosyaları DEĞİŞTİRİLMEDİ)

**Uyumlu bulunanlar**
- `db.py` yazma sütunlarının tümü canlı şemada var; zorunlu sütunlar kapsanıyor.
- `FLAG_SQL`: el ile dışlamaya dokunmama koşulu ve `ppm2\_` LIKE kaçışı doğru; `excluded=false` iken `exclusion_reason=None` yazılması DB kısıtına uygun.
- `_clean` kuralları DB sert kısıtlarıyla çelişmiyor (DB zaten net > brüt ve negatif yaşı reddeder; yinelenmesi zararsız).
- API'deki `net_gross_ratio_low` eşiği (0,5) `properties.quality_flags` eşiğiyle aynı.
- Testler bu oturumda yeniden çalıştırıldı: `test_core.py` + `test_db_contract.py` → **17 test geçti**. `test_api.py` bu ortamda çalıştırılamadı (fastapi ve psycopg yok).

**Gözlemler (hata değil)**
- `train_and_register` varsayılan `version="0.1.0"`: ikinci çalıştırma benzersizlik kısıtına takılır (beklenen koruma).
- **İki farklı `missing_fields` var:** `properties.missing_fields` (kayıt tamlığı: `street, gross_area_m2, net_area_m2, building_age, floor`) ile `predictions.missing_fields` (tahmin girdisinde eksikler; ayrıca `neighborhood_id`, `property_type_code` içerebilir). Adlar aynı, kümeler farklı.
- `flag_outliers` satır başına `executemany` kullanır; hacim büyürse toplu güncellemeye çevrilebilir.

**Henüz kanıtlanmamış**
- Yazma yolu (`register_model`, `activate_model`, `write_prediction`, `write_listing_flags`) gerçek tetikleyici ve kısıtlara karşı **çalıştırılmadı** (madde 4). DB boş olduğu için eğitim de çalıştırılamaz.

### 1.6 Değişiklik süreci

Sütun adı/anlamı değişikliği → önce `docs/` notu → migration → **yeni model sürümü**. Bağımlı görünümler (`v_training_dataset` → `v_listing_features`) birlikte yeniden oluşturulur. Uygulanmış migration dosyası düzenlenmez.

---

## 2. Web Tasarımcısı için

### 2.1 Kimlik ve roller

- Kimlik: Supabase Auth. Uygulama rolü `profiles.role ∈ {homeowner, advisor, admin}`; **herkes `homeowner` başlar**, rolü yalnızca yönetici değiştirir (kullanıcı kendi rolünü yükseltemez).
- İlk yönetici SQL ile atanır (README'deki komut). Yönetici olmadan danışman/model işlemleri yapılamaz.
- Arayüzde rol gizleme **güvenlik değildir**; yetki RLS'tedir. Danışman/ev sahibi akışları `profiles.role` okunarak ayrılır (kullanıcı kendi profilini okuyabilir).

### 2.2 Yetki özeti (tarayıcıdan, kullanıcı anahtarıyla)

| Kaynak | Anonim | Ev sahibi | Danışman | Yönetici |
|---|---|---|---|---|
| İl / ilçe / mahalle / sokak, `property_types`, `v_neighborhoods_full` | Okur | Okur | Okur (+ sokak ekler) | Hepsi |
| `properties` | — | Okur: sahibi veya oluşturan olduğu kayıtları · Ekler/günceller/siler: yalnızca `owner_id` kendisi olanları | Hepsini okur/ekler/günceller | + siler |
| `listings` | — | Görebildiği taşınmazın ilanlarını **okur; ekleyemez** | Okur/ekler/günceller | + siler |
| `listing_price_history` | — | Görebildiği ilanların geçmişini okur | Okur | Okur |
| `predictions`, `prediction_contributions` | — | Yalnızca kendi tahminlerini okur | Hepsini okur | Hepsini okur |
| `model_versions`, `model_metrics` | — | Yalnızca **aktif** modeli okur | Okur | Okur/yazar |
| `v_listing_features`, `v_training_dataset`, `v_prediction_accuracy` | — | RLS'e tabi (kendi kayıtları) | Okur | Okur |
| İçe aktarma tabloları | — | — | — | Hepsi |

Tahmin ve fiyat geçmişi **tarayıcıdan yazılamaz** (tahmin: yalnızca servis; geçmiş: tetikleyici). `service_role` anahtarı **asla tarayıcıya gitmez**. `analytics` şeması API'ye kapalıdır.

### 2.3 Konum seçici

- `v_neighborhoods_full` → `display_name` = "Mahalle, İlçe / İl". Arama `neighborhood_name_normalized` üzerinde yapılır; arama metni **istemcide aynı kurala göre** normalleştirilmeli: küçük harf, `İ/I/ı→i`, `ş→s`, `ğ→g`, `ü→u`, `ö→o`, `ç→c`, `â/î/û→a/i/u`, boşluk sadeleştirme.
- **Şu an ilçe/mahalle/sokak verisi yok** (yalnızca 81 il). Boş durum ve "konum verisi yükleniyor" ekranı tasarlanmalı.

### 2.4 Taşınmaz formu

- Eksik alan **boş bırakılır** (NULL). `0`, `-1` gibi yer tutucu gönderilmez.
- Villa/müstakil ev (`property_types.floor_applicable = false`): kat alanı gizlenir; "uygulanamaz" eksik sayılmaz.
- Kat: negatif = bodrum, 0 = zemin, pozitif = normal kat; "Bahçe katı", "Çatı katı" gibi ifadeler `floor_label`'a.
- Yaş yerine `construction_year` girilirse yaş otomatik hesaplanır.
- Şüpheli değerler **reddedilmez, işaretlenir** (`properties.quality_flags`): `net_gross_ratio_low`, `gross_area_extreme`, `building_age_extreme`, `construction_year_future`, `floor_exceeds_total`, `coords_outside_turkey`. Danışman akışında "Bu değer şüpheli, kontrol edin" uyarısı olarak gösterilebilir.
- İmkânsız değerler **reddedilir**. PostgREST hatasında kısıt adı mesajda geçer; öneri eşleme:

| Kısıt adı | Türkçe mesaj önerisi |
|---|---|
| `properties_net_le_gross_chk` | Net alan, brüt alandan büyük olamaz. |
| `properties_gross_area_chk`, `properties_net_area_chk` | Alan 0'dan büyük ve 100.000 m²'den küçük olmalı. |
| `properties_building_age_chk` | Bina yaşı 0–250 arasında olmalı. |
| `properties_floor_chk` | Kat −10 ile 150 arasında olmalı. |
| `properties_total_floors_chk` | Toplam kat sayısı 1–150 arasında olmalı. |
| `properties_street_fk` | Seçilen sokak, seçilen mahalleye ait değil. |
| `listings_price_chk` | Fiyat 0'dan büyük ve 10 milyardan küçük olmalı. |
| `listings_one_open_per_property_key` | Bu taşınmazın aynı türde zaten açık bir ilanı var. |

### 2.5 İlan ve fiyat

- `price`, `final_price`: `numeric(14,2)`. Biçim: `Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' })`. Para birimi şimdilik **yalnızca TRY**.
- `status`: `draft` Taslak · `active` Yayında · `reserved` Opsiyonlu · `completed` Tamamlandı (satıldı/kiralandı) · `withdrawn` Yayından çekildi · `expired` Süresi doldu.
- `listing_type`: `sale` Satılık · `rent` Kiralık. **Kiralık için model yok** (kullanıcı kararı); arayüz satılıkla başlamalı.
- `final_price` yalnızca `completed` ilanda dolu olabilir.
- Fiyat geçmişi: `listing_price_history` (`price`, `previous_price`, `changed_at`) salt okunur.

### 2.6 Tahmin ekranı

- Tahmin API'si Hesaplayıcı tarafındadır (sözleşme: [`docs/hesaplayici/roller-arasi-talimatlar.md`](../hesaplayici/roller-arasi-talimatlar.md) bölüm 2).
- Hesaplayıcı'nın belgesine göre tahminin DB'ye kaydı **henüz API'ye bağlı değil** → `predictions` şu an boştur. Web, sonucu **API yanıtından** göstermeli; DB'den okuma kaydın bağlanmasından sonra çalışır.
- `prediction_contributions.contribution` **log uzayında**dır; ekranda `contribution_try` kullanılmalı. `is_imputed` → "bu değer tahmin edildi" rozeti.
- `properties.missing_fields` (kayıt tamlığı) ile `predictions.missing_fields` (tahmin girdisi) **farklı kümelerdir**; arayüzde karıştırılmamalı (bölüm 1.5).

### 2.7 Bölge özeti

`analytics.neighborhood_price_stats` (mahalle bazlı m² fiyat özeti) API'ye kapalıdır. Web'de gösterilecekse Hesaplayıcı API'si üzerinden ya da DB tarafında yeni bir görünüm/RPC ile açılır; ihtiyaç doğarsa DB rolüne bildirilmeli.

### 2.8 Teknik notlar

- Migration sonrası yeni sütun API'de görünmezse: `notify pgrst, 'reload schema';`
- TypeScript tipleri Supabase CLI'nin `gen types` komutuyla üretilmeli ve şema değişince yenilenmeli.
- Taban URL ve anahtarlar yapılandırılabilir tutulmalı; yalnızca **yayımlanabilir (anon/publishable)** anahtar tarayıcıya gider.

---

## 3. Genel notlar

- Veri tabanında henüz gerçek veri yok; tüm model doğruluk rakamları **sentetik** veriyle ölçülmüştür.
- Çoklu tablo yazımı (taşınmaz + ilan birlikte) için ileride RPC önerilir; şimdilik iki ayrı istek gerekir.
- Çok ofisli kullanım gerekirse tablolara `organization_id` eklenip RLS yeniden yazılır (şu an tek ofis varsayımı).
