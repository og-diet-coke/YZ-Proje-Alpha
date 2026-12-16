import { z } from "zod";
import { ARSA, IMAR_DURUMLARI, TAPU_TURLERI } from "./arsa.ts";

/** Taşınmaz formu doğrulaması. DB'deki sert kuralların aynısı (properties_*_chk) — kullanıcıya erken ve Türkçe hata.
 *  Boş alan = bilinmiyor (NULL); yer tutucu (0, -1) gönderilmez. */
const bos = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : v);
const sayi = (min: number, max: number, mesaj: string) =>
  z.preprocess(bos, z.coerce.number({ error: "Sayı girin." }).min(min, mesaj).max(max, mesaj).optional());
const tamsayi = (min: number, max: number, mesaj: string) =>
  z.preprocess(bos, z.coerce.number({ error: "Sayı girin." }).int("Tam sayı girin.").min(min, mesaj).max(max, mesaj).optional());
const zorunluId = (mesaj: string) => z.preprocess(bos, z.coerce.number({ error: mesaj }).int().positive(mesaj));

/** Kullanıcının taşınmaza verdiği ad (isteğe bağlı). DB: properties_title_chk (boş olamaz, ≤80). */
export const baslikSema = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v),
  z.string().max(80, "Ad en fazla 80 karakter olabilir.").optional().transform((v) => (v ? v : undefined)),
);

export const KAT_UYGULANAMAZ = new Set(["villa", "detached_house"]);

/** Gerçekçi sınırlar — DB tetikleyicisi trg_25_properties_guard ve Hesaplayıcı ile AYNI (birini değiştirirken
 *  üçünü birlikte değiştir). Gerekçe: veritabani/supabase/migrations/20261216090421_properties_guard_street_name.sql */
export const EN_AZ_BRUT_M2 = 25;
export const EN_AZ_NET_M2 = 20;
/** Tarihi konut stoku olan iller (plaka): İstanbul, İzmir, Bursa, Edirne, Mardin, Karabük (Safranbolu), Antalya (Kaleiçi). */
export const TARIHI_ILLER = new Set([7, 16, 22, 34, 35, 47, 78]);
export const yasSiniri = (il?: number | null) => (il != null && TARIHI_ILLER.has(il) ? 150 : 100);

export const tasinmazSema = z
  .object({
    title: baslikSema,
    amac: z.enum(["sale"], { error: "Şimdilik yalnızca satılık taşınmazlar için fiyat önerisi verilebiliyor." }),
    property_type_code: z.string({ error: "Taşınmaz türünü seçin." }).min(1, "Taşınmaz türünü seçin."),
    province_id: zorunluId("İl seçin."),
    district_id: zorunluId("İlçe seçin."),
    neighborhood_id: zorunluId("Mahalle seçin."),
    street_name: z.preprocess(
      (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v),
      z.string().max(100, "Sokak adı en fazla 100 karakter olabilir.").optional().transform((v) => (v ? v : undefined)),
    ),
    gross_area_m2: sayi(EN_AZ_BRUT_M2, 99_999, `Brüt alan en az ${EN_AZ_BRUT_M2} m² olmalı (99.999 m²'ye kadar).`),
    net_area_m2: sayi(EN_AZ_NET_M2, 99_999, `Net alan en az ${EN_AZ_NET_M2} m² olmalı (99.999 m²'ye kadar).`),
    building_age: tamsayi(0, 150, "Bina yaşı 0 ile 150 arasında olmalı."),
    floor: tamsayi(-10, 150, "Kat −10 ile 150 arasında olmalı (bodrum için eksi, zemin için 0)."),
    building_total_floors: tamsayi(1, 150, "Bina kat sayısı 1 ile 150 arasında olmalı."),
    // Arsa (yalnızca tür "land" iken anlamlı; diğer türlerde atılır)
    arsa_imar: z.preprocess(bos, z.enum(IMAR_DURUMLARI.map((i) => i.deger), { error: "İmar durumunu seçin." }).optional()),
    arsa_emsal: sayi(0.05, 20, "Emsal 0,05 ile 20 arasında olmalı (ör. 0,30 ya da 1,50)."),
    arsa_yola_cephe: z.preprocess(bos, z.enum(["evet", "hayir"]).optional()).transform((v) => (v === undefined ? undefined : v === "evet")),
    arsa_tapu: z.preprocess(bos, z.enum(TAPU_TURLERI.map((i) => i.deger)).optional()),
  })
  .superRefine((d, ctx) => {
    if (d.property_type_code === ARSA) {
      if (d.gross_area_m2 === undefined) ctx.addIssue({ code: "custom", path: ["gross_area_m2"], message: "Arsa alanını girin." });
      if (d.arsa_imar === undefined) ctx.addIssue({ code: "custom", path: ["arsa_imar"], message: "İmar durumunu seçin." });
      return; // bina kuralları arsada uygulanmaz
    }
    if (d.gross_area_m2 === undefined && d.net_area_m2 === undefined) {
      ctx.addIssue({ code: "custom", path: ["gross_area_m2"], message: "Brüt veya net alandan en az birini girin." });
    }
    if (d.gross_area_m2 !== undefined && d.net_area_m2 !== undefined && d.net_area_m2 > d.gross_area_m2) {
      ctx.addIssue({ code: "custom", path: ["net_area_m2"], message: "Net alan brüt alandan büyük olamaz." });
    }
    const yas = yasSiniri(d.province_id);
    if (d.building_age !== undefined && d.building_age > yas) {
      ctx.addIssue({
        code: "custom", path: ["building_age"],
        message: `Bu ilde bina yaşı en fazla ${yas} olabilir. Daha eski binalar için şimdilik öneri verilemiyor.`,
      });
    }
    if (d.floor !== undefined && d.building_total_floors !== undefined && d.floor > d.building_total_floors) {
      ctx.addIssue({ code: "custom", path: ["floor"], message: "Bulunduğu kat, binanın kat sayısından büyük olamaz." });
    }
  })
  .transform((d) => {
    if (d.property_type_code === ARSA) {
      // Arsada bina bilgisi yok (DB de reddeder).
      return { ...d, net_area_m2: undefined, building_age: undefined, floor: undefined, building_total_floors: undefined };
    }
    const bina = { ...d, arsa_imar: undefined, arsa_emsal: undefined, arsa_yola_cephe: undefined, arsa_tapu: undefined };
    return KAT_UYGULANAMAZ.has(d.property_type_code) ? { ...bina, floor: undefined } : bina; // villa/müstakil: kat "uygulanamaz"
  });

