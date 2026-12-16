/** Görünüm tercihleri (tema + yazı boyutu). Çerezde tutulur → sunucu <html>'e doğru özniteliği yazar, sayfa
 *  yüklenirken renk "yanıp sönmez". Kişisel veri değildir; yalnızca bu tarayıcıda geçerlidir. */
export const TEMALAR = [
  { deger: "acik", ad: "Açık", aciklama: "Varsayılan görünüm.", renkler: ["#f7f8f7", "#ffffff", "#1f6f5f"] },
  { deger: "karanlik", ad: "Karanlık", aciklama: "Koyu zemin, açık yazı. Gece kullanımı için.", renkler: ["#141211", "#1f1c1a", "#6cc9b3"] },
  { deger: "sistem", ad: "Cihaza göre", aciklama: "Cihazınız karanlık moddaysa karanlık, değilse açık.", renkler: ["#f7f8f7", "#141211", "#1f6f5f"] },
  { deger: "retro", ad: "Retro", aciklama: "2000'lerin başındaki sitelerin görünümü.", renkler: ["#d4d0c8", "#0a246a", "#ece9d8"] },
  { deger: "softclub", ad: "Soft club", aciklama: "Gen X soft club: buzlu cam, açık mavi ve gümüş; sakin, 2000 dolayı elektronik havası.", renkler: ["#e9f2f8", "#ffffff", "#3a97c8"] },
  { deger: "cember", ad: "Mavi çember", aciklama: "Low Culture (2002) esinli: düz açık mavi zemin, ince beyaz çerçeve, el çizimi halkalar, aralıklı büyük harfler.", renkler: ["#99ccff", "#ffffff", "#a0613a"] },
  { deger: "piksel", ad: "Piksel haber", aciklama: "Wired News (2002) esinli: sarı menü sekmeleri, piksel yazılı başlıklar, camgöbeği bölüm şeritleri, kesik çizgili kutular.", renkler: ["#000000", "#ffcc00", "#009999"] },
  { deger: "sorf", ad: "Sörf istasyonu", aciklama: "Surfstation (2002) esinli: turkuaz üçgen desen, beyaz panolar, kırmızı başlık bandı, küçük harfli etiketler.", renkler: ["#4fb3dc", "#ffffff", "#ff3300"] },
  { deger: "y2k", ad: "Y2K", aciklama: "Y2K fütürizmi: krom düğmeler, yanardöner başlıklar, neon ışıklı koyu zemin.", renkler: ["#07061a", "#c9d0de", "#ff4fd8"] },
] as const;
export const YAZI_BOYUTLARI = [
  { deger: "normal", ad: "Normal" },
  { deger: "buyuk", ad: "Büyük" },
  { deger: "cok-buyuk", ad: "Çok büyük" },
] as const;

export type Tema = (typeof TEMALAR)[number]["deger"];
export type YaziBoyutu = (typeof YAZI_BOYUTLARI)[number]["deger"];

export const TEMA_CEREZI = "gorunum_tema";
export const YAZI_CEREZI = "gorunum_yazi";

export function temaCoz(v: string | undefined): Tema {
  return TEMALAR.some((t) => t.deger === v) ? (v as Tema) : "acik";
}
export function yaziCoz(v: string | undefined): YaziBoyutu {
  return YAZI_BOYUTLARI.some((t) => t.deger === v) ? (v as YaziBoyutu) : "normal";
}
