# Ara verme (hiatus) ve geri dönüş kılavuzu

**Durum:** ⏸️ Proje 2027-01-01'den itibaren **ara verdi**. Ders teslimi tamamlandı ve geçti; geliştirmeye ileride devam edilecek.
Bu belge, ara süresince hiçbir hizmetin para ya da kredi harcamaması için yapılanları ve projenin nasıl yeniden açılacağını anlatır.

## 1. Envanter (2027-01-01'de denetlendi)

| Hizmet | Ne için | Plan | Para çıkarır mı? | Ara süresince durum |
|---|---|---|---|---|
| **Vercel** (ekip "BUÜ") | Web sitesi (`alpha-emlak.vercel.app`) | Hobby (ücretsiz) | Hayır, kart tanımlı değil | Açık; ziyaret yoksa kaynak harcamaz |
| **Render** (`alpha-hesaplayici`) | Fiyat hesaplama servisi | Free | Hayır | **Askıya alındı** (2027-01-01, kullanıcı onayıyla); ayarlar, ortam değişkenleri ve anahtarlar korunuyor |
| **GitHub Actions** (`hesaplayici-uyanik.yml`) | Render'ı 10 dk'da bir uyandırma | Herkese açık depo, ücretsiz | Hayır | **Donduruldu:** zamanlama kapalı, yalnızca elle çalıştırılabilir |
| **Supabase** (kuruluş "BUÜ AI") | Veri tabanı, giriş, model dosyaları | Free | Hayır | Açık; 7 gün etkinlik olmazsa Supabase **kendiliğinden duraklatır** (aşağıya bakın) |
| **Cloudflare Turnstile** | Robot doğrulaması | Ücretsiz | Hayır | Açık; yalnızca form açılınca çalışır |
| **Frankfurter** (ECB kurları) | Döviz sayfası | Ücretsiz, anahtarsız | Hayır | Açık; sunucuda 1 saat önbellek |
| **Gmail SMTP** | Kayıt ve şifre e-postaları | Ücretsiz | Hayır | Açık; yalnızca kayıt/şifre sıfırlamada kullanılır |
| **TCMB EVDS** | İl fiyat ve kira oranları | Ücretsiz (anahtar kullanıcının bilgisayarında) | Hayır | Yalnızca elle çalıştırılan betikler |
| **Yapay zekâ API'leri** | — | — | — | **Yok.** Uygulama hiçbir dil modeli API'si çağırmıyor (kodda arandı) |
| **Claude Code zamanlanmış görevleri** | — | — | — | **Yok** (listelendi, boş) |
| **Google Cloud** | Cloud Run (hiç kurulmadı) | — | Kontrol edin | Ön ödeme yapılmadı; panelde faturalandırma hesabı kalmışsa kapatın |

**Sonuç:** Para ya da token harcayan bir modül yok. Düzenli kaynak tüketen tek şey uyanık tutma iş akışıydı, o donduruldu.

## 2. Bilinen açık konu