export type TasinmazGirdi = z.infer<typeof tasinmazSema>;

/** Doğrulanmış girdiden yalnızca arsa alanları (attributes'a yazılır). */
export const arsaAlanlari = (v: TasinmazGirdi) => ({
  arsa_imar: v.arsa_imar, arsa_emsal: v.arsa_emsal, arsa_yola_cephe: v.arsa_yola_cephe, arsa_tapu: v.arsa_tapu,
});

/** FormData → düz nesne → doğrulama. Hata mesajları alan adına göre. */
export function tasinmazDogrula(fd: FormData | Record<string, unknown>) {
  const ham: Record<string, unknown> = fd instanceof FormData ? Object.fromEntries(fd.entries()) : { ...fd };
  // Arsada bina alanları formda yok; yine de gelirse (eski sekme, elle istek) doğrulanmadan atılır.
  if (ham.property_type_code === ARSA) for (const k of ["net_area_m2", "building_age", "floor", "building_total_floors"]) delete ham[k];
  const r = tasinmazSema.safeParse(ham);
  if (r.success) return { ok: true as const, veri: r.data };
  const hatalar: Record<string, string> = {};
  // Çapraz kurallar (superRefine) başka alan hatalıyken çalışmaz; "alan yok" uyarısı yine de gösterilsin.
  const bosMu = (v: unknown) => bos(typeof v === "string" ? v.trim() : v) === undefined;
  if (ham.property_type_code === ARSA) {
    if (bosMu(ham.gross_area_m2)) hatalar.gross_area_m2 = "Arsa alanını girin.";
    if (bosMu(ham.arsa_imar)) hatalar.arsa_imar = "İmar durumunu seçin.";
  } else if (bosMu(ham.gross_area_m2) && bosMu(ham.net_area_m2)) hatalar.gross_area_m2 = "Brüt veya net alandan en az birini girin.";
  for (const i of r.error.issues) {
    const k = String(i.path[0] ?? "_");
    hatalar[k] ??= i.message;
  }
  return { ok: false as const, hatalar };
}

/** DB'nin reddettiği yazımı (23514) kullanıcıya anlaşılır hataya çevir. PostgREST kısıt adını her zaman
 *  iletmediği için sınır tetikleyicisinin (trg_25_properties_guard) Türkçe mesajlarına bakılır. */
const DB_MESAJ_ALANI: [string, string][] = [
  ["Brüt alan en az", "gross_area_m2"],
  ["Arsa alanı gerekli", "gross_area_m2"],
  ["imar durumu gerekli", "arsa_imar"],
  ["Emsal 0,05", "arsa_emsal"],
  ["Tapu türü", "arsa_tapu"],
  ["Net alan en az", "net_area_m2"],
  ["bina yaşı en fazla", "building_age"],
  ["properties_street_name_chk", "street_name"],
];
export type TasinmazHataDurumu = { hatalar?: Record<string, string>; mesaj?: string };
export function dbKisitHatasi(e: { message?: string; details?: string | null } | null): TasinmazHataDurumu {
  const metin = `${e?.message ?? ""} ${e?.details ?? ""}`;
  if (metin.includes("konumu kayıttan sonra") || metin.includes("properties_location_immutable")) {
    return { mesaj: "Taşınmazın konumu kayıttan sonra değiştirilemez. Farklı bir adres için yeni taşınmaz ekleyin." };
  }
  for (const [parca, alan] of DB_MESAJ_ALANI) {
    if (metin.includes(parca)) {
      const m = alan === "street_name" ? "Sokak adı en fazla 100 karakter olabilir." : (e?.message ?? "Değer kabul edilmedi.");
      return { hatalar: { [alan]: m }, mesaj: "Lütfen işaretli alanları düzeltin." };
    }
  }
  return { mesaj: "Girilen değerlerden biri kabul edilmedi. Alanları kontrol edin." };
}
