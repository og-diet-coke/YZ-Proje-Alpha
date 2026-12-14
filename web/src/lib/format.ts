/** Türkçe sayı / para / tarih biçimleri. Tek yerde — arayüzün her yeri buradan biçimler. */

const tl = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const sayi = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const tarih = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

export const formatTL = (v: number) => tl.format(v);
const kisaSayi = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
/** 7.980.405 → "₺7,98 Mn"; 3.200.000 → "₺3,2 Mn".
 *  Intl'in "compact" gösterimi Node ile tarayıcıda farklı sonuç verebiliyor (ör. "3,20" / "3,2") →
 *  sunucuda çizilip tarayıcıda canlanan sayfada uyuşmazlık olmasın diye kısaltma elle yapılır. */
export function formatTLKisa(v: number): string {
  const m = Math.abs(v);
  const [bolen, ek] = m >= 1e9 ? [1e9, " Mr"] : m >= 1e6 ? [1e6, " Mn"] : m >= 1e3 ? [1e3, " B"] : [1, ""];
  return `${v < 0 ? "−" : ""}₺${kisaSayi.format(m / bolen)}${ek}`;
}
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
