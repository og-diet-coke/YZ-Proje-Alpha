# Web Tasarımcısı Konuşması — Özet

Rol: **Web tasarımcısı** · Başlangıç: 2026-12-03 · Durum: **teknoloji ve barındırma kararlaştırıldı; kod yazılmadı**

## 1. Kullanıcı kararları

| Konu | Karar | Tarih |
|---|---|---|
| Web çatısı | Next.js + TypeScript (Tailwind, shadcn/ui, Recharts, React Hook Form + Zod önerildi) | 2026-12-03 |
| Web barındırma | Vercel Hobby (ücretsiz, ticari olmayan kullanım) | 2026-12-03 |
| Tahmin servisi (Hesaplayıcı) barındırma | **Google Cloud Run** (ücretsiz kota içinde; kredi kartı gerekli) | 2026-12-03 |
| Harcama sınırı | Hedef **1–2 USD/ay**; kullanıcı sanal kartla ek denetim yapacak | 2026-12-03 |
| İlk sürüm kapsamı | **Henüz kararlaştırılmadı** (sonraki adım) | — |

Değerlendirilip seçilmeyenler: Render (ücretsiz ama 15 dk boşta uyur, ~30–60 sn uyanma), Fly.io (Kasım 2026'da yeni ücretsiz plan duyuruldu, limitleri doğrulanmadı), Hugging Face Spaces (limitleri doğrulanmadı), Vite SPA / SvelteKit / Python tabanlı arayüzler.

## 2. Cloud Run harcama koruması (planlanan; henüz kurulmadı)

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

1. İlk sürüm kapsamı (akışlar, ekranlar).
2. GCP hesabı ve bütçe korumasının kurulumu (kullanıcı + rehberlik).
3. `web/` iskeleti.
