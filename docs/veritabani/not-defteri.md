# Veri Tabanı Rolü — Not Defteri

Rol: **Veri tabanı geliştiricisi**. Tarihli, kısa kayıtlar; yeni kayıtlar en alta eklenir. Ayrıntı için: [`konusma-ozeti.md`](konusma-ozeti.md), [`roller-arasi-talimatlar.md`](roller-arasi-talimatlar.md), [`veritabani/README.md`](../../veritabani/README.md).

Biçim: **Karar / Değişiklik / Gözlem / Açık**, ardından neden ve etkilenen roller.

---

## 2026-11-11/12 — Şema kuruldu
- **Değişiklik:** 7 ana migration + 2 düzeltme (rol yardımcıları `app_private`'a taşındı; `changed_by` indeksi) uzak projeye uygulandı. Geri alınan işlemde senaryo testleri geçti; güvenlik denetimi 0 bulgu.
- **Karar:** Taşınmaz ve ilan ayrı tablolar; `NULL` = bilinmiyor; imkânsız değer reddedilir, şüpheli değer işaretlenir; model sürümleri taslak dışında değişmez; tahmin kaydı ekleme-yalnız.

## 2026-12-02 — Depo ve Hesaplayıcı incelemesi
- **Değişiklik:** Dosyalar, talimatlar ve özet `YZ-Proje-Alpha` deposuna eklendi (`veritabani/`, `docs/veritabani/`).
- **Karar:** Herkese açık depoya Supabase proje kimliği ve kişisel e-posta konmaz.
- **Gözlem (Hesaplayıcı → Web):** `properties.missing_fields` (kayıt tamlığı) ile `predictions.missing_fields` (tahmin girdisi) **farklı kümelerdir**; arayüzde karıştırılmamalı.
- **Gözlem:** Hesaplayıcı'nın 17 testi (çekirdek 13 + DB sözleşmesi 4) geçti; canlı şema sütunları `schema.py`/`db.py` ile uyumlu.

## 2026-12-02 — `models` Storage kovası
- **Değişiklik:** Migration `20261202102732_models_storage_bucket` uygulandı. Kova özel, yalnızca `application/json`, ≤5 MB; `storage.objects` üzerinde politika yok.
- **Neden:** Hesaplayıcı'nın açık maddesi #1. `artifact_path` taslak dışında değişmediği için model dosyası önce yüklenmeli.
- **Sonuç:** SQL düzeyinde (geri alınan işlemde) `service_role` yazdı/okudu; `anon` ve `authenticated` yazamadı (`42501`), nesne göremedi.
- **Karar:** `artifact_path` önerisi `models/<ad>/<sürüm>.json`; DB biçimi denetlemez.
- **Açık:** Storage REST ile gerçek yükleme denenmedi (Hesaplayıcı tarafı; anahtar gerekir).

## 2026-12-02 — Hesaplayıcı yazma yolu testi
- **Değişiklik:** `veritabani/testler/yazma_yolu_testi.py` eklendi: `db.py` fonksiyonlarının **kendi SQL'ini ve gerçek parametrelerini** yakalayıp tek bir geri alınan işlemde çalıştıran SQL üretir.
- **Sonuç:** `service_role` ve `postgres` rollerinin ikisinde de **tüm adımlar geçti** — model kaydı (regresyon + yedek), aktifleştirme/değiştirme/geri alma, 3 tahmin + 14 katkı, uç değer bayrakları (el ile dışlamaya dokunulmadı, `auto:` dışlama geri alındı, `ppm2_` dışı bayrak korundu), okuma SQL'leri. DB sonrasında temiz doğrulandı.
- **Gözlem:** `|Σ contribution_try − (predicted_price − baseline_price)|` ≤ 0,80 TRY (yuvarlama düzeyi).
- **Sınır:** SQL anlamı doğrulandı; **psycopg sürücü düzeyi denenmedi** (bu ortamda psycopg yok). Test sentetik veriyle yapıldı.
- **Etki (Hesaplayıcı):** `docs/hesaplayici/` altındaki belgeler #1 ve #4'ü hâlâ açık gösteriyor; Hesaplayıcı rolü kendi belgesini güncellemeli (bu rol onun dosyalarını değiştirmez).

## 2026-12-08 — Konum verisi (il/ilçe/mahalle) hazırlandı
- **Değişiklik:** `veritabani/veri/konum/mahalleler.csv` (81 il · 973 ilçe · 73.299 mahalle/köy), `veritabani/betikler/konum_hazirla.py` (temizlik), `veritabani/betikler/konum_yukle.py` (tekrar çalıştırılabilir yükleme, tek işlem).
- **Kaynak:** PTT posta kodu listesi, `turkey-neighbourhoods` 4.0.3 (MIT, 2024-03-31) üzerinden. Ayrıntı ve lisans: [`veritabani/veri/konum/KAYNAK.md`](../../veritabani/veri/konum/KAYNAK.md). PTT'nin güncel dosyası bu bulut ortamından indirilemedi (ağ izni yok); güncelleme yolu belgede.
- **Karar:** Köyler de `neighborhoods` tablosuna yüklenir (taşınmaz köyde de olabilir). Posta kodu şemada sütun olmadığı için yüklenmez (CSV'de durur). Yükleme yalnızca ekler; var olan ad silinmez.
- **Sonuç (yerel PostgreSQL 16, gerçek migration'larla):** il=81, ilçe=973, mahalle=73.299; ikinci çalıştırmada değişiklik yok. İzmir 30, İstanbul 39, Ankara 25 ilçe (resmî sayılarla aynı).
- **Uzak projeye yüklendi (2026-12-08):** kullanıcının makinesinden `konum_yukle.py` ile; çıktı il=81 ilçe=973 mahalle=73.299. MCP ile salt-okunur doğrulandı: sayılar aynı, İzmir 30 ilçe, boş ad 0, mahallesiz ilçe 0.
- **Etki (Web):** Konum seçici `districts` → `neighborhoods` zincirini okuyabilir. **Etki (Hesaplayıcı):** İzmir veri seti ilçe adlarıyla eşlenebilir.

## Açık maddeler (2026-12-02)
1. ~~İlçe/mahalle verisi~~ → **uzak projeye yüklendi** (2026-12-08). Sokak verisi yok.
2. İlk yönetici henüz atanmadı (kayıttan sonra tek SQL).
3. Hesaplayıcı DB rolü kararı; özel rol açılırsa `BYPASSRLS`/yetki/`auth.uid()` notları (talimatlar 1.3) ve gerçek DB'de deneme.
4. Gerçek psycopg bağlantısıyla yazma yolunun ilk çalıştırması; Storage REST yükleme.
5. Yönetici ve içe aktarma politikalarının testi; `pg_cron` ile mahalle özeti yenileme; taşınmaz + ilan için RPC.

## 2026-12-14 — `properties.title` (kullanıcının taşınmaza verdiği ad)
- **Değişiklik:** Migration `20261214222659_properties_title` uzak projeye uygulandı (MCP): `title text` (NULL olabilir) + `properties_title_chk` (boş olamaz, ≤80 karakter). Yalnızca ekleme; var olan satırlar değişmedi.
- **Neden:** Web isteği (kullanıcı geri bildirimi): liste kartlarındaki "Daire · 100 m²" gibi başlıklar karışıyor; kullanıcı kendi adını verebilmeli.
- **Karar:** `attributes` yerine ayrı sütun — ad serbest metin, kişisel bilgi içerebilir; `attributes` ileride model özelliği olabilecek alanlar için. Eğitim görünümleri sütunu içermez (görünümler `*` açılımını oluşturulduğu anda dondurur).
- **Doğrulandı (salt-okunur):** sütun `text`; kısıt tanımı beklenen; `v_training_dataset` / `v_listing_features` içinde `title` yok; dolu satır 0.
- **Etki (Web):** taşınmaz formu ve sayfası adı yazar/düzenler (mevcut `properties_update` RLS). **Etki (Hesaplayıcı):** yok (`PROPERTY_SQL` sütunları açıkça seçer).

## 2026-12-15 — `feedback` tablosu ve `delete_own_account()` (web isteği)
- **Değişiklik:** iki migration uzak projeye uygulandı (MCP): `20261215142417_feedback`, `20261215142445_delete_own_account`. Yalnızca ekleme.
- **feedback:** isteğe bağlı anket yanıtları (`answers jsonb`, ≤10 KB; `form_version`). `user_id` varsayılanı `auth.uid()`; istemciye yalnızca `form_version, answers` sütunlarında INSERT yetkisi → başkası adına yazılamaz. RLS: ekleme kendi adına, okuma yalnızca yönetici (`app_private.is_admin()`). anon: yetki yok. `profiles` silinince cascade.
- **delete_own_account():** security definer, `search_path = ''`, yalnızca `auth.uid()`. Sırayla: kullanıcının istediği ve kullanıcının taşınmazlarına ait tahminler (katkılar cascade) → kullanıcının taşınmazları (ilanlar cascade) → `auth.users` (profiles → feedback cascade; diğer başvurular SET NULL). `predictions` append-only koruması yalnızca UPDATE'te ve yalnızca içerik sütunlarında → silme ve `property_id`/`requested_by` boşaltma engellenmez. Yetki: anon ve public'ten geri alındı, yalnızca authenticated.
- **Karar:** önceki talimattaki "taşınmazlar `owner_id = null` ile anonim kalsın" yerine **silme**: tahmin girdisi ve konum/özellik bileşimi kişiyi belirlenebilir kılabilir; kullanıcı verisi henüz eğitimde kullanılmıyor.
- **Doğrulandı (geri alınan işlemde, kalıcı veri yazılmadı):** `postgres` rolünün `auth.users` üzerinde DELETE yetkisi var; fonksiyon authenticated olarak var olmayan bir kimlikle hatasız çalıştı (silinecek satır yok); anon çalıştıramıyor; feedback'e anon ekleyemiyor, `user_id` sütununa yetki yok, yönetici olmayan 0 satır görüyor.
- **Linter notu:** `public` şemadaki security definer fonksiyon authenticated'a açık (0029 uyarısı beklenir) — kasıtlı: kullanıcının çağırması gereken RPC, gövdesi yalnızca `auth.uid()`'e dokunuyor.
- **Etki (Hesaplayıcı):** yok.

## 2026-12-16 — Konum kilidi, gerçekçi alan/yaş sınırları, sokak adı (`20261216090421_properties_guard_street_name`)

- **İstek:** kullanıcı + test eden arkadaşlar: 1 m²'lik daire ve 250 yaşında bina girilebildi; kayıtlı taşınmazın il/ilçe/mahallesi değiştirilebildi ("adres değişirse yeni taşınmazdır"); sokak alanı istendi.
- **`properties.street_name`** (text, NULL olabilir, boş olamaz, ≤100): serbest metin. Neden `streets` tablosu değil: o tablo herkese açık başvuru verisi; kullanıcı metni oraya yazılırsa başka kullanıcılara görünür (KVKK). `street_id` resmî sokak verisi gelince kullanılacak. Eğitim görünümü ve Hesaplayıcı bu sütunu okumaz.
- **`trg_25_properties_guard`** (BEFORE INSERT/UPDATE; trg_10 konum türetme ve trg_20 yaş türetmeden SONRA):
  - UPDATE'te `province_id`, `district_id`, `neighborhood_id`, `street_id` değişirse → `check_violation`.
  - Brüt < 25 m², net < 20 m² → red. Bina yaşı > 100 (tarihi konut stoku olan 7 ilde > 150: 7, 16, 22, 34, 35, 47, 78) → red. **Varsayıldı:** sınır değerleri (imar mevzuatı metnine bu ortamdan erişilemedi; kullanıcı önerisi "en az 25-30 brüt").
  - Yalnızca EKLEMEDE ya da değer DEĞİŞTİĞİNDE denetlenir → sınır dışındaki 2 eski kayıt silinmedi; sahipleri düzenlerken düzeltmek zorunda.
- **Denendi (geri alınan işlemde, kalıcı veri yazılmadı):** konum değişimi, 10 m², Ankara'da 120 yaş, İstanbul'da 151 yaş reddedildi; İstanbul'da 140 yaş, geçerli güncelleme + sokak adı ve eski sınır dışı kayıtta yalnızca başlık güncellemesi geçti. Sonra göç uygulandı.
- **Etki (Web):** form sınırları ve konum kilidi aynı kurallarla; DB mesajları alanlara eşlenir. **(Hesaplayıcı):** brüt < 25, net < 20, yaş > 150 → 422 (il bilinmediği için en geniş yaş sınırı).

## 2026-12-16 — Arsa türü (`20261216170109_land_property_type`)

- **İstek (kullanıcı, "Arsaya başla"):** arsa türü (tarla/bahçe vb. arsa altında) ve arsaya özgü bilgiler; fiyat verisi olmadığı için öneri sonra.
- **Tür:** `property_types('land', 'Arsa', floor_applicable=false, sort_order=70)` — **`is_active = false` eklendi**: yayındaki eski web formu arsa alanlarını bilmediği için tür, yeni web yayımlanınca ayrı göçle açılacak (`…_activate_land_type`, aşağıda).
- **Arsa bilgileri `attributes` içinde:** `arsa_imar` (zorunlu; konut, ticari, konut_ticari, sanayi, turizm, tarla, bag_bahce, zeytinlik, imarsiz), `arsa_emsal` (sayı 0,05–20), `arsa_yola_cephe` (bool), `arsa_tapu` (mustakil | hisseli). Arsa alanı `gross_area_m2`.
- **`trg_properties_guard` (CREATE OR REPLACE):** arsada net alan, yaş, yapım yılı, kat, kat etiketi, kat sayısı NULL olmalı; alan ve imar zorunlu; emsal/yola cephe/tapu tür ve aralık denetimi.
- **`trg_properties_quality` (CREATE OR REPLACE):** arsada eksik/tamlık yalnızca sokak, alan, imar durumu üzerinden; bina bayrakları hesaplanmaz. Bina türlerinde davranış aynı (denendi: daire tamlığı 0,800).
- **Denendi (geri alınan işlemde):** geçerli arsa (eksik: sokak, tamlık 0,667, bayrak yok); bina bilgili arsa, imarsız arsa, metin emsal, geçersiz tapu reddedildi. Sonra göç uygulandı.
- **Etki (Hesaplayıcı):** `property_type_code = 'land'` → 422 "Arsa için fiyat önerisi henüz verilemiyor". Web arsada zaten istemiyor.
- **Açıldı (2026-12-16, `20261216170745_activate_land_type`):** web 4364a13 Vercel'de (GitHub durum: "Deployment has completed") ve hesaplayıcı Render'da yayına çıktıktan sonra `is_active = true` yapıldı; sorguyla doğrulandı. Web tür listesini sunucu örneği başına en fazla 1 saat önbellekte tutar.
