# Yayın rehberi (alpha)

Sıra önemli: **1 Render (Hesaplayıcı) → 2 Vercel (web) → 3 Supabase adres ayarları → 4 deneme.**
Web, Hesaplayıcı'nın adresini; Supabase de web'in adresini bilmek zorunda.

> **Bölge kuralı:** Supabase projesi Singapur'da (`ap-southeast-1`). Render ve Vercel de **Singapur**'da olmalı;
> aksi hâlde her veri tabanı sorgusu okyanus aşırı gidip gelir ve site yavaşlar.
> Vercel için bu ayar depoda: `web/vercel.json` → `"regions": ["sin1"]`.

> **Sırlar:** Değerleri yalnızca Render / Vercel ekranlarına yaz; sohbete, depoya, ekran görüntüsüne koyma.
> Aşağıdaki `<...>` yer tutucudur — açılı ayraçları da silip yerine gerçek değeri yaz.

## 1. Hesaplayıcı → Render (ücretsiz)

1. <https://render.com> → **Get Started** → **GitHub ile giriş**.
2. Panelde **+ New** → **Web Service**.
3. Depoyu seç (`YZ-Proje-Alpha`). Listede yoksa **Configure GitHub App** → depoya izin ver → geri dön.
4. Ayarlar:

   | Alan | Değer |
   |---|---|
   | Name | `alpha-hesaplayici` (adres buna göre olur: `https://alpha-hesaplayici.onrender.com`; alınmışsa Render ek getirir) |
   | Language / Runtime | **Docker** |
   | Branch | `main` |
   | Region | **Singapore (Southeast Asia)** |
   | Root Directory | `hesaplayici` |
   | Dockerfile Path | `./Dockerfile` (Render bunu `hesaplayici/` içinde arar) |
   | Instance Type | **Free** |