- **Hesaplayıcı 2026-12-31 10:49 UTC'den beri yanıt vermiyor.** Render günlüğünde uygulama o saatte kapanmış ve sonrasında hiç istek
  kaydı yok. Uyanık tutma iş akışının `/health` denemeleri o tarihten beri başarısız (58 başarısız, 12 başarılı). Servis o sırada
  askıda değildi (2027-01-01'de ara için askıya alındı); neden **belirlenemedi** (bu ortamdan Render adresine erişilemedi). Geri dönüşte ilk iş olarak bakın (bölüm 4, adım 2).
  Bu sürede sitede fiyat önerisi yerine "Hesaplayıcıya şu an ulaşılamıyor" uyarısı çıkar (varsayıldı: kod yolundan; canlıda
  denenmedi). Giriş, kayıt, taşınmaz kaydı, geçmiş öneriler ve döviz sayfası Hesaplayıcıya bağlı değildir.

## 3. Veri güvenliği: Supabase duraklatma

- Supabase ücretsiz projeleri **7 gün** yeterli etkinlik olmazsa duraklatır. Önce bir uyarı, sonra bir onay e-postası gelir.
- Duraklatılan proje **1 yıl içinde** panelden (*Resume project*) veriler ve ayarlarla geri açılabilir. 1 yılı geçerse platformda
  geri açılamaz. Kaynak: [Supabase — Project Pausing](https://supabase.com/docs/guides/platform/free-project-pausing).
- **Önerilen (kullanıcı, kendi bilgisayarında):** ara uzayacaksa bir yedek alın. Bağlantı dizesi `hesaplayici/.env` içindeki
  `ALPHA_DATABASE_URL`; yedek dosyası **depoya konmaz** (kişisel veri içerir):
  ```bash
  pg_dump "$ALPHA_DATABASE_URL" --no-owner --format=custom --file=alpha-yedek-2027-01.dump
  ```
  Model dosyaları (`hesaplayici/models/*.json`) zaten bilgisayarınızda; Supabase Storage'daki `models` kovası da onların kopyası.
- Anahtarlar (Supabase, Render, Vercel, Turnstile, Gmail uygulama şifresi, TCMB) hizmetlerin ayarlarında duruyor; ara süresince
  değiştirmeye gerek yok. Uzun bir aradan sonra Gmail uygulama şifresini yenilemek iyi bir alışkanlıktır.

## 4. Geri dönüş (yeniden açma) sırası

1. **Supabase:** panelde proje duraklatılmışsa *Resume project* (birkaç dakika sürer). Proje sağlıklı olmadan giriş çalışmaz.
2. **Render:** `alpha-hesaplayici` servisinde *Resume Service* (ara için askıya alındı). Açılmazsa *Events* ve *Logs*
   sekmelerine bakın (bölüm 2) ve *Manual Deploy → Deploy latest commit*. Sonra tarayıcıda `https://alpha-hesaplayici.onrender.com/health` → `{"status":"ok", …}`.
3. **Uyanık tutma (isteğe bağlı):** `.github/workflows/hesaplayici-uyanik.yml` dosyasında `schedule:` ve `cron:` satırlarının
   başındaki `# ` işaretini kaldırıp commit edin. GitHub, herkese açık depoda 60 gün değişiklik olmazsa zamanlanmış iş akışlarını
   ayrıca kendisi durdurur; o durumda *Actions → iş akışı → Enable workflow*.
4. **Vercel:** bir değişiklik yok; yeni commit'le yeniden dağıtılır. Ortam değişkenleri yerinde.
5. **Ara notunu kaldırın:** `README.md` başındaki ⏸️ bölümü ve depo açıklaması (*GitHub → Settings → General → Description*).
6. **Deneyin:** giriş → taşınmaz → satış ve kira önerisi → döviz sayfası.

## 5. Yapılanlar (2027-01-01)

- Envanter: Vercel (Hobby), Supabase (Free), Render (Free, tek servis) planları araçlarla okundu; kodda yapay zekâ API'si
  arandı; Claude zamanlanmış görevleri listelendi.
- `hesaplayici-uyanik.yml`: zamanlama yorum satırına alındı, elle çalıştırma korundu.
- Render `alpha-hesaplayici` servisi askıya alındı (geri alınabilir; `resume_service` ya da paneldeki *Resume Service*).
- README ve genel kılavuzun başına ara notu.
- **Kullanıcıda kalan:** GitHub depo açıklamasına ara ibaresi (*Settings → General → Description*; bu oturumdan depo ayarlarına
  yazılamadı). Önerilen metin: `⏸️ Ara verildi (hiatus, 2027-01) — Yapay Zekaya Giriş dersi projesi: ev sahiplerine satış ve aylık kira fiyat aralığı öneren web uygulaması (alpha)`
