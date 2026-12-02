# Hesaplayıcı → Diğer Roller: Talimatlar ve Bağımlılıklar

Kaynak rol: **Hesaplayıcı** · Tarih: 2026-12-02 · Kod: [`hesaplayici/`](../../hesaplayici/) (taslak v0.3)

Bu belge, Hesaplayıcı katmanının diğer rollerden beklediklerini ve onlara sunduklarını tek yerde toplar.
Sütun adı/anlamı değişirse **yeni model sürümü gerekir**; bu yüzden DB tarafındaki değişiklikler önce buraya not edilmelidir.

---

## 1. Veri Tabanı Geliştiricisi için

### 1.1 Teyit edilmesi / karar verilmesi gerekenler

| # | Konu | Neden | Durum |
|---|---|---|---|
| 1 | **Model dosyası depolama:** Supabase Storage'da özel bir kova (öneri: `models/`) oluşturulması ve yazma yetkisinin yalnızca `service_role`'e verilmesi | `model_versions.artifact_path` taslak dışında değişmez; model JSON'u **önce** yüklenmeli, yol taslağa yazılmalı. Free planda 1 GB depolama yeterli (model ≈ 10 KB düzeyinde) | **Açık** (kullanıcı ilgili role iletecek) |
| 2 | Hesaplayıcı servisinin bağlanacağı **DB rolü** | Şimdilik `service_role` varsayımı; daha dar yetkili özel rol (yalnızca gerekli tablolara yazma) tercih edilir | **Açık** |
| 3 | `v_training_dataset` sütunlarının kararlılığı | `hesaplayici/src/alpha_calc/schema.py` bu adlara bağlı (aşağıya bakın) | Teyitli (2026-11-18 canlı şema) |
| 4 | Gerçek veriyle yazma yolunun testi | `db.py` yazma SQL'leri yalnızca **sahte bağlantıyla** denendi; gerçek tetikleyiciler/kısıtlar altında henüz denenmedi | **Açık** |

### 1.2 Hesaplayıcı'nın okuduğu / yazdığı nesneler

**Okur**
- `public.v_training_dataset` (eğitim; satış/kiralık birlikte gelir → Hesaplayıcı `listing_type` ile süzer)
- `public.v_listing_features` (uç değer işi; dışlanmışları da görmek için)
- `public.property_types` (`floor_applicable`; görünümde bu sütun yok, birleştirilir)

**Yazar** (yalnızca `service_role`, tek işlemde)
- `model_versions` (taslak) → `model_metrics` → `activate_model_version(id)`
- `predictions` + `prediction_contributions`
- `listings.quality_flags`, `listings.excluded_from_training`, `listings.exclusion_reason`

### 1.3 Bağlı olunan sütunlar (`v_training_dataset`)