5. **Environment Variables** bölümünde **Add Environment Variable** ile, yerel `hesaplayici/.env` dosyandaki değerleri kopyala:

   | Ad | Not |
   |---|---|
   | `ALPHA_SUPABASE_URL` | `https://<proje>.supabase.co` |
   | `ALPHA_SUPABASE_SERVICE_KEY` | Secret anahtar (Storage'daki model dosyası için) |
   | `ALPHA_DATABASE_URL` | Session pooler bağlantı dizesi |
   | `ALPHA_JWT_SECRET` | **Yalnızca** `.env`'inde varsa |

   **Ekleme:** `ALPHA_DEV`, `ALPHA_DEV_USER_ID`, `ALPHA_MODEL_PATH` (yalnızca yerel; Render'da kimlik denetimi kısayolu zaten kapalı).
6. **Advanced** → **Health Check Path**: `/health`.
7. **Deploy Web Service**. İlk derleme birkaç dakika sürer; günlükte `Uvicorn running on http://0.0.0.0:...` görünmeli.
8. Denetim (tarayıcıda):
   - `https://<render-adresi>/health` → `"status"` içeren bir JSON.
   - `https://<render-adresi>/v1/models/active` → etkin model (`price_sale`, sürüm `0.1.0`).
9. Adresi (sonunda `/` olmadan) not al → Vercel'de `HESAPLAYICI_URL`.

Ücretsiz katmanda servis ~15 dakika kullanılmayınca uyur; ilk istek ~1 dakika sürebilir (web bunu kullanıcıya söylüyor ve sayfa açılınca servisi önceden uyandırıyor).

## 2. Web → Vercel (Hobby, ücretsiz)

1. <https://vercel.com> → **Sign Up** → **Hobby** → **Continue with GitHub**.
2. **Add New…** → **Project** → `YZ-Proje-Alpha` → **Import**. (Listede yoksa **Adjust GitHub App Permissions** ile depoya izin ver.)
3. Ayarlar:

   | Alan | Değer |
   |---|---|
   | Project Name | ör. `alpha-emlak` → adres `https://alpha-emlak.vercel.app` olur |
   | Framework Preset | **Next.js** (kendisi seçer) |
   | Root Directory | **Edit** → `web` → **Continue** |
   | Build / Install komutları | Değiştirme |

4. **Environment Variables** (yerel `web/.env.local` dosyandan + yeni adresler):

   | Ad | Değer |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<proje>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` (**secret anahtar değil!**) |
   | `HESAPLAYICI_URL` | 1. adımdaki Render adresi |
   | `SITE_URL` | `https://<proje-adı>.vercel.app` |
   | `VERI_SORUMLUSU_ADI` | KVKK sayfasında görünecek ad |
   | `VERI_SORUMLUSU_EPOSTA` | KVKK başvuru e-postası |

5. **Deploy**. Bitince **Continue to Dashboard**.
6. **Domains** kısmındaki gerçek adresi kontrol et. `SITE_URL` ile farklıysa: **Settings → Environment Variables** → `SITE_URL`'i düzelt → **Deployments** → en üstteki dağıtımın **⋯** menüsü → **Redeploy**.
7. **Settings → Functions → Function Region** → **Singapore (sin1)** görünmeli (depodaki `vercel.json`'dan gelir).

Bundan sonra `main`'e her gönderimde Vercel ve Render kendiliğinden yeniden yayınlar.

## 3. Supabase adres ayarları

**Authentication → URL Configuration**:

- **Site URL:** `https://<proje-adı>.vercel.app`
- **Redirect URLs → Add URL:** `https://<proje-adı>.vercel.app/**`
- Yerel geliştirme için `http://localhost:3000/**` kalsın.

Bu yapılmazsa e-postadaki onay / şifre yenileme bağlantıları yerel adrese gider ya da reddedilir.

## 4. Yayında deneme listesi

1. Vercel adresini aç → ana sayfa, `/kvkk` (veri sorumlusu bilgisi görünüyor mu).
2. **Yeni** bir e-postayla kayıt → onay e-postası geldi mi, bağlantı **Vercel adresine** dönüp panele giriyor mu.
3. Taşınmaz ekle → öneri geldi mi (ilk istek uyuyan servis yüzünden ~1 dk sürebilir).
4. "Aynı bilgilerle yeniden öner" → "değişmedi" notu.
5. Çıkış → **Şifremi unuttum** → e-posta → yeni şifre → giriş sayfasına yönlenme → yeni şifreyle giriş.
6. Telefondan aynı adımların birkaçı.

Sorun çıkarsa: Render → servis → **Logs**; Vercel → proje → **Logs** (ya da **Deployments → Build Logs**). Hata metnini sır içermeyecek şekilde paylaş.

## 5. Hesaplayıcı'yı uyanık tutma (GitHub Actions)

Render ücretsiz servis ~15 dk istek almazsa uyur; ilk öneri ~1 dk sürer. `.github/workflows/hesaplayici-uyanik.yml` her ~10 dk'da bir `/health` çağırır.

1. GitHub'da depo → **Settings** → **Secrets and variables** → **Actions** → **Variables** sekmesi → **New repository variable**.
2. Name: `HESAPLAYICI_URL`, Value: Render adresi (sonunda `/` olmadan) → **Add variable**.
3. **Actions** sekmesi → "Hesaplayıcı uyanık tutma" → **Run workflow** (elle bir kez dene) → yeşil tik ve günlükte `HTTP 200`.

Notlar: GitHub zamanlanmış işleri birkaç dakika geciktirebilir; depoda 60 gün hiç değişiklik olmazsa zamanlama durur (Actions sekmesinden yeniden açılır). Tek servis sürekli açıkken Render'ın ücretsiz 750 saat/ay sınırı aşılmaz.

## Sorun giderme

| Ekranda | Olası neden | Ne yapılır |
|---|---|---|
| "servis adresi hatalı görünüyor (kod: hesaplayici_adresi)" — eski sürümde yanlışlıkla "Bu taşınmaz bulunamadı ya da size ait değil" | Vercel'deki `HESAPLAYICI_URL` Render servisine gitmiyor (ad yanlış / Render ad sonuna ek getirmiş / sonuna `/health`, `/v1` gibi yol eklenmiş) | Render → servis sayfasının üstündeki adresi kopyala → Vercel → Settings → Environment Variables → `HESAPLAYICI_URL`'i yalnızca `https://<ad>.onrender.com` yap → Redeploy |
| "Hesaplayıcı şu an uyanıyor" | Ücretsiz servis uykudaydı | 1 dk bekleyip tekrar dene |
| "Oturumunuzun süresi dolmuş" sürekli | Render'daki `ALPHA_SUPABASE_URL` farklı projeyi gösteriyor | Supabase proje adresiyle aynı olmalı |
| `db_unavailable` | Render'daki `ALPHA_DATABASE_URL` yanlış ya da şifre hatalı | Supabase → Connect → **Session pooler** dizesi |
