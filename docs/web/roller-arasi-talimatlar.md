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
- KVKK: kişisel veri alanları için aydınlatma metni gerekecek (web gösterir); saklama süresi kararı açık.

### 1.3 Gayrimenkul kaydı ve tahmin geçmişi
- Ev sahibinin girdiği gayrimenkul `properties` kaydı olarak (sahibi = kullanıcı) saklanır; ev sahibi yalnızca **kendi** kayıtlarını görür/düzenler (RLS).
- Gayrimenkul için amaç bilgisi (satış / kira) tutulmalı — ilan oluşturulmadan da. Şemada bunun yeri yoksa öneri bekleniyor.
- Verilen her tahmin `predictions` tablosunda kullanıcıya ve gayrimenkule bağlı kaydedilir; ev sahibi geçmiş tahminlerini görebilmeli.
- Taşınmaz + ilk tahmin isteğinin tek adımda yazımı için RPC gerekebilir (Genel talimatlarda da geçiyor).

### 1.4 İleriye dönük (ilk sürümde değil)
- İlanda "önerilen aralık kabul edildi mi / istenen fiyat aralığın ne kadar üstünde" bilgisi ve buna göre sıralama puanı — bkz. `konusma-ozeti.md` bölüm 1.2.

## 2. Hesaplayıcıya

- **Barındırma:** Render ücretsiz (kullanıcı kararı, 2026-12-08; Cloud Run ön ödeme istediği için bırakıldı). Dockerfile, `PORT`, sırlar Render ortam değişkenleriyle.
- **Tahmin kaydı:** İlk sürüm akışı gayrimenkul kaydından tahmin ister → `property_id` ile tahmin + `write_prediction` bağlantısı + Supabase JWT doğrulaması **ilk sürüm için gerekli** (şu an `501`).
- **Kiralık:** Kullanıcının yeni tanımı kira fiyat aralığını da içeriyor; **karar: ilk sürümde yalnızca satış**; kira modeli sonraki sürümde (bkz. `konusma-ozeti.md` 1.3).
- Yanıtta **fiyat aralığı** (alt/üst) ve güven düzeyi zorunlu; ekranın ana öğesi aralık.
