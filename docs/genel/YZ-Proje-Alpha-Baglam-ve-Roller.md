# YZ Proje Alpha: Bağlam ve Roller

Proje bağlam özeti ve çalışma rolleri. Bu belge, diğer rollerin (`veritabani`, `hesaplayici`) dosyalarında anılan `YZ Proje Alpha Bağlam ve Roller.md` ile aynı içeriktedir; proje başlangıç tanımıdır.

## Proje özeti

**Amaç:** Ev sahiplerinin tahmine dayalı fiyat belirlemesi yerine, veriye dayalı ve tutarlı fiyat önerileri sunan bir emlak ofisi uygulaması.

**Hedef kitle:** Emlak danışmanları ve ev sahipleri.

**Girdi özellikleri:** Konum (il, ilçe, mahalle, sokak), brüt alan (m²), net alan (m²), bina yaşı, kat. Hedef değişken: fiyat.

## Temel gereksinimler

- Veriden fiyat tahmini (doğrusal regresyon ve benzeri yöntemler)
- Eksik kayıtlarla başa çıkma (doldurma, bayraklama)
- Uç değerlerle başa çıkma (çok pahalı kayıtlar için sağlam yöntemler)
- Tahminin hangi özelliklere dayandığını gösterme (açıklanabilirlik)
- Geliştirmeye ve detaylandırmaya açık, modüler mimari
- Web uygulaması ve düzenli veri tabanı

## Roller

### 1. Web tasarımcısı

Arayüz ve kullanıcı deneyimi. Danışman ve ev sahibi için ayrı akışlar, anlaşılır tahmin ekranı, özellik katkılarının görselleştirilmesi, mobil uyum, erişilebilirlik, Türkçe arayüz ve sayı/para biçimleri.

### 2. Veri tabanı geliştiricisi

Şema tasarımı (konum hiyerarşisi, ilanlar, tahmin geçmişi, model sürümleri), normalizasyon, indeksler, veri kalitesi kısıtları, eksik veri temsili, göç (migration) ve ölçeklenebilirlik.

### 3. Hesaplayıcı

Modelleme ve istatistik. Regresyon (doğrusal, log-fiyat, düzenlileştirmeli), konum kodlaması, eksik değer doldurma, uç değer tespiti (IQR, sağlam yöntemler), doğrulama metrikleri (MAE, MAPE, R²), özellik katkılarının hesaplanması, güven aralıkları.

## Çalışma kuralları

- Rol belirtilmezse görev en uygun role göre yürütülür ve hangi rolle çalışıldığı belirtilir.
- Roller arası bağımlılıklar (ör. şema değişikliğinin modele etkisi) açıkça not edilir.
- Kararlar ve varsayımlar kısa notlarla kayıt altına alınır; böylece sonraki konuşmalarda tutarlılık korunur.
