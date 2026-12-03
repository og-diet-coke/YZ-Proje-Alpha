# Genel Konuşma → Tüm Roller: Talimatlar

Kaynak: genel bağlam konuşması · Tarih: 2026-12-03 · Üst kılavuz: [`kilavuz.md`](kilavuz.md)

Bu belge yeni bir şey icat etmez; rollerin kendi belgelerindeki sözleşmeleri (2026-12-02) rol bazında toplar ve eksik kalan işleri gösterir. Çelişki olursa **ilgili rolün kendi belgesi** esas alınır.

---

## 1. Web tasarımcısı için (öncelikli: henüz başlanmadı)

**Başlangıç:** `web/` klasörü aç; kökteki `README.md` tablosuna ekle; `docs/web/` altında kendi talimat ve özet belgelerini tut.

**Önce oku**
- DB sözleşmesi: [`docs/veritabani/roller-arasi-talimatlar.md`](../veritabani/roller-arasi-talimatlar.md) bölüm 2 (roller, yetki tablosu, konum seçici, form, ilan/fiyat, tahmin ekranı).
- API sözleşmesi: [`docs/hesaplayici/roller-arasi-talimatlar.md`](../hesaplayici/roller-arasi-talimatlar.md) bölüm 2 (`POST /v1/predict`, uyarı kodları, katkı grupları).

**Kullanıcıdan karar alınacaklar** (henüz verilmedi; varsayma, sor)
- Web teknolojisi (çatı/framework, barındırma).
- Danışman ve ev sahibi akışlarının ilk sürümdeki kapsamı.

**Tasarım gereklilikleri (başlangıç tanımından)**
- Danışman ve ev sahibi için ayrı akışlar; rol `profiles.role` okunarak ayrılır. Arayüzde rol gizleme **güvenlik değildir**; yetki RLS'tedir.
- Anlaşılır tahmin ekranı: fiyat, aralık, güven düzeyi, **özellik katkıları** (TL ve %), "bu değer tahmin edildi" rozeti, düşük güven durumu.
- Türkçe arayüz; para `Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' })`; mobil uyum; erişilebilirlik.
- Model yoksa API `503 no_model` döner → hata değil **"veri toplanıyor"** ekranı.
- Veri yokken (şu an yalnızca 81 il) konum seçici için **boş durum** tasarla.
- Eksik alan boş bırakılır (NULL); yer tutucu (`0`, `-1`) gönderilmez. Villa/müstakil evde kat alanı gizlenir.
- Tahmin DB'ye henüz kaydedilmiyor; sonucu **API yanıtından** göster.
- Taban URL ve anahtarlar yapılandırılabilir olsun; yalnızca yayımlanabilir (anon/publishable) anahtar tarayıcıya gider.

**Web'den DB/Hesaplayıcı'ya iletilecek olası istekler** (ihtiyaç doğarsa ilgili rolün belgesine not düş): bölge özeti için görünüm/RPC (`analytics` şeması API'ye kapalı), taşınmaz + ilan birlikte yazımı için RPC, kimlik doğrulama için JWT akışı.

## 2. Veri tabanı geliştiricisi için

- Açık işler (kendi özetinden): UAVT/AKS konum verisi yükleme betiği; ilk yönetici atama; yönetici ve içe aktarma politikalarının testi; `pg_cron` ile mahalle özeti yenileme; çoklu tablo yazımı için RPC.
- Web tasarımcısı başladığında: konum seçici için gerçek ilçe/mahalle verisi **ilk bağımlılıktır**; yükleme yolunu önceliklendir.
- Şema değişikliği → önce `docs/veritabani/` notu → migration → Hesaplayıcı'ya "yeni model sürümü gerekir" bildirimi.

## 3. Hesaplayıcı için

- Açık işler (kendi özetinden): gerçek psycopg bağlantısıyla ilk çalıştırma; özel DB rolü kararı sonrası yetki denemesi; Supabase JWT doğrulaması; tahmin kaydının (`write_prediction`) API'ye bağlanması; `property_id` ile tahmin; `scripts/train_from_db.py` ve zamanlanmış `flag_outliers`.
- API sözleşmesi (alan adları, uyarı kodları, katkı grupları) web ile paylaşılan **bağlayıcı yüzeydir**; değişirse web'in belgesine önce not düş.
- Gerçek veri gelene kadar doğruluk rakamlarını "sentetik veri" etiketiyle ver.

## 4. Üç rol için ortak

- Kendi rolünün dışındaki dosyalara dokunma; istek varsa ilgili `docs/` belgesine yaz.
- Depo herkese açık: gizli anahtar, bağlantı dizesi, kişisel veri commit'leme.
- "Denendi / denenmedi / varsayıldı" ayrımını koru; test edilmeyeni test edilmiş gibi yazma.
