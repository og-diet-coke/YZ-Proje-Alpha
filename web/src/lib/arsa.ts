/** Arsa (property_type_code = "land"): bina değil → kat/yaş/net alan sorulmaz; alan "arsa alanı" (gross_area_m2).
 *  Arsaya özgü bilgiler properties.attributes içinde. Değerler DB tetikleyicisi trg_25_properties_guard ile AYNI
 *  (göç 20261216170109_land_property_type). Fiyat önerisi henüz yok (arsa verisi yok). */
export const ARSA = "land";

export const IMAR_DURUMLARI = [
  { deger: "konut", ad: "Konut imarlı" },
  { deger: "ticari", ad: "Ticari imarlı" },
  { deger: "konut_ticari", ad: "Konut + ticari imarlı" },
  { deger: "sanayi", ad: "Sanayi imarlı" },
  { deger: "turizm", ad: "Turizm imarlı" },
  { deger: "tarla", ad: "Tarla" },
  { deger: "bag_bahce", ad: "Bağ / bahçe" },
  { deger: "zeytinlik", ad: "Zeytinlik" },
  { deger: "imarsiz", ad: "İmarsız / diğer" },
] as const;
export type ImarDurumu = (typeof IMAR_DURUMLARI)[number]["deger"];

export const TAPU_TURLERI = [
  { deger: "mustakil", ad: "Müstakil tapu" },
  { deger: "hisseli", ad: "Hisseli tapu" },
] as const;

/** attributes içindeki arsa anahtarları (tür arsadan başka bir şeye çevrilirse silinir). */
export const ARSA_ANAHTARLARI = ["arsa_imar", "arsa_emsal", "arsa_yola_cephe", "arsa_tapu"] as const;

export type ArsaBilgisi = {
  arsa_imar?: ImarDurumu;
  arsa_emsal?: number;
  arsa_yola_cephe?: boolean;
  arsa_tapu?: "mustakil" | "hisseli";
};

/** attributes jsonb'sinden güvenli okuma (bilinmeyen değerler yok sayılır). */
export function arsaBilgisiOku(a: Record<string, unknown> | null | undefined): ArsaBilgisi {
  const x = a ?? {};
  const imar = IMAR_DURUMLARI.find((i) => i.deger === x.arsa_imar)?.deger;
  const tapu = TAPU_TURLERI.find((i) => i.deger === x.arsa_tapu)?.deger;
  return {
    arsa_imar: imar,
    arsa_emsal: typeof x.arsa_emsal === "number" ? x.arsa_emsal : undefined,
    arsa_yola_cephe: typeof x.arsa_yola_cephe === "boolean" ? x.arsa_yola_cephe : undefined,
    arsa_tapu: tapu,
  };
}

export const imarAdi = (v?: string) => IMAR_DURUMLARI.find((i) => i.deger === v)?.ad;
export const tapuAdi = (v?: string) => TAPU_TURLERI.find((i) => i.deger === v)?.ad;

/** Kayıttaki attributes ile formdan gelen arsa bilgisini birleştir: arsa değilse arsa anahtarları silinir. */
export function niteliklerBirlestir(
  mevcut: Record<string, unknown> | null | undefined, arsaMi: boolean, arsa: ArsaBilgisi, amac: string,
): Record<string, unknown> {
  const sonuc: Record<string, unknown> = { ...(mevcut ?? {}) };
  for (const k of ARSA_ANAHTARLARI) delete sonuc[k];
  sonuc.listing_intent = amac;
  if (arsaMi) for (const [k, v] of Object.entries(arsa)) if (v !== undefined) sonuc[k] = v;
  return sonuc;
}
