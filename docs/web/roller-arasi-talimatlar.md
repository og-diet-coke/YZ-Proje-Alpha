# Web Tasarımcısı → Diğer Roller: Talimatlar ve İstekler

Kaynak: web tasarımcısı konuşması · Tarih: 2026-12-03 · Ayrıntı: [`konusma-ozeti.md`](konusma-ozeti.md)

Bu belge diğer rollerin dosyalarını değiştirmez; istekler burada toplanır, ilgili rol kendi belgesine işler.

---

## 1. Veri tabanı geliştiricisine

### 1.1 Konum verisi (öncelikli — web konum seçicinin ilk bağımlılığı) — **yüklendi 2026-12-08** (81 il · 973 ilçe · 73.299 mahalle/köy)
- **81 il + tüm ilçeler + tüm mahalleler** internetteki güvenilir kaynaklardan bulunup `provinces` / `districts` / `neighborhoods` tablolarına yüklensin. Sokak şimdilik zorunlu değil.
- Kaynak ve lisansı `docs/veritabani/` altında belirtilsin (resmî kaynak tercih edilir); yükleme tekrar çalıştırılabilir (idempotent) bir betikle yapılsın.
- Web bu tablolardan **yalnızca okur** (sabit veri); il → ilçe → mahalle zincirli seçim için `province_id` / `district_id` süzmesi yeterli.

### 1.2 Kullanıcı hesapları
- **Şifre DB tablolarında tutulmaz.** Kayıt/giriş Supabase Auth ile yapılır (e-posta + şifre); şifre `auth.users` içinde Supabase tarafından özetlenmiş (hash) saklanır.
- **E-posta** `auth.users`'ta; **telefon** `profiles.phone`'da (alan mevcut). Telefonla giriş/SMS doğrulaması ilk sürümde yok (SMS sağlayıcısı ücretli).
- Kayıt formundan gelen telefonun `profiles`'a yazılması: kayıt tetikleyicisi `raw_user_meta_data`'dan alabilir veya kullanıcı kendi profilini güncelleyebilir — hangisi seçilirse belgelensin.
  - **Web'in uygulaması (2026-12-08):** telefon `signUp` meta verisine (`phone`) yazılıyor; web ilk panel açılışında `profiles.phone` boşsa oradan güncelliyor (`profiles_update` RLS). Tetikleyici `phone`'u da alırsa web tarafı zararsız biçimde boşa düşer.
- KVKK: kişisel veri alanları için aydınlatma metni gerekecek (web gösterir); saklama süresi kararı açık.

### 1.3 Gayrimenkul kaydı ve tahmin geçmişi
- Ev sahibinin girdiği gayrimenkul `properties` kaydı olarak (sahibi = kullanıcı) saklanır; ev sahibi yalnızca **kendi** kayıtlarını görür/düzenler (RLS).
- Gayrimenkul için amaç bilgisi (satış / kira) tutulmalı — ilan oluşturulmadan da. Şemada bunun yeri yoksa öneri bekleniyor.
  - **Geçici (2026-12-08):** web `properties.attributes.listing_intent` = `"sale"` yazıyor. Ayrı bir sütun (ör. `listing_intent listing_type`) eklenirse web oraya geçer.
- Verilen her tahmin `predictions` tablosunda kullanıcıya ve gayrimenkule bağlı kaydedilir; ev sahibi geçmiş tahminlerini görebilmeli.
- Taşınmaz + ilk tahmin isteğinin tek adımda yazımı için RPC gerekebilir (Genel talimatlarda da geçiyor).
- **Taşınmaz adı (2026-12-14) — yapıldı:** `properties.title` (≤80 karakter, boş olamaz, NULL = ad yok). Web formda ve sayfada yazıyor; eğitim görünümlerinde yok.

### 1.3.1 KVKK için istekler (2026-12-13)
- **Onay kayıtları:** web şimdilik `auth.users.raw_user_meta_data` içine yazıyor: `kvkk_aydinlatma {surum, zaman}`, `model_egitimi_izni {surum, zaman} | null`. Meta veri kullanıcı tarafından değiştirilebilir olduğundan kalıcı kayıt için `profiles`'a sütun (ör. `kvkk_version`, `kvkk_accepted_at`, `training_consent_at`) ve kayıt tetikleyicisinde aktarım önerilir; web yazacak yere geçer.
- **Model eğitimi:** kullanıcı taşınmazları eğitime alınacaksa yalnızca `training_consent_at` dolu olanlar, kimlik bilgisi olmadan.
- **Hesabımı sil:** kullanıcının kendi hesabını silebilmesi için `security definer` bir RPC (yalnızca `auth.uid()` için `auth.users` satırını siler; taşınmazlar `owner_id = null` ile anonim kalır) — web düğmeyi ekler.
  - **Yapıldı (2026-12-15):** `public.delete_own_account()`; karar değişti → taşınmazlar ve tahminler de **silinir** (bkz. `docs/veritabani/not-defteri.md`). Web: `/hesap`.
- **Geri bildirim anketi (2026-12-15) — yapıldı:** `public.feedback` (yalnızca yönetici okur). Web: `/geri-bildirim`.

### 1.4 İleriye dönük (ilk sürümde değil)
- İlanda "önerilen aralık kabul edildi mi / istenen fiyat aralığın ne kadar üstünde" bilgisi ve buna göre sıralama puanı — bkz. `konusma-ozeti.md` bölüm 1.2.

## 2. Hesaplayıcıya

- **Barındırma:** Render ücretsiz (kullanıcı kararı, 2026-12-08; Cloud Run ön ödeme istediği için bırakıldı). Dockerfile, `PORT`, sırlar Render ortam değişkenleriyle.
- **Tahmin kaydı:** İlk sürüm akışı gayrimenkul kaydından tahmin ister → `property_id` ile tahmin + `write_prediction` bağlantısı + Supabase JWT doğrulaması **ilk sürüm için gerekli** — Hesaplayıcı v0.4'te yapıldı; web bu sözleşmeyle bağlandı (2026-12-08).
- **Web servisi sunucudan çağırıyor** (Next.js sunucu eylemi, kullanıcının JWT'siyle) → tarayıcıdan istek yok, `ALPHA_CORS_ORIGINS` gerekmez.
- **Kiralık:** ~~ilk sürümde yalnızca satış~~ → **yapıldı (2026-12-21):** web `listing_intent = "rent"` yazar; Hesaplayıcı buna göre `price_rent` modelini kullanır (yanıtta `rent_from_sale_ratio`, aylık TL). Kira modeli yayımlanınca seçenek kendiliğinden açılır.
- Yanıtta **fiyat aralığı** (alt/üst) ve güven düzeyi zorunlu; ekranın ana öğesi aralık.
- **Yeniden tahmin (2026-12-14) — yapıldı:** bilgiler ve model aynıysa yeni satır yazılmaz, yanıtta `reused: true` ve var olan `prediction_id`; web "değişmedi" notunu gösterir (bkz. `docs/hesaplayici/konusma-ozeti.md` 10.13).
- **Bölgesel fiyat düzeyi (2026-12-15) — Hesaplayıcı tarafı yapıldı, model yayını kullanıcıda:** İzmir dışı ilçelerde yanıta yeni uyarı kodu `regional_price_level` eklenir (TCMB il/bölge m² fiyatıyla düzey ayarı). Web `UYARI_METNI`'ne metni eklendi; `unseen_district` de gelmeye devam ettiği için "düşük güven" etiketi sürer (bkz. `docs/hesaplayici/konusma-ozeti.md` 10.14).
