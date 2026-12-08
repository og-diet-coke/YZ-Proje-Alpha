# Web Tasarımcısı Konuşması — Özet

Rol: **Web tasarımcısı** · Başlangıç: 2026-12-03 · Durum: **teknoloji, barındırma ve ilk sürüm kapsamı kararlaştırıldı; kod yazılmadı**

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

1. GCP hesabı ve bütçe korumasının kurulumu (kullanıcı + rehberlik).
2. `web/` iskeleti.
