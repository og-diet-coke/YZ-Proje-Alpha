/** Geri bildirim anketi — soru seti ve doğrulama. Sunucuya bağımlı değil (test edilebilir).
 *  Soru seti değişirse FORM_SURUMU artırılır; yanıtlar DB'de (public.feedback) sürümüyle saklanır. */

export const FORM_SURUMU = "v1";

type Secmeli = { kod: string; tur: "tek" | "coklu"; soru: string; secenekler: [string, string][] };
type Metin = { kod: string; tur: "metin"; soru: string; ipucu?: string };
export type Soru = Secmeli | Metin;

export const SORULAR: Soru[] = [
  { kod: "genel", tur: "tek", soru: "Siteden genel olarak ne kadar memnun kaldınız?",
    secenekler: [["5", "Çok memnun"], ["4", "Memnun"], ["3", "Kararsız"], ["2", "Memnun değil"], ["1", "Hiç memnun değil"]] },
  { kod: "hiz", tur: "tek", soru: "Sayfalar ne kadar hızlı açıldı?",
    secenekler: [["hizli", "Hızlı"], ["idare", "İdare eder"], ["yavas", "Yavaş"], ["cok_yavas", "Çok yavaş"]] },
  { kod: "yavas_yerler", tur: "metin", soru: "Özellikle yavaş gelen bir yer oldu mu?", ipucu: "ör. ilk fiyat önerisi, giriş, taşınmaz sayfası" },
  { kod: "fiyat", tur: "tek", soru: "Önerilen fiyat aralığı size makul geldi mi?",
    secenekler: [["evet", "Evet"], ["kismen", "Kısmen"], ["hayir", "Hayır"], ["bilmiyorum", "Bilmiyorum"]] },
  { kod: "anlasilir", tur: "tek", soru: "\"Fiyatı ne etkiledi?\" açıklaması anlaşılır mıydı?",
    secenekler: [["evet", "Evet"], ["kismen", "Kısmen"], ["hayir", "Hayır"], ["bakmadim", "Bakmadım"]] },
  { kod: "hatalar", tur: "metin", soru: "Karşılaştığınız hata veya tuhaflık oldu mu?",
    ipucu: "Ne yaparken oldu, ekranda ne yazıyordu? (şifre gibi gizli bilgi yazmayın)" },
  { kod: "ozellikler", tur: "coklu", soru: "Hangilerinin eklenmesini istersiniz? (birden fazla seçebilirsiniz)",
    secenekler: [
      ["kiralik", "Kiralık fiyat önerisi"],
      ["fiyat_gecmisi", "Bölgedeki fiyatların zaman içindeki değişimi"],
      ["alici_modulu", "Ev almak / kiralamak isteyenler için arama"],
      ["iletisim", "Ev sahibiyle iletişime geçebilme"],
      ["karsilastirma", "Benzer evlerle karşılaştırma"],
      ["bildirim", "Fiyat değişince e-posta bildirimi"],
    ] },
  { kod: "ozellik_diger", tur: "metin", soru: "Başka ne eklenmesini isterdiniz?" },
  { kod: "gorunum", tur: "tek", soru: "Görünümü özelleştirebilmek ister miydiniz? (ör. koyu tema, yazı boyutu)",
    secenekler: [["evet", "Evet"], ["hayir", "Hayır"], ["fark_etmez", "Fark etmez"]] },
  { kod: "cihaz", tur: "coklu", soru: "Siteyi hangi cihazlarda kullandınız?",
    secenekler: [["telefon", "Telefon"], ["bilgisayar", "Bilgisayar"], ["tablet", "Tablet"]] },
  { kod: "diger", tur: "metin", soru: "Eklemek istediğiniz başka bir şey var mı?" },
];

export const METIN_SINIRI = 1000;

export type Yanitlar = Record<string, string | string[]>;

/** FormData → yalnızca bilinen sorular ve geçerli seçenekler; boşlar atılır. Hepsi boşsa hata. */
export function yanitlariTopla(fd: FormData): { ok: true; yanitlar: Yanitlar } | { ok: false; hata: string } {
  const y: Yanitlar = {};
  for (const s of SORULAR) {
    if (s.tur === "metin") {
      const v = String(fd.get(s.kod) ?? "").replace(/\s+/g, " ").trim();
      if (v.length > METIN_SINIRI) return { ok: false, hata: `Yanıtlar en fazla ${METIN_SINIRI} karakter olabilir.` };
      if (v) y[s.kod] = v;
    } else {
      const gecerli = new Set(s.secenekler.map(([k]) => k));
      const secilen = fd.getAll(s.kod).map(String).filter((v) => gecerli.has(v));
      if (s.tur === "tek" && secilen[0]) y[s.kod] = secilen[0];
      if (s.tur === "coklu" && secilen.length) y[s.kod] = [...new Set(secilen)];
    }
  }
  if (Object.keys(y).length === 0) return { ok: false, hata: "Göndermeden önce en az bir soruyu yanıtlayın." };
  return { ok: true, yanitlar: y };
}
