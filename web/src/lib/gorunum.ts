/** Görünüm tercihleri (tema + yazı boyutu). Çerezde tutulur → sunucu <html>'e doğru özniteliği yazar, sayfa
 *  yüklenirken renk "yanıp sönmez". Kişisel veri değildir; yalnızca bu tarayıcıda geçerlidir. */
export const TEMALAR = [
  { deger: "acik", ad: "Açık", aciklama: "Varsayılan görünüm." },
  { deger: "karanlik", ad: "Karanlık", aciklama: "Koyu zemin, açık yazı. Gece kullanımı için." },
  { deger: "sistem", ad: "Cihaza göre", aciklama: "Cihazınız karanlık moddaysa karanlık, değilse açık." },
  { deger: "retro", ad: "Retro", aciklama: "2000'lerin başındaki sitelerin görünümü." },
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
