# Veri Tabanı Geliştiricisi Rolü — Konuşma Özeti

Rol: **Veri tabanı geliştiricisi** · Dönem: 2026-11-11/12 → 2026-12-02 · Durum: **şema + Storage kovası uygulandı, yazma yolu denendi, veri yüklenmedi**

## 1. Görev

`YZ Proje Alpha Bağlam ve Roller.md` gereksinimlerine göre Supabase (PostgreSQL) tabanlı veri tabanı: konum (il, ilçe, mahalle, sokak), brüt/net alan (m²), bina yaşı, kat ve fiyat verilerini tutan, ileride genişletilebilir bir yapı. Kapsam: şema tasarımı (konum hiyerarşisi, ilanlar, tahmin geçmişi, model sürümleri), normalizasyon, indeksler, veri kalitesi kısıtları, eksik veri temsili, göç (migration) ve ölçeklenebilirlik; gerekli komutlar ve tetikleyiciler.

## 2. Kullanıcı kararları

| Konu | Karar |
|---|---|
| Hedef veri tabanı | Kullanıcının Supabase projesi; migration'lar o projeye uygulandı |
| Hesaplayıcı'nın bağlanma biçimi (DB rolü) | Kullanıcı karar verip ilgili role iletecek (açık). Depolama kovası 2026-12-02'de kuruldu |
| Depoya yükleme (2026-12-02) | Dosyalar, diğer rollere talimatlar ve özet `YZ-Proje-Alpha` deposuna; Hesaplayıcı'nın dosyalarına dokunulmaz |
| Hesaplayıcı'nın SQL önerisi (2026-12-02) | `models/` Storage kovası **uygulansın**; Hesaplayıcı yazma yolu **gerçek DB'de denensin**; değişiklikler GitHub'a pushlansın; not tutulsun |

## 3. Yapılanlar

1. Gereksinimler okundu; şema, tetikleyici ve politikalar yazıldı (`veritabani/supabase/migrations/`, 9 dosya).
2. Migration'lar Supabase projesine sırayla uygulandı (boş projeydi; çakışma yoktu).
3. Tek işlemde çalıştırılıp **bilerek geri alınan** senaryo testleri yapıldı; proje temiz bırakıldı.
4. Supabase güvenlik denetimi bir uyarı verdi (rol yardımcıları REST üzerinden çağrılabiliyordu) → fonksiyonlar `app_private` şemasına taşındı, testler yeniden çalıştırıldı, denetim **0 bulgu**.
5. Performans denetiminden bir indeks eklendi (`listing_price_history.changed_by`); kalan bulgular bilinçli bırakıldı (README).
6. Yerel migration dosya adları uzak geçmişteki sürüm numaralarıyla eşitlendi.
7. 2026-12-02: Hesaplayıcı'nın depodaki dosyaları **değiştirilmeden** incelendi; canlı şemayla uyumları salt-okunur sorguyla doğrulandı; talimatlar ve bu özet yüklendi.
8. 2026-12-02: `models` Storage kovası migration olarak uygulandı (10. migration) ve geri alınan işlemde erişim testi yapıldı.
9. 2026-12-02: Hesaplayıcı'nın `db.py` SQL'leri, gerçek parametrelerle, `service_role` ve `postgres` rolleriyle gerçek DB'de geri alınan işlemde çalıştırıldı (`veritabani/testler/yazma_yolu_testi.py`); tüm adımlar geçti, DB temiz bırakıldı.

## 4. Teknik kararlar (kısa kayıt)

Ayrıntı: [`veritabani/README.md`](../../veritabani/README.md).

