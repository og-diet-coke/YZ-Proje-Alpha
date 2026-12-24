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

## Proje önerisi

**Alpha Emlak:** evini satmak ya da kiraya vermek isteyen kişiye "kaça koymalıyım?" sorusunun veriye dayalı cevabını,
bir aralık ve gerekçesiyle veren web uygulaması.

**Kim için?**
- **Birincil:** Türkiye'de evini satmak ya da kiraya vermek isteyen bireysel ev sahipleri. Bugün fiyatı çoğunlukla komşunun
  söylediğine ya da birkaç ilana bakarak "tahminle" koyuyorlar; fazla yüksek fiyat ilanı bekletiyor, düşük fiyat zarar ettiriyor.
- **İkincil:** emlak danışmanları. Ev sahibiyle konuşurken tutarlı ve açıklanabilir bir başlangıç fiyatı isterler.

**Ne yapacak?**
- Kayıt, giriş, şifre yenileme; KVKK aydınlatması ve isteğe bağlı model eğitimi izni.
- Taşınmaz kaydı: il → ilçe → mahalle (resmî liste), tür (daire, müstakil, villa, arsa…), brüt/net alan, bina yaşı, kat.
  Bilinmeyen alanlar boş bırakılabilir.
- **Satış fiyatı aralığı** ve **aylık kira aralığı**: orta değer, alt ve üst sınır, güven düzeyi.
- **Neyin etkilediği:** alan, konum, yaş, kat ve türün fiyata katkısı (TL ve %).
- **Dürüst uyarılar:** veri az olduğunda, bölge tanınmadığında ya da değer tahmin edildiğinde aralık genişler ve bu açıkça söylenir.
- Öneri geçmişi, bilgileri düzenleyip yeniden öneri alma, döviz karşılığı, görünüm seçenekleri, hesap silme, geri bildirim.
- Telefonda rahat kullanılır.

**Ne yapmayacak?**
- **Resmî ekspertiz/değerleme değildir**; kredi, tapu ya da vergi işleminde kullanılamaz. Ekranda bu yazar.
- İlan yayımlamaz, alıcı ile satıcıyı eşleştirmez; mesajlaşma ve ödeme yoktur.
- Başka sitelerden **ilan kazımaz**, bot ile sahte ilan üretmez.
- Kullanıcının taşınmaz bilgisini açık izni olmadan modele eğitim verisi olarak almaz. Bilgileri satmaz, paylaşmaz.
- Arsa için fiyat önerisi vermez (kayıt yapılabilir, öneri henüz yok).

**Hangi veri?**

| Veri | Ne için | Kaynak ve lisans |
|---|---|---|
| İzmir 2024 satılık konut ilanları (5.841 satır) | Satış modelinin eğitimi | Kaggle "Izmir-House-Prices", MIT ([`KAYNAK.md`](veritabani/veri/ilan/KAYNAK.md)) |
| TCMB Konut Fiyat Endeksi (İzmir) | 2024 fiyatlarını bugünün düzeyine taşıma | TCMB |
| TCMB EVDS konut birim fiyatları ve birim kiraları (il/bölge, 2026-Q3) | İzmir dışı illerde fiyat düzeyi; kira/fiyat oranı | TCMB EVDS, kaynak gösterilerek |
| 81 il · 973 ilçe · 73.299 mahalle/köy | Konum seçici | PTT posta kodu listesi → `turkey-neighbourhoods`, MIT ([`KAYNAK.md`](veritabani/veri/konum/KAYNAK.md)) |
| Avrupa Merkez Bankası günlük kurları | Döviz karşılığı | Frankfurter API, anahtarsız |
| Kullanıcının girdiği taşınmaz bilgileri | Öneri hesaplama ve geçmiş | Kullanıcı; RLS ile yalnızca sahibi görür |

**Başarı ölçütü:** satış modelinin ayrılmış test verisinde orta değer hatası ve aralığın gerçek fiyatı kapsama oranı
(model kartları `model_metrics` tablosunda). Arkadaşlarla yapılan canlı denemelerden gelen geri bildirimler uygulama içindeki anketle toplanır.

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

