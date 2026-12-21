import { formatTL, formatTLKisa } from "./format.ts";

/** Kiralık modül (2026-12-21). Kira önerisi Hesaplayıcı'da: satış tahmini × TCMB il kira/fiyat oranı
 *  (hesaplayici/src/alpha_calc/kira.py). Bir önerinin kira önerisi olduğu, Hesaplayıcı'nın her kira önerisine
 *  eklediği uyarıdan anlaşılır — böylece eski kayıtlar da (model sürümü okunamasa bile) doğru gösterilir. */
export const KIRA_UYARISI = "rent_from_sale_ratio";

export type Amac = "sale" | "rent";

export const kiraMi = (t: { warnings: string[] | null | undefined }) => (t.warnings ?? []).includes(KIRA_UYARISI);

/** Taşınmazın amacı: attributes.listing_intent ("rent" değilse satış). */
export const amacOku = (attributes: Record<string, unknown> | null | undefined): Amac =>
  attributes?.listing_intent === "rent" ? "rent" : "sale";

export const amacEtiketi = (a: Amac) => (a === "rent" ? "Kiralık" : "Satılık");

type OneriFiyati = { predicted_price: number; price_lower: number | null; price_upper: number | null; warnings: string[] | null };

/** Liste ve geçmiş satırları için kısa aralık. Satış: "₺6,3 Mn – ₺22,52 Mn"; kira: "₺12.036 – ₺33.039 / ay"
 *  (kirada "B" kısaltması okunaksız olduğu için tam sayı). */
export function oneriAraligi(p: OneriFiyati): string {
  const kira = kiraMi(p);
  const bicim = kira ? formatTL : formatTLKisa;
  const metin = p.price_lower !== null && p.price_upper !== null
    ? `${bicim(p.price_lower)} – ${bicim(p.price_upper)}`
    : bicim(p.predicted_price);
  return kira ? `${metin} / ay` : metin;
}

/** İki öneri karşılaştırılabilir mi? Satış fiyatı ile aylık kira arasında yüzde değişim anlamsız. */
export const ayniTurMu = (a: OneriFiyati, b: OneriFiyati) => kiraMi(a) === kiraMi(b);
