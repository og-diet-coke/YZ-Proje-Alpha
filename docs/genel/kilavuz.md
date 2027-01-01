# YZ Proje Alpha — Genel Kılavuz

> **⏸️ Ara verildi (2027-01-01):** bkz. [`ara-verme.md`](ara-verme.md) — dondurulan işler ve geri dönüş sırası.

Bu belge, projeye yeni katılan veya geri dönen **her rol** için başlangıç noktasıdır: projenin ne olduğu, parçaların nasıl bağlandığı, şu an nerede olunduğu ve nereden devam edileceği. Ayrıntı için ilgili rolün kendi belgelerine gidilir.

Tarih: 2026-12-03 · Kaynak: genel bağlam konuşması · Durum bilgileri, depodaki belgelerin 2026-12-02 tarihli hâline dayanır.

---

## 1. Proje bir bakışta

Ev sahiplerinin "tahminle" koyduğu fiyatlar yerine, emlak ofisinin kendi verisinden hesaplanmış **tutarlı fiyat önerileri** sunan bir web uygulaması. Hedef kitle: emlak danışmanları ve ev sahipleri. Tek geliştiricili alpha sürümüdür; kullanıcı rolleri sırayla yürütür.

Başlangıç tanımı: [`YZ-Proje-Alpha-Baglam-ve-Roller.md`](YZ-Proje-Alpha-Baglam-ve-Roller.md).

## 2. Mimari ve veri akışı

```
Tarayıcı (web, Türkçe)
   │  Supabase Auth + okuma (RLS ile korunur)        ┌──────────────────────┐
   ├────────────────────────────────────────────────▶│ Supabase / PostgreSQL │
   │                                                  │ (veritabani/)         │
   │  POST /v1/predict  (Bearer JWT)                  └──────────▲───────────┘
   └───────────────▶ Tahmin servisi (Python + FastAPI)           │ yazar: model, metrik,
                     (hesaplayici/)  ────────────────────────────┘ tahmin, uç değer bayrağı
                     eğitim, uç değer işaretleme, tahmin, açıklama
```

- **Veri tabanı** doğrulukla ilgili tek kaynaktır; kurallar DB'de zorlanır (RLS, kısıtlar, tetikleyiciler).
- **Hesaplayıcı** `v_training_dataset` / `v_listing_features` görünümlerini okur; model sürümlerini, tahminleri ve uç değer bayraklarını yazar.
- **Web** tahmini API'den alır; konum, taşınmaz ve ilan verisini Supabase'ten kullanıcı anahtarıyla okur/yazar. `service_role` anahtarı **asla tarayıcıya gitmez**.

## 3. Depo haritası

| Yol | Rol | İçerik |
|---|---|---|
| [`veritabani/`](../../veritabani/) | Veri tabanı geliştiricisi | Supabase migration'ları, örnek veri, README, yazma yolu testi |
| [`hesaplayici/`](../../hesaplayici/) | Hesaplayıcı | `alpha_calc` kütüphanesi, FastAPI kabuğu, testler |
| `docs/veritabani/` | Veri tabanı | Diğer rollere talimatlar, konuşma özeti, not defteri |
| `docs/hesaplayici/` | Hesaplayıcı | Diğer rollere talimatlar, konuşma özeti |
| `docs/genel/` | Genel (bu klasör) | Bağlam, kılavuz, genel talimatlar, genel özet |
| *`web/`* | Web tasarımcısı | **Henüz yok** — bkz. bölüm 5 |

## 4. Şu anki durum (2026-12-02 tarihli belgelere göre)

| Katman | Durum | Henüz kanıtlanmamış |
|---|---|---|
| Veri tabanı | 10 migration uzak projeye uygulandı; tetikleyiciler/kısıtlar/RLS geri alınan işlemde denendi; güvenlik denetimi 0 bulgu | Yük/performans; yönetici ve içe aktarma politikaları; Storage REST ile gerçek yükleme |
| Hesaplayıcı | Çekirdek kütüphane + API taslak v0.3; kullanıcının makinesinde uçtan uca geçti | Gerçek veriyle eğitim; `jobs.py`; psycopg sürücü düzeyi; JWT doğrulaması; tahminin DB'ye kaydı API'ye bağlı değil |
| Web | **Başlanmadı** | — |
| Veri | Yalnızca **81 il**. İlçe, mahalle, sokak, taşınmaz, ilan, model, tahmin: **0** | Gerçek veri (UAVT/AKS yüklemesi) |

