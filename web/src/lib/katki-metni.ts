import type { Katki } from "./hesaplayici-types.ts";
import { formatSayi } from "./format.ts";

/** Katkı satırlarında ham kod (ör. "apartment", "neighborhood_id") yerine gösterilecek adlar. */
export type GorunenAdlar = { mahalle?: string; ilce?: string; tur?: string };

/** API'nin value_text / value_num alanlarını kullanıcıya okunur metne çevirir. */
export function gorunenDeger(c: Katki, uyarilar: string[], adlar: GorunenAdlar): string | null {
  switch (c.feature) {
    case "location": {
      // Model mahalleyi tanımıyorsa etki ilçe genelinden gelir — bunu açıkça yaz.
      const ilceGeneli = c.value_text === "district_id" || uyarilar.includes("unseen_neighborhood");
      if (ilceGeneli) return adlar.ilce ? `${adlar.ilce} geneli` : "İlçe geneli";
      return adlar.mahalle ?? null;
    }
    case "property_type":
      return adlar.tur ?? c.value_text;
    case "net_gross_ratio":
      return c.value_num === null ? null : `%${Math.round(c.value_num * 100)}`;
    case "gross_area":
      return c.value_num === null ? null : `${formatSayi(c.value_num)} m²`;
    case "building_age":
      return c.value_num === null ? null : `${formatSayi(c.value_num)} yıl`;
    case "floor":
      if (c.value_num === null) return c.value_text; // "bilinmiyor" / "uygulanamaz"
      if (c.value_num < 0) return `Bodrum (${formatSayi(c.value_num)})`;
      return c.value_num === 0 ? "Zemin kat" : `${formatSayi(c.value_num)}. kat`;
    default:
      return c.value_text ?? (c.value_num === null ? null : formatSayi(c.value_num));
  }
}
