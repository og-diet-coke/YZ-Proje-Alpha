/** Türkçe sayı / para / tarih biçimleri. Tek yerde — arayüzün her yeri buradan biçimler. */

const tl = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const tlKisa = new Intl.NumberFormat("tr-TR", {
  style: "currency", currency: "TRY", notation: "compact", maximumFractionDigits: 2,
});
const sayi = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const tarih = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

export const formatTL = (v: number) => tl.format(v);
/** 7.980.405 → "₺7,98 Mn" */
export const formatTLKisa = (v: number) => tlKisa.format(v);
export const formatSayi = (v: number) => sayi.format(v);
/** +16.3 → "+%16,3" (Türkçede yüzde işareti sayıdan önce gelir) */
export function formatYuzde(v: number): string {
  const isaret = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${isaret}%${sayi.format(Math.abs(v))}`;
}
/** İşaretli TL: +1.162.405 → "+₺1.162.405" */
export function formatTLIsaretli(v: number): string {
  const isaret = v > 0 ? "+" : v < 0 ? "−" : "";
  return isaret + tl.format(Math.abs(v));
}
export const formatTarih = (iso: string) => tarih.format(new Date(iso));