## Ajanın yaptığı ve benim reddettiğim adımlar

Bu projede kodlama ajanı olarak **Claude Code** (Anthropic) kullanıldı. Liste, konuşma kayıtlarından ve `docs/` altındaki
karar notlarından derlendi. Ayrıntılar: [`docs/genel/kilavuz.md`](docs/genel/kilavuz.md) ve rollerin `konusma-ozeti.md` dosyaları.

**Ajanın yaptıkları**
- Üç rolün kodunu, testlerini ve belgelerini yazdı:
  - Supabase migration'ları (RLS, tetikleyiciler, RPC'ler).
  - Python/FastAPI hesaplayıcı (model, kalibrasyon, kira oranı, JWT doğrulaması).
  - Next.js arayüzü (formlar, öneri ekranı, temalar, döviz sayfası).
- Testleri ve derlemeyi her değişiklikten sonra çalıştırdı. Bu bir örnek değil, çalışma kuralıydı.
- Veri tabanında yalnızca salt-okunur sorgular ya da geri alınan işlemler kullandı; uzak veri tabanına sentetik veri yazmadı.
- Vercel ve Render dağıtımlarının durumunu kontrol etti.
- Her yayında bana elle yapmam gereken adımları yazdı: anahtar gerektiren TCMB betikleri ve model yayımlama.

**Benim yaptıklarım**
- Bütün ürün kararları: kapsam, barındırma, veri kaynakları, sıralama.
- Hesap ve anahtar işlemleri: Supabase, Render, Vercel, Gmail SMTP, TCMB EVDS anahtarı.
- Yerel betikleri çalıştırıp modelleri yayımlamak.
- Canlı denemeler ve arkadaşlardan geri bildirim toplamak.
- `main`'e her birleştirmeye onay vermek: ajan `main`'e yalnızca ben "birleştir" dediğimde gönderdi.

**Ajanın önerip benim reddettiğim ya da değiştirttiğim adımlar**

| Tarih | Ajanın önerdiği / yaptığı | Kararım | Sonuç |
|---|---|---|---|
| 2026-12-08 | Hesaplayıcıyı Google Cloud Run'a kurmak (karşılaştırmadan sonra birlikte seçtik; ajan Dockerfile ve bütçe korumasını hazırladı) | Google 1.500 TL ön ödeme isteyince **reddettim** | Render ücretsiz katmanı; soğuk başlangıç için bekleme ekranı ve uyanık tutma görevi |
| 2026-12-03 | İlk sürümde satış ve kiralığın birlikte yapılması seçeneği | **Yalnızca satışı** seçtim, kiralığı erteledim | Kiralık 2026-12-21'de TCMB kira/fiyat oranıyla eklendi |
| 2026-12-14 | Şifre yenilenince kullanıcının doğrudan oturum açmış olması | **Kabul etmedim** (güvenlik) | Yeni şifreden sonra tüm cihazlarda çıkış ve giriş sayfasına yönlendirme |
| 2026-12-14 | E-posta şablonlarında ve sitede "ders projesi (alpha sürüm)" ifadesi | **Kaldırttım** | Metinler sadeleşti; "ekspertiz yerine geçmez" uyarısı korundu |
| 2026-12-15 | Geri bildirimleri benim elle kopyalayıp aktarmam | **Kabul etmedim**, Supabase'den okumasını istedim | Salt-okunur okuma; `user_id` kullanılmıyor, serbest metindeki kişisel bilgi özetlere girmiyor |
| 2026-12-16 | İlk formda 250 yaşında bina ya da 1 m²'lik daire girilebiliyordu | **Kabul etmedim** (arkadaş geri bildirimi) | Gerçekçi sınırlar; DB, web ve hesaplayıcıda aynı kurallar |
| 2026-12-16 | "Piksel haber" temasında Silkscreen yazı tipi | Türkçe harfler (İ, Ğ, Ş) bozuk çıkınca **reddettim** | Tiny5'e geçildi; yazı tiplerinin Türkçe kapsamı dosyadan doğrulanıyor |

