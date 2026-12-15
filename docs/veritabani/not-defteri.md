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