`gross_area_m2`, `net_area_m2`, `building_age`, `floor`, `district_id`, `neighborhood_id`, `street_id` (v1'de kullanılmıyor),
`property_type_code`, `listed_at`, `listing_type`, `listing_id`, `property_id`, `target_price`, `target_kind`.

### 1.4 Uç değer işaretleme sözleşmesi

- Otomatik dışlama `exclusion_reason = 'auto:…'` ile yazılır.
- Hesaplayıcı yalnızca `excluded_from_training = false` **veya** `exclusion_reason` değeri `auto:` ile başlayan kayıtları günceller; **el ile dışlanmışlara dokunmaz**.
- Yalnızca `ppm2_*` ile başlayan bayraklar yenilenir; diğer `quality_flags` korunur.
- Kayıt silinmez.

### 1.5 İleride istenebilecekler (karar bekliyor)

- Kiralık ilanlar için ayrı model: **şimdilik yapılmayacak** (kullanıcı kararı). Eklenirse `model_versions.listing_type` zaten destekliyor.
- Bölgesel doğruluk izleme için `v_prediction_accuracy` hazır; gerçek veri gelince geri-test (backtest) metriği buradan beslenebilir.

---

## 2. Web Tasarımcısı için

### 2.1 Tahmin API sözleşmesi (`POST /v1/predict`)

İstek gövdesi:

```json
{
  "district_id": 3,
  "neighborhood_id": 14,
  "property_type_code": "apartment",
  "gross_area_m2": 120,
  "net_area_m2": 104,
  "building_age": 8,
  "floor": 4,
  "target_kind": "asking"
}
```

- `district_id` **zorunlu**; brüt veya net alandan **en az biri** zorunlu. Diğerleri isteğe bağlı (eksikse doldurulur ve işaretlenir).
- `target_kind`: `asking` (varsayılan, ilan fiyatı) veya `final` (gerçekleşen).
- Sert kurallar ihlalinde `422` döner: negatif/sıfır alan, net > brüt, negatif yaş, `district_id` yok.

Yanıt (özet):

| Alan | Anlamı |
|---|---|
| `price`, `price_lower`, `price_upper` | Tahmin ve aralık (TRY, tam sayı) |
| `confidence_level` | Aralığın güven düzeyi (varsayılan 0.80) |
| `tier` | `regression` veya `baseline` (yedek) |
| `base_price` | Referans (güncel piyasada ortalama taşınmaz) fiyatı |
| `contributions[]` | `feature`, `label_tr`, `pct_effect` (%), `try_effect` (TL), `is_imputed`, `value_num`, `value_text` |
| `missing_fields` | Kullanıcıdan gelmeyen alanlar |
| `imputed_fields` | Değeri tahmin edilerek doldurulan alanlar |
| `warnings[]` | Aşağıdaki kodlar |
| `latency_ms` | Süre |

Katkılar için: Σ `try_effect` = `price − base_price`.

### 2.2 Arayüzün göstermesi gerekenler

- `is_imputed = true` olan katkıda **"bu değer tahmin edildi"** rozeti.
- `tier = baseline` veya uyarılarda `baseline_estimate_low_data`, `unseen_district`, `unseen_neighborhood` varsa **"düşük güven"** durumu.
- Aralık, doldurulan alan sayısı arttıkça genişler (`imputed_values_widen_interval` uyarısı).
- Model henüz yoksa `503` ve gövdede `{"detail": {"code": "no_model"}}` döner → **"veri toplanıyor"** ekranı (hata ekranı değil).
- Danışman akışı için kaydetmeden "ya olursa" tahmini desteklenir. Tahminin DB'ye kaydı henüz API'ye bağlı değil (aşağıya bakın).

### 2.3 Uyarı kodları

`imputed_values_widen_interval`, `baseline_estimate_low_data`, `unseen_district`, `unseen_neighborhood`,
`net_gross_ratio_low`, `area_unusually_large`, `no_final_price_training_data`.

### 2.4 Katkı grupları (`feature`)

`gross_area` (Brüt alan), `net_gross_ratio` (Net/brüt oranı), `building_age` (Bina yaşı), `floor` (Kat),
`location` (Konum), `property_type` (Taşınmaz türü). Etiketler `label_tr` içinde gelir; biçimlendirme (TL, % gösterimi) web katmanında yapılır.

### 2.5 Henüz hazır olmayanlar

- **Kimlik doğrulama:** API şu an `ALPHA_DEV=1` olmadan `501` döner (kapalı-başarısız). Supabase JWT doğrulaması Hesaplayıcı tarafında yapılacak; web'in `Authorization: Bearer <jwt>` göndermesi yeterli olacak.
- **`property_id` ile tahmin + kayıt:** `501`. Şimdilik değerler gövdede gönderilir.
- **Barındırma yeri** kararlaştırılmadı (yerelde geliştiriliyor). Web tarafı taban URL'yi yapılandırılabilir tutmalı.
- `service_role` anahtarı **asla tarayıcıya gitmez**; yalnızca Hesaplayıcı servisinde durur.

---

## 3. Genel çalışma notları

- Sütun adı/anlamı değişikliği → önce bu belgeye not, sonra **yeni model sürümü**.
- Bağımlı görünümler (`v_training_dataset` → `v_listing_features`) birlikte yeniden oluşturulmalı.
- Migration'lar yalnızca ileri yönlüdür; uygulanmış migration dosyası düzenlenmez.
- Tüm doğruluk rakamları şimdilik **sentetik** veriyle ölçüldü; gerçek piyasa doğruluğunu göstermez.
