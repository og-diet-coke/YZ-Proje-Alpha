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
| `/auth/confirm` | E-posta doğrulama bağlantısının döndüğü adres (`code` veya `token_hash`) | — |
| `/panel` | Kullanıcının taşınmazları + her birinin son önerisi | Giriş gerekli |
| `/tasinmaz/yeni` | Taşınmaz formu (il → ilçe → mahalle zinciri DB'den) | Giriş gerekli |
| `/tasinmaz/[id]` | Fiyat önerisi (aralık, katkılar, uyarılar), girilen bilgiler, geçmiş öneriler, silme | Sahibi |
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

- E-posta doğrulaması Supabase'in ücretsiz e-posta servisiyle gider (saatte birkaç e-posta sınırı vardır).
- Şifre sıfırlama ve profil düzenleme sayfası yok.
- KVKK aydınlatma metni taslak; metin hazırlanınca bağlanacak.
- Uçtan uca (gerçek Supabase'e karşı) deneme geliştirme ortamından yapılamadı; bkz. `docs/web/konusma-ozeti.md` bölüm 5.
