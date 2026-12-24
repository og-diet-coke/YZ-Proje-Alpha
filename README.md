# YZ-Proje-Alpha
Yapay Zekaya Giriş Dersi Projesinin tek geliştiricili alpha versiyonu: ev sahiplerine, evlerinin bilgilerine göre
veriye dayalı **satış fiyatı** ve **aylık kira** aralığı öneren web uygulaması (Alpha Emlak).

- **Canlı adres:** https://alpha-emlak.vercel.app (telefonda da çalışır)
- **Depo:** https://github.com/og-diet-coke/YZ-Proje-Alpha
- **Yapay zekâ kullanımı:** kodun, belgelerin ve testlerin büyük bölümü Claude Code (Anthropic) ile yazıldı; kararlar,
  canlı denemeler ve yayın adımları benim (bkz. [Ajanın yaptığı ve benim reddettiğim adımlar](#ajanın-yaptığı-ve-benim-reddettiğim-adımlar)).

## Klasörler

| Klasör | İçerik |
|---|---|
| [`hesaplayici/`](hesaplayici/) | Hesaplayıcı rolü: modelleme, istatistik, tahmin servisi (Python + FastAPI), testler |
| [`docs/hesaplayici/`](docs/hesaplayici/) | Diğer rollere talimatlar ve konuşma özeti |
| [`veritabani/`](veritabani/) | Veri tabanı geliştiricisi rolü: Supabase (PostgreSQL) migration'ları, örnek veri, README |
| [`docs/veritabani/`](docs/veritabani/) | Diğer rollere talimatlar ve konuşma özeti |
| [`web/`](web/) | Web tasarımcısı rolü: Next.js arayüzü (kayıt/giriş, taşınmaz formu, fiyat önerisi ekranı) |
| [`docs/web/`](docs/web/) | Web tasarımcısı rolü: kararlar, ilk sürüm kapsamı, diğer rollere istekler |
| [`docs/genel/`](docs/genel/) | **Buradan başlayın:** üst kılavuz ([`kilavuz.md`](docs/genel/kilavuz.md)), proje bağlamı ve roller, genel talimatlar ve özet |

## Dal pratiği: "Döviz karşılığı" özelliği

Yeni özellik ayrı bir dalda geliştirildi, Vercel önizlemesinde denendi, sonra `main`'e birleştirildi.

| | |
|---|---|
| Dal | [`claude/doviz-karsiligi`](https://github.com/og-diet-coke/YZ-Proje-Alpha/tree/claude/doviz-karsiligi) |
| Vercel önizleme (dalın adresi) | https://alpha-emlak-git-claude-doviz-karsiligi-buu-e.vercel.app/doviz |
| Vercel önizleme (ilk dağıtım, commit 9b78b96) | https://alpha-emlak-prf2mqe3o-buu-e.vercel.app/doviz |
| Birleştirme | `git merge --no-ff claude/doviz-karsiligi` → `main` (geçmişte dal ayrı görünür) |

Önizleme adresleri Vercel'in dağıtım korumasıyla yalnızca proje ekibine açık olabilir; herkese açık adres canlı
adrestir: https://alpha-emlak.vercel.app/doviz

Commit'ler küçük adımlarla: doğrulama yardımcıları + testler → önbellekli API ucu → biçimlendirme → sayfa (yükleniyor /
hata / hazır) → bağlantılar → (bilerek bozuk commit ve geri alması) → ekran görüntüleri.

## Veri uygulaması: Döviz karşılığı (`/doviz`)

Bir TL tutarının (ör. önerilen ev fiyatının) dolar, euro ve sterlin karşılığını gösterir. Öneri ekranındaki
"Döviz karşılığına bak →" bağlantısı orta değeri doldurarak açar.

- **Ücretsiz API:** [Frankfurter](https://frankfurter.dev) — Avrupa Merkez Bankası günlük referans kurları; anahtar
  gerektirmez (`GET https://api.frankfurter.dev/v1/latest?base=TRY&symbols=USD,EUR,GBP`).
- **Akış:** tarayıcı → `/api/doviz` (Next.js sunucusu) → Frankfurter. Yanıt sunucuda `zod` ile doğrulanır, 8 sn zaman
  aşımı vardır ve 1 saat önbelleklenir (dış servise saatte en fazla bir istek; uç herkese açık olsa da kötüye kullanılamaz).
- **Durumlar:** yükleniyor (iskelet + "Kurlar yükleniyor…", ekran okuyucu için `aria-busy`), hata (anlaşılır mesaj +
  "Tekrar dene"), hazır (kurlar, çevrilen tutar, kur tarihi ve kaynak). Geçersiz tutar girilirse alan altında uyarı.
- **Denendi:** birim testleri (yanıt doğrulama, Türkçe tutar yazımı, biçim); telefon boyutunda üç durumun ekran görüntüsü
  (aşağıda; "hazır" görüntüsündeki kurlar sahte test verisidir); Vercel önizlemesinde gerçek API yanıtı
  (`{"tarih":"2026-12-24","kurlar":{"USD":0.019379,…}}`, 200).

| Yükleniyor | Hata | Hazır |
|---|---|---|
| ![Yükleniyor](docs/img/doviz-1-yukleniyor.png) | ![Hata](docs/img/doviz-2-hata.png) | ![Hazır](docs/img/doviz-3-hazir.png) |

## Geri alma pratiği

1. Bilerek bozuk commit: `558c091` — `doviz.ts`'deki `yanitiCoz` işlevinin adı değiştirildi; onu kullanan bileşen
   derlenemez hâle geldi. Dala gönderildi → Vercel önizlemesi **"Deployment has failed"**.
2. `git revert 558c091` → `4efc2ac` — değişiklik geçmişi silmeden geri alındı; önizleme yeniden
   **"Deployment has completed"**. Bozuk commit yalnızca önizleme dalındaydı; canlı site hiç etkilenmedi.

![git log: bozuk commit ve geri alması](docs/img/git-gecmisi-revert.png)