1. **Taşınmaz ≠ ilan:** özellikler `properties`, fiyat olayı `listings`; aynı daire tekrar ilana çıkabilir, fiyatsız taşınmaz için tahmin üretilebilir.
2. **Konum:** il → ilçe → mahalle → sokak ayrı tablolar; bileşik yabancı anahtarlarla hiyerarşi tutarlılığı DB'de zorlanır; `tr_normalize()` ile Türkçe karakter duyarsız arama anahtarı.
3. **Eksik veri:** `NULL` = bilinmiyor (yer tutucu yok); `missing_fields` / `completeness` tetikleyiciyle tutulur; villa/müstakilde kat "uygulanamaz". Doldurma DB'de yapılmaz.
4. **Sert / yumuşak kısıt:** imkânsız değer `CHECK` ile reddedilir; şüpheli değer işaretlenir. Fiyat uç değerleri Hesaplayıcı tarafından işaretlenir; kayıt silinmez.
5. **Hedef değişken:** `coalesce(final_price, price)`; `target_kind` hangisini söyler. Para birimi şimdilik yalnızca TRY.
6. **Model sürümleri değişmez:** taslak dışında tanım alanları kilitli; aktifleştirme en az bir doğrulama metriği ister; geri alma = eski sürümü yeniden aktifleştirmek.
7. **Tahmin geçmişi ekleme-yalnız:** girdi anlık görüntüsü, eksik/doldurulan alanlar, güven aralığı, model sürümü ve özellik katkıları saklanır; yazım yalnızca `service_role`.
8. **Güvenlik:** her tabloda RLS; herkes `homeowner` başlar, rolü yalnızca yönetici değiştirir; rol yardımcıları API'ye kapalı `app_private` şemasında; tek ofis varsayımı.
9. **Ölçek:** bileşik/kısmi/trigram/BRIN indeksler; mahalle bazlı m² özeti materialized view; büyürse aylık bölümleme ve "genişlet → taşı → daralt" göç kalıbı.
10. **Depo gizliliği:** depo herkese açık; Supabase proje kimliği ve kişisel e-posta adresi depoya konmadı.

## 5. Doğrulama durumu (dürüst)

| Parça | Durum |
|---|---|
| Migration'lar | Uzak projeye **uygulandı**; 9 sürüm kayıtlı ve yerel dosyalarla aynı |
| Tetikleyiciler, sert kısıtlar, görünümler | Geri alınan işlemde senaryolarla **çalıştırıldı, geçti** (konum türetme, kalite bayrakları, fiyat geçmişi, ilan yaşam döngüsü, eğitim görünümü) |
| Model akışı | Metriksiz aktifleştirme reddi, aktifleştirme, tanım kilidi, geri alma, append-only tahmin: **geçti** |
| RLS | Ev sahibi, danışman (ilan ekleme/okuma, rol yükseltme reddi) ve anonim senaryoları **geçti**. **Yönetici (admin) politikaları, içe aktarma tabloları ve sokak ekleme politikası ayrıca denenmedi** |
| Güvenlik denetimi | 0 bulgu (rol yardımcıları taşındıktan sonra) |
| Analitik özet | Boş veride yenileme çağrısı hatasız çalıştı; gerçek veriyle denenmedi |
| Yük / performans | **Denenmedi** (DB boş; "kullanılmayan indeks" bulguları bu yüzden beklenen) |
| Hesaplayıcı yazma yolu | Gerçek DB'de, her iki rolle, **geri alınan işlemde geçti** (model kaydı/aktifleştirme/geri alma, tahmin + katkı yazımı, uç değer bayrakları, okuma SQL'leri). **Sürücü (psycopg) düzeyi denenmedi**: SQL anlamı doğrulandı, parametre uyarlaması değil |
| `models` Storage kovası | Uygulandı; `service_role` yazıp okudu, `anon`/`authenticated` erişemedi (SQL düzeyinde, geri alınan işlemde). Storage REST ile gerçek dosya yükleme **denenmedi** |
| `seed.sql` | Yalnızca yerel geliştirme için; uzak projeye **yüklenmedi**, SQL'i bu ortamda çalıştırılmadı |

## 6. Açık maddeler

1. İlçe/mahalle/sokak verisinin resmi kaynaktan (UAVT/AKS) yüklenmesi; staging tabloları hazır, yükleme betiği yok.
2. İlk yönetici atanması (kayıttan sonra tek SQL).
3. ~~Model dosyası kovası (`models/`)~~ → **tamamlandı** (2026-12-02). Kalan: Storage REST ile gerçek yükleme denemesi (Hesaplayıcı tarafı, anahtar gerekir).
4. Hesaplayıcı'nın DB rolü kararı (RLS/`BYPASSRLS` notları için `roller-arasi-talimatlar.md` 1.3). Özel rol denenmedi.
5. ~~Hesaplayıcı yazma yolunun gerçek DB'de testi~~ → **tamamlandı** (SQL düzeyinde, 2026-12-02). Kalan: gerçek psycopg bağlantısıyla ilk çalıştırma.
6. Mahalle özetinin düzenli yenilenmesi için `pg_cron` zamanlaması (yorum olarak hazır, kurulmadı).
7. Çoklu tablo yazımı için RPC (taşınmaz + ilan).
8. Gerekirse çok ofisli yapı (`organization_id`) ve çoklu para birimi (kur tablosu).
9. Aynı mahallede aynı adlı sokak çıkarsa `streets_neighborhood_name_key` gevşetilmeli.
10. Yönetici ve içe aktarma politikalarının test edilmesi.