**Önemli:** Bugüne kadarki tüm doğruluk rakamları **sentetik veriyle** ölçüldü; gerçek piyasa doğruluğu hakkında bilgi vermez. Eşikler (ör. <30 kayıt → tahmin yok, 30–199 → yedek tahmin, ≥200 → regresyon) keyfi başlangıç değerleridir.

## 5. Sıradaki adımlar (öneri)

1. **Web tasarımcısı başlasın** (`web/` klasörü, Türkçe arayüz). Sözleşmeler hazır: DB için `docs/veritabani/roller-arasi-talimatlar.md` bölüm 2, API için `docs/hesaplayici/roller-arasi-talimatlar.md` bölüm 2. Teknoloji seçimi **kullanıcı kararıdır** (henüz verilmedi).
2. **Gerçek konum verisi:** İlçe/mahalle/sokak yüklenmeden web konum seçicisi çalışmaz; yükleme betiği yok (staging tabloları hazır).
3. **Hesaplayıcı ↔ DB:** Özel DB rolü kararı; gerçek psycopg bağlantısıyla ilk çalıştırma; Supabase JWT doğrulaması; tahmin kaydının API'ye bağlanması.
4. **Barındırma kararı** (Hesaplayıcı servisi + web): verilmedi; yerelde geliştirme sürüyor.
5. **Kiralık:** kira önerisi eklendi (2026-12-21; satış tahmini × TCMB il kira/fiyat oranı). Kiralık ilan verisi hâlâ yok.

Rol bazlı ayrıntılı liste: [`roller-arasi-talimatlar.md`](roller-arasi-talimatlar.md).

## 6. Önemli kararlar (kısa)

- Veri tabanı: Supabase (PostgreSQL); RLS her tabloda; herkes `homeowner` başlar, rolü yalnızca yönetici değiştirir.
- Hesaplayıcı: Python + FastAPI; `log(fiyat)` üzerinde Huber-ridge; uç değerler **işaretlenir, silinmez**; açıklanabilirlik log uzayında toplamsal ayrışım, TL'ye orantılı dağıtım.
- Eksik veri: `NULL` = bilinmiyor (yer tutucu yok); doldurma DB'de değil, Hesaplayıcı'da; kat ve mahalle doldurulmaz.
- Kiralık: ilan verisi yok; kira önerisi satış tahmini × TCMB kira/fiyat oranıyla (2026-12-21). Para birimi: yalnızca TRY.
- Ücretsiz/açık kaynak araçlar tercih edilir. Test verisi yalnızca yerelde uydurulur; uzak DB'ye sentetik veri yazılmaz.
- Depo **herkese açıktır:** anahtar, proje kimliği, kişisel e-posta, gizli bağlantı konmaz.

## 7. Çalışma düzeni (tüm roller için)

1. Göreve başlamadan önce bu kılavuzu, sonra kendi rolünün ve bağımlı rolün `roller-arasi-talimatlar.md` belgesini oku.
2. Rolünün dışındaki rolün dosyalarını **değiştirme**; ihtiyacını o rolün talimat belgesine not düşerek ilet.
3. Sütun adı/anlamı değişikliği: önce `docs/` notu → migration → **yeni model sürümü**. Uygulanmış migration dosyası düzenlenmez.
4. Kararları ve varsayımları kendi `konusma-ozeti.md` dosyana işle; "denendi" ile "varsayıldı"yı ayır.
5. Yeni rol veya konuşma eklenirse `docs/<rol>/` klasörü açılır ve kök `README.md` tablosuna eklenir.

## 8. Okuma sırası (yeni katılan için)

1. Bu kılavuz → 2. [`YZ-Proje-Alpha-Baglam-ve-Roller.md`](YZ-Proje-Alpha-Baglam-ve-Roller.md) → 3. [`veritabani/README.md`](../../veritabani/README.md) → 4. [`hesaplayici/README.md`](../../hesaplayici/README.md) → 5. Rolün kendi `docs/` belgeleri.
