# İlan verisi — kaynak ve lisans

## `izmir_2024_kaggle.csv` (kullanıcı tarafından eklendi 2026-12-08)
- **Kaynak:** Kaggle, "Izmir-House-Prices" — https://www.kaggle.com/datasets/furkanbt/izmir-house-prices
- **Lisans:** MIT (kullanıcı Kaggle sayfasından teyit etti, 2026-12-08). Telif sahibi: veri setinin Kaggle yazarı (furkanbt).
- **Dönem:** 2024 (Kaggle sayfası); dosyada tarih sütunu yok.
- **İçerik (inceleme çıktısı, 2026-12-08):** 5.841 satılık ilan · yalnızca İzmir · 30 ilçenin hepsi DB ile eşleşiyor (adlarda baş/son boşluk var).
  Sütunlar: `left` (taşınmaz türü: Daire, Villa, Müstakil…), `price` (TL), `room`, `salon`, `area` (m², brüt varsayıldı), `age`, `province`, `district`.
  Mahalle, kat, net alan ve ilan tarihi **yok**.
- **Kullanım (kullanıcı kararı 2026-12-08):** YALNIZCA Hesaplayıcı'nın başlangıç eğitim verisi; asıl veri web kurulunca kullanıcılardan gelecek. Fiyatlar TCMB KFE (İzmir) ile güncel düzeye taşınır (DB'ye ilan olarak yazılmaz; `properties.neighborhood_id` zorunlu olduğu için). Bkz. `docs/hesaplayici/konusma-ozeti.md`.

`izmir_ilce_kimlikleri.csv`: uzak projedeki İzmir `districts.id` anlık görüntüsü (2026-12-08); yeni bir DB'de kimlikler farklı olabilir → `train_izmir.py` DB erişimi varsa kimlikleri DB'den okur.

MIT lisansı gereği bu dosyayla birlikte telif bildirimi ve lisans metni korunur.

## Fiyat düzeyi güncellemesi (TCMB Konut Fiyat Endeksi, İzmir, 2023=100)
Veri setinde ilan tarihi yok; "2024" kabul edilir ve **2024 ortalaması** referans alınır.

| Nokta | Değer | Kaynak / hesap |
|---|---|---|
| Aralık 2025 | 199,2 (yıllık +%30,8) | Haber, TCMB bülteni aktarımı |
| Aralık 2024 | ≈ 152,3 | 199,2 / 1,308 |
| Aralık 2023 | ≈ 121,6 | 152,3 / 1,252 (Aralık 2024 yıllık +%25,2) |
| 2024 ortalaması | ≈ 137,7 | Aralık 2023'ten aylık eşit büyüme varsayımıyla |
| Ağustos 2026 | 229,6 (yıllık +%23,3) | Haber, TCMB bülteni aktarımı |
| Ekim 2026 | ≈ 230,5 | Eylül +%1,0, Ekim −%0,6 |

**Çarpan ≈ 1,674** (230,5 / 137,7). Veri yılın başına aitse ≈1,89, sonuna aitse ≈1,51 olurdu → bu belirsizlik
modelin aralığına ayrıca yansıtılmaz, ekranda "2024 ilanlarından, KFE ile güncellendi" notuyla belirtilir.
Rakamlar haber kaynaklarından derlendi; TCMB EVDS (`TP.KFE.TR31`) bu ortamdan erişilemedi — fırsat olunca resmî seriden teyit edilmeli.
