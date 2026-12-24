# Web Tasarımcısı Konuşması — Özet

Rol: **Web tasarımcısı** · Başlangıç: 2026-12-03 · Durum: **`web/` iskeleti kuruldu (2026-12-08); gerçek Supabase'e karşı uçtan uca deneme kullanıcıda bekliyor**

## 1. Kullanıcı kararları

| Konu | Karar | Tarih |
|---|---|---|
| Web çatısı | Next.js + TypeScript (Tailwind, shadcn/ui, Recharts, React Hook Form + Zod önerildi) | 2026-12-03 |
| Web barındırma | Vercel Hobby (ücretsiz, ticari olmayan kullanım) | 2026-12-03 |
| Tahmin servisi (Hesaplayıcı) barındırma | ~~Google Cloud Run~~ → **Render ücretsiz** (bkz. aşağı) | 2026-12-03 → 2026-12-08 |
| Harcama sınırı | Hedef **1–2 USD/ay**; kullanıcı sanal kartla ek denetim yapacak | 2026-12-03 |
| **Cloud Run engeli** | Google Cloud, kullanıcının ödeme yöntemi için **1.500 TL tek seferlik ön ödeme** istedi (iade edilebilir). Kullanıcı ödemeyecek → Cloud Run **askıda**; **karar: Render ücretsiz katman** (kartsız; 15 dk boşta uyur, ilk istek ~30–60 sn → arayüzde "Hesaplayıcı hazırlanıyor…" durumu) | 2026-12-08 |
| İlk sürüm kapsamı | Bkz. bölüm 1.1 | 2026-12-03 |

### 1.1 İlk sürüm kapsamı (kullanıcı tanımı)

**Uygulamanın konumu:** Emlak ofisinin sunduğu bir uygulama; birincil kullanıcı **ev sahibi**, ikincil kullanıcı **ev arayan**. "Danışman tarafı" ayrı bir panel değil, **tahmini fiyatı üreten taraftır** (Hesaplayıcı). İlk sürümde ayrı danışman akışı yok.

**Ev sahibi akışı (ilk sürüm):**
1. Kayıt olur (e-posta, telefon, şifre) ve giriş yapar.
2. Satmak **veya kiralamak** istediği gayrimenkulün bilgilerini girer → **gayrimenkul kaydı** oluşur.
3. Girilen bilgilerle Hesaplayıcı çalışır.
4. Uygun **satış/kira fiyat aralığı** ev sahibine gösterilir (aralık, güven, özellik katkıları).

**Konum verisi:** 81 il + ilçe + mahalle verisini **Veri tabanı geliştiricisi** internetteki kaynaklardan bulup DB'ye yükler; web bu sabit tablolardan okur (serbest metin yok).

