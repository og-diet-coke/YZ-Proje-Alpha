# YZ Proje Alpha — Veri Tabanı (Supabase / PostgreSQL)

Rol: **Veri tabanı geliştiricisi** · Kaynak: `YZ Proje Alpha Bağlam ve Roller.md`

Diğer roller için ayrıntılı talimatlar: [`docs/veritabani/roller-arasi-talimatlar.md`](../docs/veritabani/roller-arasi-talimatlar.md) · Konuşma özeti: [`docs/veritabani/konusma-ozeti.md`](../docs/veritabani/konusma-ozeti.md)

## Durum

10 migration Supabase projesine (PostgreSQL 17; proje kimliği herkese açık depoya konmadı) **uygulandı** ve işlem içinde geri alınan senaryo testleriyle doğrulandı (tetikleyiciler, sert kısıtlar, RLS: ev sahibi / danışman / anon, model aktifleştirme ve geri alma, append-only tahmin kaydı). 2026-12-02'de ayrıca `models` Storage kovası eklendi ve **Hesaplayıcı'nın yazma yolu** gerçek DB'de `service_role` ve `postgres` rolleriyle denendi (bkz. `testler/`). Güvenlik denetimi: 0 bulgu. Veritabanında yalnızca 81 il, 7 taşınmaz türü ve boş bir `models` kovası var; test verisi bırakılmadı.

Tarihli çalışma notları: [`docs/veritabani/not-defteri.md`](../docs/veritabani/not-defteri.md).

## Uygulama

Bu klasördeki `supabase/` dizini Supabase CLI proje düzenindedir. Komutlar `veritabani/` içinden çalıştırılır; `supabase/config.toml` yoksa önce bir kez `supabase init` gerekir (mevcut migration dosyalarına dokunmaz).

```bash
supabase start                 # yerel geliştirme
supabase db reset              # migration'lar + seed.sql
supabase db push               # uzak projeye (CLI ile bağlı proje)
```

İlk yönetici (SQL editöründen, bir kez):

```sql
update public.profiles set role = 'admin' where id = '<auth.users id>';
```

## Dosyalar

| Dosya | İçerik |
|---|---|
| `…203100_extensions_and_types` | pg_trgm, enum'lar, `tr_normalize()`, ortak tetikleyiciler |
| `…033749_profiles_and_access` | `profiles`, rol yardımcıları, kayıt tetikleyicisi |
| `…033824_location_hierarchy` | il/ilçe/mahalle/sokak, 81 il tohum verisi |
| `…033855_properties_and_listings` | `properties`, `listings`, `listing_price_history`, kalite tetikleyicileri |
| `…033918_models_and_predictions` | model sürümleri, metrikler, tahmin geçmişi, katkılar |
| `…033935_imports_views_analytics` | staging, görünümler, `analytics` özet tablosu |
| `…033951_rls_and_grants` | RLS politikaları ve yetki daraltma |
| `…034206_move_role_helpers_to_private_schema` | `is_admin/is_staff/current_app_role` → `app_private` şeması (linter 0029) |
| `…034400_price_history_changed_by_index` | `listing_price_history.changed_by` indeksi |
| `…102732_models_storage_bucket` | Model dosyaları için özel `models` Storage kovası (JSON, ≤5 MB; politika yok → yalnızca `service_role`) |
| `seed.sql` | Yalnızca yerel geliştirme için örnek veri (uzak projeye yüklenmedi) |
| `testler/yazma_yolu_testi.py` | Hesaplayıcı'nın `db.py` yazma/okuma SQL'lerini gerçek parametrelerle çalıştıran, **işlemi geri alan** test SQL'i üretir (yalnızca numpy + pandas gerekir) |

Dosya adlarındaki sürüm numaraları, uzak projede kayıtlı sürümlerle aynıdır (`supabase_migrations.schema_migrations`).

## Şema özeti

