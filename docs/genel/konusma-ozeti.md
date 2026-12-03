# Genel Bağlam Konuşması — Özet

Rol: **Genel / yönlendirme** (üç rolden hiçbiri değil) · Tarih: 2026-12-03 · Durum: **bağlam ve kılavuz yazıldı; kod üretilmedi**

## 1. Görev

Projenin başlangıç bağlamını ve üç rolü (web tasarımcısı, veri tabanı geliştiricisi, hesaplayıcı) tanımlamak; diğer rollerin dosyalarını yükledikten sonra projeyi bütün olarak anlatan bir üst kılavuz eklemek.

## 2. Kullanıcı kararları / istekleri

| Konu | İstek |
|---|---|
| Projenin tanımı | Tahminle fiyat koyan ev sahiplerine, veri ve hesaplamalarla tutarlı fiyat öneren emlak ofisi uygulaması; web + veri tabanı; üç rol |
| Rol kullanımı | Farklı konuşmalarda rol belirtildiğinde uygun rolle çalışılır; bağlam tazelemek için ilk mesaj okunur |
| Belge | Önceki yanıttan bir Claude Doc oluşturuldu |
| Depoya yükleme (2026-12-03) | Bu konuşmanın dosyaları, diğer rollere talimatlar ve özet `YZ-Proje-Alpha` deposuna; kendi dosyam üst kılavuz olarak |

## 3. Yapılanlar

1. Başlangıç bağlamı ve roller özetlendi.
2. Bu özetten bir **Claude Doc** oluşturuldu. Doc özel bir bağlantıda durur; depo herkese açık olduğu için bağlantısı **depoya konmadı**. Aynı içeriğin düz metin hâli [`YZ-Proje-Alpha-Baglam-ve-Roller.md`](YZ-Proje-Alpha-Baglam-ve-Roller.md) olarak eklendi.
3. Depodaki diğer rollerin belgeleri okundu (`docs/veritabani/`, `docs/hesaplayici/`); bu belgeler **değiştirilmedi**.
4. Eklenenler: [`kilavuz.md`](kilavuz.md) (üst kılavuz), [`roller-arasi-talimatlar.md`](roller-arasi-talimatlar.md), bu özet; kök `README.md` tablosuna `docs/genel/` satırı.

## 4. Doğrulama durumu (dürüst)

- Kılavuzdaki durum bilgileri **yeniden doğrulanmadı**: depodaki belgelerin 2026-12-02 tarihli hâlinden aktarıldı. Canlı Supabase projesine veya servislere bu konuşmada **bağlanılmadı**, kod çalıştırılmadı.
- Web tasarımcısı rolü için depoda henüz dosya yok; bölüm "başlanmadı" olarak yazıldı.

## 5. Açık maddeler

1. Web teknolojisi ve barındırma kararı (kullanıcı).
2. Web tasarımcısı konuşmasının başlatılması ve `web/`, `docs/web/` klasörlerinin açılması.
3. Roller ilerledikçe `kilavuz.md` bölüm 4'ün (durum tablosu) güncellenmesi.