**Benim önerip ajanın uyarısıyla vazgeçtiğim adımlar**

| Tarih | Önerim | Ajanın uyarısı | Karar |
|---|---|---|---|
| 2026-12-15 | Modeli emlak sitelerinden ve sosyal medyadan ilan kazıyarak ya da bot ile rastgele ilan açarak beslemek | Sitelerin kullanım koşulları, KVKK ve sahte verinin modeli bozması | Kazıma ve bot **yok**; resmî açık veri (TCMB EVDS) ile il düzeyi kalibrasyon |

## Ajan izleme: çok adımlı bir görevin kaydı

**Görev (2026-12-24, Claude Code'a verdiğim istem):** ders uygulamalarını "prosedür gereği" yapmak: ayrı dalda yeni özellik
ve önizleme adresi, bilerek bozuk commit ve `git revert`, ücretsiz API ile veri uygulaması, README bölümleri, güvenlik
kontrol listesi, `main`'e birleştirme.

Aşağıdaki adımlar oturum dökümünden çıkarıldı (saatler UTC). **Düşün** ajanın o adımdaki gerekçesi, **Araç** kullandığı
araç, **Sonuç** aracın döndürdüğü sonuç.

| # | Düşün | Araç | Sonuç |
|---|---|---|---|
| 1 | Önce bekleyen kiralık belgeleri `main`'e alınmalı; sonra README'nin ve kararların mevcut hâli okunmalı | `Bash`: `git merge --ff-only`, `git push`, `cat README.md`, `grep` | `main` = 5e0087a; 47 commit; README yalnızca klasör tablosundan oluşuyor |
| 2 | "Reddettiğim adımlar" için gerçek kayıt gerekir, tahmin yazılmamalı | `Bash`: oturum dökümünde kullanıcı mesajlarını ve reddedilen araç çağrılarını arama | 90 kullanıcı mesajı; araç düzeyinde reddedilen çağrı yok → kararlar konuşmadan derlenmeli |
| 3 | İş beş parçaya ayrılmalı, ilerleme izlenmeli | `TaskCreate` ×5 | Görevler: döviz dalı, geri alma, README, güvenlik, birleştirme |
| 4 | Anahtarsız, güvenilir bir API: ECB kurlarını veren Frankfurter. Tarayıcı yerine sunucu üzerinden çağrılmalı (önbellek, zaman aşımı, doğrulama) | `Bash`: `git checkout -b claude/doviz-karsiligi`; `doviz.ts` ve testleri yazma | Testler 28/28 → commit afe1b52 |
| 5 | API ucu 8 sn zaman aşımı ve 1 saat önbellekle; hata olursa anlaşılır bir 502 | `Bash`: `route.ts`, commit | 70e6b81; derleme anında önbelleğe hata yazılmasın diye uç dinamik yapıldı |
| 6 | Bileşen üç durumu göstermeli: yükleniyor (iskelet), hata (tekrar dene), hazır | `Bash`: `DovizCevirici.tsx`, sayfa; biçimlendirme yardımcıları | Testler 29/29 → 1c9ba0a, d2d471d |
| 7 | Öneri ekranından ve alt bilgiden sayfaya bağlantı verilmeli | `Bash`: bağlantılar; `next build`; yerelde `curl /api/doviz` | 9b78b96; yerelde dış ağ kapalı olduğu için `502 {"hata":"Kur servisine ulaşılamadı."}`: hata yolu doğrulandı |
| 8 | Üç durum telefonda nasıl görünüyor? | `Bash`: Playwright (iPhone boyutu, API yanıtı taklit edilerek); `Read` ile görüntüleri inceleme | Yatay taşma 0 px; üç görüntü `docs/img/` |
| 9 | Dal GitHub'a gönderilince Vercel önizleme üretir; adres README'ye girmeli | `Bash`: `git push`; `gh api …/commits/9b78b96/statuses` | "Deployment has completed" |
| 10 | Önizlemede gerçek API çalışıyor mu? | `Vercel`: `list_deployments`, `list_deployment_aliases`, `web_fetch_vercel_url` | `200 {"tarih":"2026-12-24","kurlar":{"USD":0.019379,…}}` |
| 11 | Geri alma pratiği: derlemeyi bozan küçük, anlaşılır bir değişiklik seçilmeli | `Bash`: `yanitiCoz` → `yanitCoz`; `tsc`; commit 558c091; push; durum | `tsc` hatası; Vercel önizlemesi **"Deployment has failed"** |
| 12 | `git revert` ile geçmişi silmeden geri almak | `Bash`: `git revert --no-edit HEAD -q` | **Hata:** `revert` `-q` seçeneğini tanımadı. Zincirdeki `--amend` yerel commit'i değiştirdi |
| 13 | Uzak dala bir şey gitmedi; yerel dal uzak dala sıfırlanıp revert doğru komutla yinelenmeli | `Bash`: `git reset --hard origin/claude/doviz-karsiligi`; `git revert --no-edit HEAD`; testler | 4efc2ac; testler 29/29; önizleme yeniden "completed" |
| 14 | Geçmişin ekran görüntüsü: GitHub sayfası | `Bash`: Playwright ile GitHub commit sayfası | Stil dosyalarının adresi ağ izninde değil, sayfa stilsiz çıktı → `git log --graph` çıktısı görüntüye çevrildi |
| 15 | README bölümleri yazılıp dal `--no-ff` ile birleştirilmeli (dal geçmişte görünsün) | `Bash`: commit 4c30001, 9ea7d63; `git merge --no-ff`; push | 1206b9f `main`'de |
| 16 | Güvenlik kontrol listesi | `Bash`: geçmişte sır deseni araması, `npm audit`, `pip-audit`; `Supabase`: `get_advisors`, RLS sorgusu; `Vercel`: canlı sayfa | Sır yok; açık bağımlılık yok; tüm tablolarda RLS; **eksikler:** güvenlik başlıkları, canlıda açık API belgeleri, sınırsız bir metin alanı |
| 17 | Eksikleri düzeltip test etmek | `Bash`: `next.config.ts` başlıkları; FastAPI `docs_url=None` (yalnızca canlıda); `max_length=32`; testler | 30ebbfc, f3aafe5; testler 96/96 |
| 18 | *(Oturum burada kesildi.)* Kalınan yer bilinmiyordu: tekrar yapmak yerine durum çıkarılmalı | `Bash`: `git log --graph`, `git status`, görev listesi, oturum dökümü | Döviz, geri alma ve güvenlik işlerinin bittiği, README'nin eksik kaldığı görüldü; iş oradan sürdü |
| 19 | Önceki commit'ler yeniden doğrulanmalı | `Bash`: testler, `tsc`, `next build`, GitHub durumu; `Render`: `list_deploys`; `Vercel`: canlı `/api/doviz` | 96 + 29 test; Vercel ve Render f3aafe5 ile yayında; yanıtta güvenlik başlıkları var |
| 20 | Kalan README bölümleri, ayrı ve küçük commit'lerle | `Bash`: README düzenleme, commit | Proje önerisi, reddedilen adımlar, bu kayıt, etik ve güvenlik |

**Gözlemler**
- Ajan iki hata yaptı ve ikisini de kendisi yakaladı:
  - 12. adımda yanlış bir `git` seçeneği kullandı.
  - README'nin ilk taslağında konuşmada geçmeyen bir "reddedilen adım" satırı vardı.
- Gönderilmemiş yerel commit'i düzeltti; uzak geçmişi hiç yeniden yazmadı.
- Tahmin ettiğini değil gördüğünü raporladı. Örnekler: yerelde API'ye ulaşılamaması, GitHub görüntüsünün stilsiz çıkması, oturumun kesilmesi.