```
provinces 1─N districts 1─N neighborhoods 1─N streets
                               │                 │
                               └──── properties ─┘   (bileşik FK: hiyerarşi tutarlı)
                                        │ 1─N
                                     listings 1─N listing_price_history
                                        │
model_versions 1─N model_metrics        │
      │ 1─N                             │
   predictions ── property_id/listing_id (SET NULL) ── 1─N prediction_contributions
```

## Alınan kararlar (kısa kayıt)

1. **Adlandırma:** tablo/sütun adları İngilizce `snake_case`, yorumlar ve etiketler Türkçe. Arayüz etiketleri veritabanında değil (ör. `property_types.name_tr`) veya web katmanında tutulur.
2. **Taşınmaz ≠ ilan:** özellikler `properties`, fiyat olayı `listings`. Aynı daire tekrar ilana çıkabilir; ev sahibinin fiyatsız taşınmazı için tahmin üretilebilir.
3. **Eksik veri:** `NULL` = bilinmiyor (sentinel yok). `missing_fields` + `completeness` tetikleyiciyle tutulur. Müstakil/villa için kat "uygulanamaz" sayılır (`property_types.floor_applicable`). Doldurma işlemi veritabanında **yapılmaz**; Hesaplayıcı yapar, sonucu `predictions.imputed_fields` ve `prediction_contributions.is_imputed` ile kaydeder.
4. **Sert / yumuşak kısıt ayrımı:** imkânsız değerler (negatif alan, net > brüt) `CHECK` ile reddedilir; şüpheli değerler (net/brüt < 0.5, uç alan, kat > toplam kat, Türkiye dışı koordinat) `properties.quality_flags` ile işaretlenir. Fiyat uç değerleri (IQR vb.) `listings.quality_flags` / `excluded_from_training` ile Hesaplayıcı tarafından işaretlenir; kayıt silinmez.
5. **Hedef değişken:** `v_training_dataset.target_price = coalesce(final_price, price)`; `target_kind` hangisinin kullanıldığını söyler. Hesaplayıcı yalnızca `final` veya `asking` seçebilir.
6. **Para birimi:** şimdilik yalnızca TRY (`CHECK`). Çoklu para birimi gerekirse kısıt kaldırılır, kur tablosu eklenir.
7. **Kat kodlaması:** negatif = bodrum, 0 = zemin, pozitif = normal kat; sayısal olmayan ifadeler `floor_label`'da.
8. **Kimlikler:** kullanıcıya dönük ve bölünebilir tablolarda `uuid`; konum ve günlük tablolarında `identity`. PG18+ kullanılırsa `gen_random_uuid()` → `uuidv7()` varsayılan değişikliği tek `ALTER COLUMN ... SET DEFAULT` ile yapılır.
9. **Güvenlik:** tüm tablolarda RLS açık; tahmin yazımı yalnızca `service_role`. Rol, kayıt metaverisinden **alınmaz**; herkes `homeowner` başlar. Rol yardımcıları `app_private` şemasındadır (REST/RPC yüzeyinde görünmez); politikalarda `app_private.is_staff()` / `app_private.is_admin()` kullanılır. Tek ofis (tek kiracı) varsayımı.
10. **Model sürümleri değişmez:** taslak dışındaki sürümün tanım alanları güncellenemez; geri alma = eski sürümü `activate_model_version()` ile yeniden aktifleştirmek.
11. **Model dosyaları Storage'da:** özel `models` kovası, politikasız (yalnızca `service_role`). `artifact_path` önerisi `models/<ad>/<sürüm>.json`; DB biçimi denetlemez.

## Roller arası bağımlılıklar

**Hesaplayıcı'ya:**
- Eğitim verisi `public.v_training_dataset` görünümünden okunur (eksikler `NULL`; `target_kind` kolonuna bak).
- Model girdi sütunları: `gross_area_m2`, `net_area_m2`, `building_age`, `floor`, konum (`neighborhood_id` / `street_id`). `feature_spec` bu sütun adlarına başvurmalı; **sütun adı/anlamı değişirse yeni model sürümü gerekir.**
- Konum kodlaması için `analytics.neighborhood_price_stats` (günlük yenilenir, yalnızca `service_role`).
- Tahmin yazımı: `predictions` + `prediction_contributions`; `input_snapshot`, `missing_fields`, `imputed_fields`, `price_lower/upper`, `confidence_level` doldurulmalı.
- Model yayını: `model_versions` (taslak) → `model_metrics` (en az bir doğrulama/test metriği) → `activate_model_version(id)`.