**Kullanıcı verisi (DB'de tutulacak):** giriş için e-posta, telefon, şifre; girilen gayrimenkul bilgileri; verilen tahminlerin kaydı; ileride oluşturulacak ilanlar.

### 1.2 Geliştirme notu (ilk sürümde YOK — ilan aşaması)

- Ev sahibi önerilen fiyatı **kabul ederse** ilanı sıralamada / önerilerde **daha üstte**; kabul etmeyip **daha yüksek** fiyat belirlerse **daha aşağıda** yer alır.
- Bu durum fiyat belirlendiği **anda ekranda uyarıyla** ev sahibine bildirilir (ör. "Önerilen aralığın üzerindeki fiyatlar aramalarda daha alt sıralarda gösterilir.").
- Gerekecekler: ilanda `önerilen aralık ↔ istenen fiyat` ilişkisini tutan alan(lar), sıralama puanı, ev arayan için ilan listeleme ekranı.

### 1.3 Önceki kararlarla çelişki: kiralık (çözüldü)

- **Kiralık:** Daha önce "kiralık şimdilik kapsam dışı" kararı verilmişti (Hesaplayıcı ve DB belgeleri). Yeni tanımda ev sahibi kiralık için de fiyat aralığı alır. Şema destekliyor (`listing_type`, `model_versions.listing_type`) ama **kiralık model yok** ve kiralık eğitim verisi yok.
- **Güncelleme (2026-12-21):** kiralık öneri eklendi (TCMB kira/fiyat oranıyla; bkz. bölüm 5 sonu).
- **Karar (2026-12-03):** İlk sürümde **yalnızca satış**. Formda "Kiralık" seçeneği görünür ama "yakında" olarak pasif; kayıt yapısı ve akış kiralığa hazır kurulur, kira modeli gelince açılır.

Değerlendirilip seçilmeyenler: Render (ücretsiz ama 15 dk boşta uyur, ~30–60 sn uyanma), Fly.io (Kasım 2026'da yeni ücretsiz plan duyuruldu, limitleri doğrulanmadı), Hugging Face Spaces (limitleri doğrulanmadı), Vite SPA / SvelteKit / Python tabanlı arayüzler.

## 2. Cloud Run harcama koruması (İPTAL — Cloud Run kullanılmıyor; kayıt için tutuldu)

Google Cloud **bütçe uyarıları harcamayı durdurmaz**, yalnızca bildirir; faturalama verisi birkaç saat gecikmeli gelir. Bu yüzden katmanlı koruma planlandı:

1. Ayrı bir GCP projesi (yalnızca bu servis için).
2. Bölge: Tier 1 (ör. `europe-west1`) — tam ücretsiz kota.
3. Cloud Run: `min-instances=0`, düşük `max-instances` (1–2), istek bazlı CPU faturalaması, küçük bellek.
4. Bütçe: 1 USD, %50/%90/%100 e-posta uyarıları.
5. Otomatik durdurma: bütçe → Pub/Sub → küçük bir fonksiyon, eşik aşılınca projenin faturalamasını kapatır (Google'ın belgelediği yöntem). Gecikme nedeniyle eşik biraz aşılabilir.
6. Sanal kart limiti: son güvence; reddedilen ödeme borcu silmez, hesabı askıya aldırır.

Hesap/kart kurulumu kullanıcı tarafından yapılır; anahtar, proje kimliği ve hesap bilgisi **depoya konmaz**.

## 3. Diğer rollere etkisi

- **Hesaplayıcı:** Servis Cloud Run'da konteyner olarak çalışacak → Dockerfile, `PORT` ortam değişkeni, sırların Secret Manager/ortam değişkeniyle verilmesi, soğuk başlangıçta modelin Storage'dan yüklenmesi. (Hesaplayıcı belgelerine dokunulmadı; bu not oradan okunmalı.)
- **Web:** Taban URL yapılandırılabilir; soğuk başlangıç için kısa yükleme durumu.

## 4. Açık maddeler

1. ~~GCP hesabı ve bütçe korumasının kurulumu~~ — iptal (Render).
2. ~~`web/` iskeleti~~ — kuruldu, bkz. bölüm 5.
3. Gerçek Supabase projesine karşı uçtan uca deneme (kullanıcı, yerelde): kayıt → e-posta doğrulama → giriş → taşınmaz → tahmin.
4. Yayın: Hesaplayıcı → Render, web → Vercel (ortam değişkenleri, Supabase "Redirect URLs" listesine Vercel adresi).
5. KVKK aydınlatma metni (şu an taslak cümle), şifre sıfırlama, profil düzenleme.
6. Geliştirme notu 1.2 (ilan sıralaması) — ilan aşamasında.

## 5. `web/` iskeleti (2026-12-08)

Ayrıntı: [`web/README.md`](../../web/README.md).

| Konu | Uygulanan | Not |
|---|---|---|
| Sürümler | Next.js 16.5.1, React 19.3, TypeScript 5.9, Tailwind 4.3, `@supabase/ssr` 0.12.7, zod 4 | Next 16'da `middleware.ts` yerine `proxy.ts` |
| Önerilenden farklı | shadcn/ui, Recharts, React Hook Form **eklenmedi** | İlk sürüm için gereksiz bağımlılık; katkı çubukları düz CSS, formlar sunucu eylemi + zod |
| Kimlik | Supabase Auth e-posta + şifre; oturum çerezde; sayfalar `getUser()` ile doğrular | Doğrulama bağlantısı `/auth/confirm` (PKCE `code` ve `token_hash` ikisi de destekli) |
| Telefon | `signUp` meta verisine yazılır; ilk panel açılışında `profiles.phone`'a aktarılır | DB rolünün 1.2 sorusuna web'in cevabı |
| Satış/kira amacı | `properties.attributes.listing_intent = "sale"` | Şemada ayrı alan yok; DB rolüne öneri olarak iletildi |
| Hesaplayıcı çağrısı | Sunucu eylemi → `POST /v1/predict {property_id}` + kullanıcının JWT'si | Tarayıcı servisi doğrudan çağırmaz → CORS gerekmez |
| Render uykusu | Sayfa açılınca `/api/isit` ile uyandırma; 6 sn sonra "Hesaplayıcı hazırlanıyor…" metni; 75 sn zaman aşımı; uyanma hatasında bir kez kendiliğinden yeniden deneme | |
| Ekran | Ana öğe aralık; orta değer ikincil; katkılar ortası sıfır çubuklar ("tahmin edildi" etiketi); uyarılar Türkçe; düşük güven etiketi; KFE notu | Hesaplayıcı talimatları 2.2.1 |
| Güvenlik | Gizli anahtar web'de yok; `sonra=` yönlendirmesi yalnızca site içi yol; `/api/isit` oturum ister; Supabase hata metinleri kullanıcıya genel Türkçe mesajla | |

**Denendi (geliştirme ortamında):** `npm run lint` (tip denetimi) temiz; `npm test` 9/9; `npm run build` başarılı; `next start` ile sayfalar 200, korumalı sayfalar girişe 307, `/api/isit` oturumsuz 401, olmayan sayfa 404, `//kotu.com` yönlendirmesi engelli; kayıt formu doğrulama hataları ve tahmin ekranı örnek veriyle ekran görüntüsünden kontrol edildi.

**Denenmedi / varsayıldı:** Geliştirme ortamı Supabase'e ağ erişimi olmadığı için gerçek kayıt, giriş, e-posta doğrulama, taşınmaz kaydı ve uçtan uca tahmin **denenmedi**. `property_types`, `v_neighborhoods_full`, `predictions` sorguları migration'lardaki şemaya göre yazıldı.

### 5.1 2026-12-13 — İlk uçtan uca deneme (kullanıcının makinesinde) ve düzeltmeler

**Denendi (kullanıcı):** kayıt → e-posta doğrulama → giriş → taşınmaz (Daire, Bostanlı / Karşıyaka / İzmir, 120 m² brüt, 10 yaş) → Render yerine yerel Hesaplayıcı → **₺4,99 Mn – ₺12,76 Mn**, orta değer ₺7.980.405; tahmin DB'ye kaydedildi ve "Önceki öneriler"de göründü. Model `price_sale@0.1.1` (İzmir dosyasından yayımlandı).

Ekran görüntüsünden çıkan düzeltmeler:
- Katkı satırlarında ham kodlar (`neighborhood_id`, `apartment`) → okunur metin (`src/lib/katki-metni.ts`): konum, model mahalleyi tanımıyorsa "Karşıyaka geneli"; tür "Daire"; alan "120 m²", yaş "10 yıl", kat "Zemin kat / Bodrum (−1) / 3. kat".
- "Eksik" listesinde formda sorulmayan `street` gösterilmiyor.
- Otomatik hesaplamadan sonra adresten `?yeni=1` kaldırılıyor → sayfa yenilenince tahmin tekrar istenmiyor (gereksiz kayıt oluşmuyor), "hesaplanıyor" bildirimi kayboluyor.
- Geliştirme modunda görülen hydration uyarısı: bir tarayıcı eklentisi `<body>`'ye `vc-init` sınıfı ekliyordu (uygulama hatası değil) → `<body suppressHydrationWarning>`.

### 5.2 2026-12-13 — Yayın öncesi üç eksik (kullanıcı kararı: önce `main`'e birleştir → eksikler → yayın → geri bildirim; tasarım en sona)

- `main` = `claude/happy-bell-vb3u4l` (ileri sarma, çakışma yok). Yayın dalı `main` olacak.
- **E-posta:** Supabase belgesi (Send emails with custom SMTP): özel SMTP yoksa e-posta **yalnızca proje ekibindeki adreslere** gider, diğerleri `Email address not authorized` alır; saatlik sınır düşük. → Gerçek kullanıcı için özel SMTP **zorunlu** (kayıt onayı ve şifre yenileme). Web bu hatayı Türkçe gösteriyor. Türkçe şablonlar: `docs/web/eposta-sablonlari/`. SMTP seçimi kullanıcıda (öneri: projeye özel yeni bir Gmail hesabı + uygulama şifresi; ücretsiz, günde ~500 e-posta, alan adı gerekmez).
- **Şifre sıfırlama:** `/sifremi-unuttum` → e-posta → `/auth/confirm?sonra=/sifre-yenile` → yeni şifre. Hesap var/yok bilgisi sızdırılmaz. Bağlantı, isteğin yapıldığı tarayıcıda açılmalı (PKCE).
- **KVKK:** `/kvkk` aydınlatma metni (md. 10 başlıkları: veri sorumlusu, veriler, amaçlar, hukuki sebep, aktarım/yurt dışı, saklama, md. 11 hakları). Veri sorumlusu adı/e-postası ortam değişkeninden (depo herkese açık). Kayıtta: aydınlatma onayı (zorunlu) + model geliştirme için **isteğe bağlı açık rıza**; ikisi de sürüm ve zamanla `user_metadata`'ya yazılıyor.
- **Varsayıldı / hukuki not:** Metin ders projesi taslağıdır. Yurt dışı aktarım (KVKK md. 9, 2024 değişikliği) ve VERBİS gibi konular ticari kullanımda avukat incelemesi gerektirir.
- **Denendi:** testler 11/11, tip denetimi, derleme; `/kvkk`, `/sifremi-unuttum`, `/sifre-yenile` 200; ekran görüntüleri. **Denenmedi:** gerçek sıfırlama e-postası (SMTP kurulunca kullanıcıda).

### 5.3 2026-12-14 — Kullanıcı testi: şifre yenileme e-postası geldi (Gmail SMTP); geri bildirim

- Kullanıcı isteği: sitede görünen "Alpha sürüm — ders projesi" ifadeleri (alt bilgi, KVKK sayfası, ana sayfa) kaldırıldı; tahmin uyarısı korundu.
- Supabase, Gmail SMTP için "kişisel e-posta sağlayıcısı, teslim edilebilirlik etkilenebilir" uyarısı verdi → alpha hacminde kabul; sorun olursa Brevo (ücretsiz, günde 300), ileride alan adı + Resend.
- Konu satırına şablondaki açıklama ("Konu (Subject): …") kopyalanmıştı → açıklama şablondan çıkarıldı, ayrı `eposta-sablonlari/README.md` tablosu. "ders projesi (alpha sürüm)" e-postalardan kaldırıldı (kullanıcı isteği); başlığa yazı tipi eklendi (istemci eş aralıklı gösteriyordu).
- **Kullanıcı isteği (güvenlik):** şifre yenilendikten sonra otomatik giriş olmasın → yeni şifre kaydedilince `signOut({ scope: "global" })` (tüm cihazlar) + `/giris?sifre=yenilendi`. Ek olarak bağlantıyla açılan oturum `alpha_sifre_yenileme` (httpOnly, 1 saat) çereziyle işaretlenir; `proxy.ts` bu çerez varken yalnızca `/sifre-yenile`, `/auth/*`, `/kvkk` yollarına izin verir; "Vazgeç" oturumu kapatır. Supabase'in bağlantı tıklanınca oturum açması kaldırılamaz (yeni şifreyi kaydetmek için gerekli); bu yüzden kısıt web tarafında.
- **Denendi:** testler 12/12, tip denetimi, derleme. **Denenmedi:** gerçek akış (kullanıcıda).

### 5.4 2026-12-14 — Kullanıcı geri bildirimi: şifreyi göster, ayrıntılı öneri geçmişi, taşınmaz adı

- **Şifreyi göster:** giriş, kayıt ve şifre yenileme alanlarında göz simgesi (`SifreGirdisi`; `aria-pressed`, "Şifreyi göster/gizle").
- **Önceki öneriler ayrıntılı:** taşınmaz sayfası açılınca en son öneri **ilk gösterimdeki ayrıntılarıyla** (aralık, orta değer, "Fiyatı ne etkiledi?", uyarılar) gösterilir. Kaynak DB: `predictions` + `prediction_contributions` (`lib/tahmin-kaydi.ts` → aynı `TahminGorunumu`). Sağdaki "Öneri geçmişi" listesindeki her satır tıklanabilir (`?tahmin=<kimlik>`); satırda tarih, aralık, bir öncekine göre orta değer değişimi, model değiştiyse "Fiyat modeli güncellendi". Eski öneriye bakarken "Son öneriye dön" uyarısı.
  - Eski model sürümünün adı okunamaz (`model_versions` RLS yalnızca aktif sürümü gösterir) → "önceki model sürümü" yazılır.
- **Yeniden öneri:** "Aynı bilgilerle yeniden öner" düğmesi. Hesaplayıcı, **bilgiler ve model değişmediyse yeni kayıt açmaz**, son öneriyi döndürür (`reused: true`) → "değişmedi, yeni kayıt oluşturulmadı" notu (`?ayni=1`). Yeni kayıt açıldıysa "Yeni fiyat önerisi kaydedildi; orta değer bir öncekine göre ±%x" (`?kaydedildi=1`).
  - **Karar:** tekrar önleme Hesaplayıcı'da (model kimliğini ve girdi anlık görüntüsünü yalnızca o bilir); web yalnızca notu gösterir. Taşınmaz bilgisi düzenleme henüz yok → şu an yeni öneri pratikte yalnızca model güncellenince oluşur.
- **Liste kartı:** her taşınmaz için **tek kart** (yeniden öneriler yeni kart açmaz). Kartta: ad, tür · mahalle · ilçe/il, özellik özeti ("100 m² brüt · 93 m² net · 30 yaşında · 2. kat / 6 katlı"), son öneri, "N öneri · önceki: … (±%x)", eklenme tarihi.
- **Taşınmaz adı:** formda isteğe bağlı "Taşınmaza bir ad verin" (≤80 karakter); sayfada "Ad ver / Adı değiştir" (boş kaydedilirse ad kalkar). Ad yoksa başlık "Mahalle · Tür" (ör. "Alacamescit Mahallesi · Daire") + altında özellik özeti. DB: `properties.title` (veri tabanı rolü, migration `20261214222659`).
- **Hata (bulundu, düzeltildi):** kayıtlı öneri artık sunucuda çiziliyor → `Intl` "compact" biçimi Node'da "₺3,20 Mn", tarayıcıda "₺3,2 Mn" verdi (hidrasyon uyuşmazlığı). `formatTLKisa` elle kısaltıyor (B / Mn / Mr); tarihler sunucuda biçimlenip istemci bileşenine metin olarak geçiyor.
- **Denendi:** testler 14/14 (+ biçim testleri), tip denetimi, derleme; sahte veriyle geçici önizleme sayfasında 1280 px ve 390 px ekran görüntüleri (kart, başlık düzenleme, geçmiş, şifre göster); önizleme sayfası silindi. **Denenmedi:** gerçek Supabase'e karşı (kullanıcıda).

### 5.5 2026-12-15 — Yayın sonrası: hız, bilgi düzenleme, hesap silme, geri bildirim anketi

Yayın (Render + Vercel, Singapur) kullanıcı tarafından yapıldı; kayıt, şifre yenileme ve telefon arayüzü yayında denendi (çalışıyor). Kullanıcı kararı: önce hız, ardından taşınmaz bilgisi düzenleme ve hesap silme; sonra site arkadaşlara açılacak. Kullanıcı önerisi: isteğe bağlı geri bildirim anketi.

- **Hız (ölçülmedi, gidiş-dönüş sayısı azaltıldı):**
  - Oturum: `getUser()` (her sayfada Auth sunucusuna istek; proxy + sayfa = 2 kez) → `getClaims()` (imza JWKS ile yerelde doğrulanır; proje simetrik anahtar kullanıyorsa kütüphane kendiliğinden `getUser()`'a döner). Asıl yetki RLS'te değişmedi.
  - Taşınmaz sayfası: 4 ardışık sorgu → 2 tur (taşınmaz + geçmiş tek sorguda gömülü; konum + seçili önerinin ayrıntısı/katkılar/model tek sorguda, paralel).
  - Panel: taşınmazlar + son iki öneri + öneri sayısı tek sorguda (`predictions(count)`); telefon aktarımı paralel.
  - Türler ve konum adları herkese açık veri → oturumsuz istemciyle okunup sunucu belleğinde 1 saat tutulur (`lib/supabase/genel.ts`).
  - `loading.tsx` iskeletleri (panel, taşınmaz): tıklayınca boş ekran yerine anında yer tutucu.
  - **Varsayıldı:** gömülü sorgular (`son:predictions(...)`, `toplam:predictions(count)`) gerçek Supabase'te denenmedi (bu ortamdan ulaşılamıyor) → kullanıcı yerelde deneyecek, sonra `main`.
  - Sonraya: Hesaplayıcı'da bağlantı havuzu (her tahminde yeni DB bağlantısı açılıyor), Supabase'i Frankfurt'a taşıma.
- **Bilgi düzenleme:** `/tasinmaz/[id]/duzenle` (aynı form, değerler dolu, konum zinciri seçili gelir). Kaydedince sayfa kendiliğinden yeni öneri ister; bilgiler değişmediyse Hesaplayıcı yeni kayıt açmaz. `attributes` içindeki başka anahtarlar korunur.
- **Hesap silme:** `/hesap` (bilgilerim, şifre değiştir, geri bildirim, hesabı sil). Onay: e-postayı yazmak + kutu. DB: `public.delete_own_account()` (veri tabanı rolü). Taşınmazlar, öneriler, geri bildirimler ve hesap kalıcı silinir → KVKK metni (bölüm 6) buna göre güncellendi, sürüm `2026-12-15`.
- **Geri bildirim anketi:** `/geri-bildirim` (11 soru, hepsi isteğe bağlı: memnuniyet, hız, yavaş yerler, fiyat makul mü, açıklama anlaşılır mı, hatalar, istenen özellikler, görünüm özelleştirme, cihaz, diğer). Bağlantılar: panel şeridi, alt bilgi, Hesabım. Yanıtlar `public.feedback` (yalnızca yönetici okur; Supabase → Table Editor → feedback). Soru seti `lib/geri-bildirim.ts` (`FORM_SURUMU`).
- **Yol haritası (kullanıcı fikri, sonraki sürümler):** kiralık fiyat önerisi; ev almak/kiralamak isteyenler için modül (bölgedeki fiyatların değişimi, ilanlara göz atma, ev sahibiyle iletişim → alım/kiralama). Bu, bölüm 1.2'deki ilan aşamasıyla birleşir; mesajlaşma ve iletişim bilgisi paylaşımı KVKK açısından ayrı açık rıza ve kötüye kullanım önlemi gerektirir. Anketteki "istenen özellikler" sorusu önceliği belirlemek için.
- **Denendi:** tip denetimi, testler 16/16 (+ anket doğrulaması), derleme; DB'de (geri alınan işlemle) `delete_own_account` yetkileri (anon çalıştıramaz, authenticated çalıştırır, oturumsuz hata verir), feedback yetkileri (anon ekleyemez, `user_id` istemciden yazılamaz, yönetici olmayan okuyamaz); 390 px ekran görüntüsü (formlar, iskeletler, menü). **Denenmedi:** gerçek silme ve anket gönderimi (kullanıcıda).

### 5.6 2026-12-16 — Arkadaş testleri: sınırlar, konum kilidi, sokak, "Ad Soyad"

- **Geri bildirim (uygulama içi 3 yanıt + kullanıcının notları):** "Ad soyad" küçük harf; 250 yaşında bina ve 1 m²'lik daire girilebiliyor; kayıtlı taşınmazın adresi değiştirilebiliyor; sokak alanı; arsa türü; karanlık mod, yazı boyutu, "retro" (2000'ler başı) görünüm. İstenen özellikler: karşılaştırma, bildirim, kiralık, alıcı modülü.
- **Kalibrasyon canlıda doğrulandı (kullanıcı ekran görüntüsü):** Ankara/Çankaya → TCMB notu + düşük güven, Konum −%18,6.
- **Yapıldı:** `tasinmaz-sema.ts` sınırları (brüt ≥ 25, net ≥ 20, yaş ≤ 100 / tarihi illerde ≤ 150; DB ve Hesaplayıcı ile aynı), düzenlemede konum yalnızca gösterilir (gizli alanlar sunucuda kayıttakiyle değiştirilir), isteğe bağlı "Sokak / cadde" alanı (kapı/daire no istenmez; KVKK metni güncellendi, sürüm 2026-12-16), DB sınır hataları alanlara eşlenir, hesaplayıcı 422'sinde "Bilgileri düzenleyin" bağlantısı, "Ad Soyad".
- **Görünüm (yapıldı):** `/gorunum` sayfası (alt bilgi ve Hesabım'dan bağlantı). Tema: Açık (varsayılan) / Karanlık / Cihaza göre / Retro; yazı boyutu: Normal / Büyük (%112,5) / Çok büyük (%125). Tercih çerezde (`gorunum_tema`, `gorunum_yazi`; 1 yıl, kişisel veri değil) → `layout.tsx` `<html data-tema data-yazi>`'yı sunucuda yazar, yanıp sönme yok; seçim anında uygulanır. Uygulama: Tailwind 4 renk değişkenleri (`--color-stone-*`, `marka`, `rose`…) temaya göre yeniden tanımlanır → bileşenlerde renk sınıfı değişmedi; yalnızca `bg-white` → `bg-yuzey`, beyaz yazı → `text-marka-ust`, hesap silme düğmesi → `.dugme-tehlike`. Retro: Verdana, gri-bej desenli zemin, kabartmalı kutular, mavi geçişli başlık, altı çizili mavi bağlantılar, "1024×768" notu. **Denendi:** yerel üretim derlemesi + Playwright (açık/karanlık/retro, cihaz karanlıkken "Cihaza göre", tıklayınca anında değişim ve çerez). **Denenmedi:** giriş gerektiren sayfalar (taşınmaz, öneri) karanlık/retroda — yerelde Supabase oturumu yok.
- Ana sayfa notu: diğer illerde fiyat düzeyinin TCMB il ortalamasına göre ayarlandığı ve kaynak (TCMB EVDS) eklendi.
- **Yeni temalar: Soft club, Y2K, Mavi çember, Piksel haber, Sörf istasyonu (yapıldı):** Kullanıcı isteği (Gen X soft club ve Y2K fütürizmi estetikleri). *Soft club*: buzlu cam kartlar (`backdrop-filter`), açık gök mavisi/gümüş zemin ve yumuşak "damla"lar, parlak hap düğmeler, küçük harfli menü; yazı tipleri Michroma (logo, h1) + Manrope. *Y2K*: koyu ızgaralı zemin, camgöbeği/eflatun ışıltı, krom düğmeler, yanardöner h1, gradyan kenarlı kartlar; Audiowide + Exo 2. Yazı tipleri `next/font/google` ile, `preload: false` → yalnızca o temayı seçen tarayıcı indirir; hepsi Türkçe karakterli (`latin-ext`). Tema seçicide her temanın yanında 3 renkli küçük önizleme. **Denendi:** üretim derlemesi + Playwright ekran görüntüleri (görünüm, kayıt, ana sayfa; fontların yüklendiği doğrulandı). **Denenmedi:** giriş gerektiren sayfalar bu temalarda. Ardından kullanıcının gönderdiği 2002 ekran görüntülerinden (Web Design Museum galerisi; site bu ortamın ağ izni dışında) **esinlenen** üç tema — logo/marka/görsel kopyalanmadı, adlar genel:
  - *Mavi çember* (Low Culture esinli): düz `#99ccff` zemin, ana alanı çevreleyen ince beyaz çerçeve, SVG ile el çizimi halkalar (dar ekranda sayfanın altına küçülür), aralıklı büyük harfler, kahverengi-turuncu etiketler; Barlow. Özgündeki beyaz-üstüne-açık-mavi gövde metni okunmadığı için gövde metni koyu lacivert (bilinçli sapma).
  - *Piksel haber* (Wired News esinli): sol kenarda camgöbeği/siyah şerit, ızgaralı siyah üst bant + sarı alt çizgi, sarı kutulu piksel logo, hap biçimli menü, kart başlıklarında camgöbeği şerit, kesik çizgili kutular, mavi kalın altı çizili bağlantılar; Silkscreen + Verdana.
  - *Sörf istasyonu* (Surfstation esinli): CSS ile turkuaz üçgen desen, koyu lacivert üst bant ve iki satırlı logo, desen üstünde beyaz ana pano, kırmızı başlık bandı (Fraunces SOFT), "›" işaretli noktalı pano başlıkları, kırmızı bağlantılar.
  **Denendi:** üretim derlemesi; Playwright masaüstü (görünüm, kayıt, ana sayfa) ve iPhone 13 boyutu (yatay taşma 0 px); fontların yalnızca seçili temada yüklendiği. **Düzeltildi:** Sörf'te ana sayfa başlığındaki vurgulu kısım kırmızı üstüne kırmızı kalıyordu.
  - **Hata (kullanıcı, canlı, Windows/Chrome):** Piksel haber başlıklarında İ, Ğ, Ş başka yazı tipiyle, büyük ve kaymış çıkıyordu. Neden: Silkscreen'in `latin-ext` dosyasında bile İ Ğ Ş ı ğ ş **yok** — Google Fonts'taki alt küme adı Türkçe kapsamını garanti etmiyor. Çözüm: Tiny5 (benzer piksel görünüm, Türkçe tam). Kullanılan diğer tüm tema yazı tipleri (Michroma, Manrope, Audiowide, Exo 2, Barlow, Fraunces) woff2 dosyalarının karakter tablosu okunarak kontrol edildi: tam. **Ders:** yeni yazı tipi eklerken `İĞŞığşÇÖÜçöü` karakterlerini dosyanın cmap'inde doğrula.
- **Arsa (yapıldı, 2026-12-16'da açıldı):** formda tür "Arsa" seçilince bina alanları gizlenir; "Arsa alanı (m²)", imar durumu (zorunlu; tarla, bağ/bahçe, zeytinlik dahil), emsal/KAKS, yola cephe, tapu türü sorulur (`src/lib/arsa.ts`). Kayıt sayfasında öneri paneli yerine "arsa için öneri henüz yok" açıklaması; kart ve özet satırı arsaya göre. Tür değiştirilirse eski arsa anahtarları `attributes`'tan silinir. Testler 23/23. Web yayımlandıktan sonra tür DB'de açıldı (`…_activate_land_type`). **Denendi (kullanıcı, canlı):** arsa kaydı (Adana/Ceyhan, 2.000 m², tarla, müstakil tapu) → kayıt sayfası, özet satırı ve "öneri henüz yok" kartı doğru; aynı turda müstakil ev önerisi (Balıkesir/Havran) TCMB uyarısıyla çalıştı.
- **Kiralık (yapıldı, 2026-12-21):** kullanıcı isteği "Kiralık modülüne başla". Formda "Satmak / Kiraya vermek" seçimi (`attributes.listing_intent`); "Kiraya vermek" yalnızca DB'de etkin kira modeli (`model_versions`, `listing_type = 'rent'`) varsa açılır (`kiraModeliVar`), yoksa "yakında" olarak pasif — elle bayrak gerekmez. Daha önce kiralık kaydedilmiş taşınmazda seçim açık kalır. Kira önerisi ekranı: "Önerilen aylık kira aralığı", tam TL + "/ ay", "Kirayı ne etkiledi?", TCMB kaynak notu ve `rent_from_sale_ratio` uyarısı. Öneri geçmişinde satılık↔kiralık arası % değişim gösterilmez ("Satılıktan kiralığa geçildi"). Ana sayfa notu kira modeli varsa yöntemi anlatır. Kira modeli yokken kiralık taşınmazda "kira modeli henüz yayımlanmadı" açıklaması. Yardımcılar: `src/lib/kiralik.ts`. **Denendi:** testler 24/24, tsc, üretim derlemesi; sahte verili geçici önizleme sayfasıyla Playwright ekran görüntüsü (öneri, geçmiş, form) — sayfa sonra silindi. Kira modeli 2026-12-24'te etkinleşti → seçenek canlıda açık olmalı. **Denenmedi:** gerçek oturumla canlı kira önerisi.
- **Hata bildirimi (kullanıcı, 2026-12-24): "Yeni hesap açtım, e-posta gelmiyor (spamda da yok)."** Supabase günlüğü: `/signup` 200, 8,8 ms (SMTP gönderimi olsaydı saniyeler sürerdi); `auth.users`'ta o anda yeni satır **yok** → adres zaten kayıtlı ve onaylıydı. Supabase bu durumda hesabın varlığını gizlemek için başarılı döner ve e-posta göndermez. **Düzeltme:** kayıt sonrası ekranda "bu adresle daha önce hesap açılmış olabilir: giriş yapın ya da şifrenizi sıfırlayın" yönlendirmesi; hesabın var olduğu açıkça söylenmiyor (şifre sıfırlamadaki ilkeyle aynı). **Denendi:** tsc, testler 29/29. **Varsayıldı:** kullanıcının denediği adres kayıtlı olandı (günlükte e-posta adresi okunmadı).
- **Kira önerisi canlıda denendi (kullanıcı, 2026-12-24):** Bursa/Mudanya, 100 m² daire → 9.490–35.912 TL/ay, orta 18.461 TL (yıllık getiri %6,2 = Bursa TCMB oranı; katkılar toplamı tutuyor). İki ifade düzeltildi: (1) baz değer "bölgedeki tipik ev" değil, **modelin İzmir eğitim verisindeki tipik ev**; İzmir dışında il farkının "Konum" satırında olduğu yazılıyor (yalnızca `regional_price_level` uyarısı varsa). (2) Kirada "benzer evlerin %80'i bu aralıkta" yerine "aralık %80 güven düzeyiyle hesaplandı; gerçek kiralarla henüz doğrulanmadı" — kiralık ilan olmadığından kapsama oranı ölçülemedi. **Denendi:** tsc, testler 29/29, üretim derlemesi.
- **Robot doğrulaması (CAPTCHA, 2026-12-24):** sızdırılmış şifre koruması ücretsiz planda açılamadı (kullanıcı, panel); kullanıcı CAPTCHA açabileceğini söyledi. **Uyarı:** Supabase'de CAPTCHA web hazır olmadan açılırsa jetonsuz bütün kayıt/giriş/sıfırlama istekleri reddedilir → önce web. Sağlayıcı **Cloudflare Turnstile** (Supabase'in desteklediği ikisinden biri; ücretsiz, çoğunlukla bulmacasız, Türkçe). `src/components/Captcha.tsx` (açık render, `language: "tr"`, `theme: "auto"`, `size: "flexible"`; sunucu eyleminden yanıt gelince sıfırlanır — jeton tek kullanımlık), `src/lib/captcha.ts` (`cf-turnstile-response` → `captchaToken`; boşsa gönderilmez). `signInWithPassword`, `signUp`, `resetPasswordForEmail` jetonu iletir; `captcha_failed` Türkçe mesaja çevrilir, sıfırlamada "gönderildi" yalanı söylenmez. `NEXT_PUBLIC_TURNSTILE_SITE_KEY` yoksa kutucuk çıkmaz (CAPTCHA kapalıyken site aynen çalışır). KVKK aktarım bölümüne Cloudflare Turnstile eklendi, sürüm 2026-12-24. **Denendi:** tsc, testler 30/30, üretim derlemesi; Cloudflare'in herkese açık test anahtarıyla derleyip betiği taklit eden Playwright denemesi: üç formda kutucuk form içinde, POST'ta jeton var, hata dönünce sıfırlanıyor. **Denenmedi:** gerçek Turnstile betiği (challenges.cloudflare.com bu ortamın ağ izninde yok) ve Supabase'in jetonu doğrulaması — canlıda kullanıcı deneyecek.
  - **Canlıda etkin (kullanıcı, 2026-12-24):** Cloudflare widget, Vercel `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Vercel `NEXT_PUBLIC_` değişkenini "secret" yapmaya izin vermiyor; anahtar zaten herkese açık), Supabase CAPTCHA açıldı; kutucuk görünüyor, giriş çalışıyor (kullanıcı denedi).
