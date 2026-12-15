# web/ — Alpha Emlak arayüzü

Next.js 16 (App Router) + TypeScript + Tailwind 4 + Supabase Auth. Ev sahibi kayıt olur, taşınmazını girer, Hesaplayıcı'dan satış fiyat aralığı alır.

## Çalıştırma (yerel)

```bash
cd web
npm install
cp .env.example .env.local   # sonra .env.local'ı doldur (aşağıda)
npm run dev                   # http://localhost:3000
```

| Değişken | Nereden | Not |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API (veya API Keys) | Tarayıcıya gider, sır değil |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → **Publishable key** (`sb_publishable_…`) | Tarayıcıya gider; yetkiyi RLS belirler. Eski projelerde `anon` anahtarı da çalışır (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `HESAPLAYICI_URL` | Yerelde `http://localhost:8000`; yayında Render adresi | **Yalnızca sunucuda** kullanılır |
| `SITE_URL` | Yayında web adresi (ör. `https://….vercel.app`) | E-posta bağlantıları buraya döner; yerelde boş |
| `VERI_SORUMLUSU_ADI`, `VERI_SORUMLUSU_EPOSTA` | Sen belirlersin | `/kvkk` sayfasında görünür; kişisel bilgi olduğu için depoya yazılmaz |

**Secret / service_role anahtarı web'e hiç konmaz.** Tüm sorgular kullanıcının kendi oturumuyla yapılır; kimin neyi gördüğünü veri tabanındaki RLS belirler.

## Komutlar

| Komut | İş |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi (yayından önce mutlaka geçmeli) |
| `npm run lint` | TypeScript tip denetimi (`tsc --noEmit`) |
| `npm test` | Birim testleri (doğrulama şemaları, yönlendirme güvenliği, Hesaplayıcı yanıt eşlemesi, biçimler) — Node'un kendi test aracıyla, ek paket yok |

## Sayfalar

| Yol | İş | Erişim |
|---|---|---|
| `/` | Tanıtım | Herkes |
| `/kayit` | Ad soyad, e-posta, telefon, şifre, KVKK onayı → Supabase `signUp` | Oturumsuz |
| `/giris` | E-posta + şifre | Oturumsuz |
| `/auth/confirm` | E-posta bağlantılarının döndüğü adres (`code` veya `token_hash`): kayıt onayı ve şifre yenileme | — |
| `/sifremi-unuttum` | Şifre yenileme bağlantısı ister (hesabın var olup olmadığını söylemez) | Herkes |
| `/sifre-yenile` | Yeni şifre belirleme (bağlantıyla açılan oturumda) | Oturum gerekli |
| `/kvkk` | Aydınlatma metni (veri sorumlusu bilgisi ortam değişkeninden) | Herkes |
| `/panel` | Kullanıcının taşınmazları: taşınmaz başına tek kart (ad, özellik özeti, son öneri, öneri sayısı ve önceki öneriye göre değişim) | Giriş gerekli |
| `/tasinmaz/yeni` | Taşınmaz formu (il → ilçe → mahalle zinciri DB'den) | Giriş gerekli |
| `/tasinmaz/[id]` | Kayıtlı fiyat önerisi ayrıntılarıyla (aralık, katkılar, uyarılar), "aynı bilgilerle yeniden öner", tıklanabilir öneri geçmişi (`?tahmin=<kimlik>`), ad verme, girilen bilgiler, silme | Sahibi |
| `/tasinmaz/[id]/duzenle` | Taşınmaz bilgilerini düzenleme; kaydedince yeni öneri istenir | Sahibi |
| `/hesap` | Bilgilerim, şifre değiştirme bağlantısı, hesabı ve tüm verileri silme | Giriş gerekli |
| `/geri-bildirim` | İsteğe bağlı anket (yanıtlar `public.feedback`, yalnızca yönetici okur) | Giriş gerekli |
| `/api/isit` | Render'da uyuyan Hesaplayıcı'yı önceden uyandırır | Giriş gerekli |

## Akış ve sorumluluklar

```
Tarayıcı ──(çerezli oturum)──▶ Next.js sunucusu ──(kullanıcının JWT'si)──▶ Hesaplayıcı /v1/predict {property_id}
   │                                  │                                          │
   └─ konum listeleri (herkese açık) ─┴─ properties insert/select (RLS) ─────────┴─ sahiplik denetimi + tahmini kaydeder
```

- Tarayıcı Hesaplayıcı'yı **doğrudan çağırmaz** → CORS ayarı gerekmez, servis adresi gizli kalır.
- `src/proxy.ts` her istekte oturumu yeniler ve korumalı sayfalara oturumsuz erişimi `/giris`'e yönlendirir (yalnızca kullanıcı deneyimi; asıl yetki RLS).
- Formdaki kurallar (`src/lib/tasinmaz-sema.ts`) DB'deki sert kısıtların aynısıdır; boş alan "bilinmiyor" (NULL) olarak gider, yer tutucu değer gönderilmez.
- Satış/kira amacı şimdilik `properties.attributes.listing_intent` içinde (`"sale"`); kiralık formda "yakında" olarak pasif.
- Kayıtta girilen telefon, DB tetikleyicisi yalnızca ad soyadı aktardığı için ilk panel açılışında `profiles.phone`'a yazılır (boşsa).

## Bilinen sınırlar (alpha)

- E-postalar (kayıt onayı, şifre yenileme) Supabase'e tanımlı özel SMTP ile gider (alpha: projeye özel Gmail hesabı; günlük gönderim sınırı vardır).
- Profil (ad, telefon) düzenleme yok; hesap silme `/hesap`'ta.
- Aydınlatma metni ders projesi için hazırlandı; ticari kullanımda hukuki inceleme gerekir.
- E-posta şablonlarının Türkçe hâlleri: `docs/web/eposta-sablonlari/` (Supabase paneline yapıştırılır).
- Bilgiler ve model değişmediyse yeniden öneri yeni kayıt açmaz.
- Hız: oturum imzası yerelde doğrulanır (`getClaims`), sayfa başına 2 veri tabanı turu, türler/konum adları sunucu belleğinde 1 saat.
- Yayın adımları: [`docs/yayin-rehberi.md`](../docs/yayin-rehberi.md).
- Uçtan uca deneme kullanıcının makinesinde gerçek Supabase'e karşı yapılıyor; geliştirme ortamından yapılamaz. Bkz. `docs/web/konusma-ozeti.md` bölüm 5.