**Web tasarımcısına:**
- Dropdown'lar: `v_neighborhoods_full` (typeahead için `neighborhood_name_normalized` + `tr_normalize()`), `property_types`.
- Okuma için `v_listing_features`; ev sahibi yalnızca kendi taşınmaz/tahminlerini görür (RLS).
- Tahmin ekranı: `predictions` + `prediction_contributions` (özellik katkıları, `is_imputed` ile "bu değer tahmin edildi" rozeti).
- Eksik alan uyarıları için `properties.missing_fields` / `completeness`.
- Çoklu tablo yazımı (taşınmaz + ilan) için ileride RPC fonksiyonu önerilir.
- **PostgREST şema önbelleği:** migration sonrası API'de yeni sütun görünmezse `notify pgrst, 'reload schema';`.

## Ölçeklenebilirlik notları

- İndeksler: bileşik konum indeksi, kısmi indeksler (aktif ilan, eğitim kümesi, NULL olmayan FK'ler), trigram (mahalle/sokak arama), zaman sütunlarında BRIN.
- Bölgesel agregasyonlar materialized view ile önceden hesaplanır (`REFRESH … CONCURRENTLY`).
- `predictions` ve `listing_price_history` ekleme-yalnız; hacim büyürse `created_at` üzerinden aylık bölümlemeye geçilebilir (PK'ya `created_at` eklenmesi ve alt tabloların FK'lerinin güncellenmesi gerekir — ayrı bir "genişlet/daralt" migration'ı).
- `attributes` üzerinde sorgu başlayınca GIN indeksi eklenir (yorum olarak migration 04'te).

## Gelecekteki değişiklikler için kalıp (expand → migrate → contract)

Yeni özellik (ör. oda sayısı) — önce `attributes`'ta toplanır, sonra sütuna terfi:

```sql
-- 1) Genişlet (geriye uyumlu: nullable)
alter table public.properties add column room_count smallint
  constraint properties_room_count_chk check (room_count is null or room_count between 0 and 30);
-- 2) Veriyi taşı
update public.properties set room_count = (attributes ->> 'room_count')::smallint
 where attributes ? 'room_count' and room_count is null;
-- 3) trg_properties_quality()'yi gerekirse "room_count" eksikliğini izleyecek şekilde güncelle
-- 4) Eski anahtarı attributes'tan kaldır (daralt) — web ve model güncellendikten sonra
```

Kurallar: migration'lar yalnızca ileri yönlüdür (geri alma = yeni düzeltme migration'ı); mevcut migration dosyası uygulanmışsa düzenlenmez; sütun silme/yeniden adlandırma web ve model sürümleri güncellenmeden yapılmaz; bağımlı görünümlerin (`v_training_dataset` → `v_listing_features`) sütun değişikliklerinde birlikte yeniden oluşturulması gerekir.

## Sınırlamalar ve bilinçli tercihler

- İlçe/mahalle/sokak verisi yüklenmedi; resmi adres kaynağından (UAVT/AKS) `raw_listing_imports` benzeri bir staging ile yüklenmelidir.
- Aynı mahallede aynı adlı iki sokak varsa `streets_neighborhood_name_key` gevşetilmelidir.
- Performans denetimindeki "kullanılmayan indeks" bulguları boş veritabanında beklenendir; gerçek trafikle yeniden değerlendirilmelidir.
- `properties` üzerindeki üç bileşik FK için denetim "kapsayan indeks yok" (INFO) der; mevcut `properties_district_idx` / `properties_neighborhood_idx` / `properties_street_idx` üst tablo silmelerini karşılar, yinelenen indeks yazma maliyetini artıracağı için eklenmedi.
- `created_by` indeksleri `model_versions` ve `import_batches` için eklenmedi (küçük tablolar).
