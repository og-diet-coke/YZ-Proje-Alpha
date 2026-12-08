# İlan verisi — kaynak ve lisans

## `izmir_2024_kaggle.csv` (eklenecek)
- **Kaynak:** Kaggle, "Izmir-House-Prices" — https://www.kaggle.com/datasets/furkanbt/izmir-house-prices
- **Lisans:** MIT (kullanıcı Kaggle sayfasından teyit etti, 2026-12-08). Telif sahibi: veri setinin Kaggle yazarı (furkanbt).
- **Dönem:** 2024 (Kaggle sayfası); dosyada tarih sütunu yok.
- **İçerik (inceleme çıktısı, 2026-12-08):** 5.841 satılık ilan · yalnızca İzmir · 30 ilçenin hepsi DB ile eşleşiyor (adlarda baş/son boşluk var).
  Sütunlar: `left` (taşınmaz türü: Daire, Villa, Müstakil…), `price` (TL), `room`, `salon`, `area` (m², brüt varsayıldı), `age`, `province`, `district`.
  Mahalle, kat, net alan ve ilan tarihi **yok**.
- **Kullanım (kullanıcı kararı 2026-12-08):** YALNIZCA Hesaplayıcı'nın başlangıç eğitim verisi; asıl veri web kurulunca kullanıcılardan gelecek. Fiyatlar TCMB KFE (İzmir) ile güncel düzeye taşınır (DB'ye ilan olarak yazılmaz; `properties.neighborhood_id` zorunlu olduğu için). Bkz. `docs/hesaplayici/konusma-ozeti.md`.

MIT lisansı gereği bu dosyayla birlikte telif bildirimi ve lisans metni korunur.
