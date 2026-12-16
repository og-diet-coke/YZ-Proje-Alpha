import { formatSayi } from "./format.ts";
import { ARSA, arsaBilgisiOku, imarAdi, tapuAdi } from "./arsa.ts";

/** Liste kartı ve sayfa başlığı: kolay karışmayan, okunur taşınmaz tanımı. */

export type OzetGirdisi = {
  title: string | null;
  gross_area_m2: number | null;
  net_area_m2: number | null;
  building_age: number | null;
  floor: number | null;
  building_total_floors: number | null;
  property_type_code?: string | null;
  attributes?: Record<string, unknown> | null;
};

/** Kullanıcının verdiği ad; yoksa "Alacamescit Mahallesi · Daire". */
export function tasinmazBasligi(t: Pick<OzetGirdisi, "title">, mahalle?: string, tur?: string): string {
  if (t.title && t.title.trim()) return t.title.trim();
  return [mahalle, tur].filter(Boolean).join(" · ") || "Taşınmaz";
}

function katMetni(floor: number | null, toplam: number | null): string | null {
  if (floor === null) return null;
  const kat = floor < 0 ? `bodrum (${formatSayi(floor)})` : floor === 0 ? "zemin kat" : `${formatSayi(floor)}. kat`;
  return toplam ? `${kat} / ${formatSayi(toplam)} katlı` : kat;
}

/** "100 m² brüt · 93 m² net · 30 yaşında · 2. kat / 6 katlı" — iki benzer taşınmazı ayırt etmeye yarar. */
export function ozellikOzeti(t: OzetGirdisi, katUygulanir = true): string {
  if (t.property_type_code === ARSA) {
    // "5.000 m² arsa · Tarla · Hisseli tapu"
    const a = arsaBilgisiOku(t.attributes);
    return [t.gross_area_m2 !== null ? `${formatSayi(t.gross_area_m2)} m² arsa` : null, imarAdi(a.arsa_imar), tapuAdi(a.arsa_tapu)]
      .filter(Boolean).join(" · ");
  }
  const parcalar = [
    t.gross_area_m2 !== null ? `${formatSayi(t.gross_area_m2)} m² brüt` : null,
    t.net_area_m2 !== null ? `${formatSayi(t.net_area_m2)} m² net` : null,
    t.building_age !== null ? (t.building_age === 0 ? "yeni bina" : `${formatSayi(t.building_age)} yaşında`) : null,
    katUygulanir ? katMetni(t.floor, t.building_total_floors) : null,
  ];
  return parcalar.filter(Boolean).join(" · ");
}
