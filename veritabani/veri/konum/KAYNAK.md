# Konum verisi — kaynak ve lisans

**Dosya:** `mahalleler.csv` · 81 il · 973 ilçe · 73.299 mahalle/köy · sütunlar: `plaka, il, ilce, mahalle, posta_kodu`

## Kaynak
- **Birincil kaynak:** PTT posta kodu listesi (`postakodu.ptt.gov.tr`, resmî).
- **Alındığı yer:** [`turkey-neighbourhoods`](https://github.com/muratgozel/turkey-neighbourhoods) npm paketi, sürüm **4.0.3** (son güncelleme **2024-03-31**), `src/data/neighbourhoods.json`. Paket bu veriyi PTT listesinden üretir.
- **Lisans:** MIT (aşağıda). Veri PTT'nin kamuya açık listesinden türetilmiştir.

## Yapılan dönüşümler (`veritabani/betikler/konum_hazirla.py`)
- "Mah" → "Mahallesi"; çoklu boşluk → tek boşluk.
- Parantez içi ve noktadan sonraki ilk harf Türkçe kurallarla büyütüldü: "Yeşiltepe Mah (koçaklı Köyü)" → "Yeşiltepe Mahallesi (Koçaklı Köyü)".
- Parantezdeki eski köy/belde adı korundu (aynı ilçede aynı adlı mahalleleri ayırır).
- DB benzersizlik anahtarına (`tr_normalize`) göre tekrar edenler tek kayda indirildi (kaynakta 1 yazım tekrarı: İskilip "Cuhalar"/"Çuhalar" → "Çuhalar").

## Güncelleme
PTT listesi değiştikçe (mahalle birleşmesi/yeni mahalle):
1. `https://postakodu.ptt.gov.tr/Dosyalar/pk_list.zip` indir, içindeki `.xlsx`'i çıkar.
2. `pip install openpyxl` → `python veritabani/betikler/konum_hazirla.py --ptt-xlsx <yol>.xlsx`
3. `python veritabani/betikler/konum_yukle.py` — yalnızca **yeni** adlar eklenir; var olanlar silinmez/değişmez.

## Lisans metni (turkey-neighbourhoods)

```
MIT License

Copyright (c) 2020 Murat Gözel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
