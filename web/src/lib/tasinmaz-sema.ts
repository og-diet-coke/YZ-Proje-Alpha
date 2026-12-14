import { z } from "zod";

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

export const tasinmazSema = z
  .object({
    title: baslikSema,
    amac: z.enum(["sale"], { error: "Şimdilik yalnızca satılık taşınmazlar için fiyat önerisi verilebiliyor." }),
    property_type_code: z.string({ error: "Taşınmaz türünü seçin." }).min(1, "Taşınmaz türünü seçin."),
    province_id: zorunluId("İl seçin."),
    district_id: zorunluId("İlçe seçin."),
    neighborhood_id: zorunluId("Mahalle seçin."),
    gross_area_m2: sayi(1, 99_999, "Brüt alan 1 ile 99.999 m² arasında olmalı."),
    net_area_m2: sayi(1, 99_999, "Net alan 1 ile 99.999 m² arasında olmalı."),
    building_age: tamsayi(0, 250, "Bina yaşı 0 ile 250 arasında olmalı."),
    floor: tamsayi(-10, 150, "Kat −10 ile 150 arasında olmalı (bodrum için eksi, zemin için 0)."),
    building_total_floors: tamsayi(1, 150, "Bina kat sayısı 1 ile 150 arasında olmalı."),
  })
  .superRefine((d, ctx) => {
    if (d.gross_area_m2 === undefined && d.net_area_m2 === undefined) {
      ctx.addIssue({ code: "custom", path: ["gross_area_m2"], message: "Brüt veya net alandan en az birini girin." });
    }
    if (d.gross_area_m2 !== undefined && d.net_area_m2 !== undefined && d.net_area_m2 > d.gross_area_m2) {
      ctx.addIssue({ code: "custom", path: ["net_area_m2"], message: "Net alan brüt alandan büyük olamaz." });
    }
    if (d.floor !== undefined && d.building_total_floors !== undefined && d.floor > d.building_total_floors) {
      ctx.addIssue({ code: "custom", path: ["floor"], message: "Bulunduğu kat, binanın kat sayısından büyük olamaz." });
    }
  })
  .transform((d) =>
    KAT_UYGULANAMAZ.has(d.property_type_code) ? { ...d, floor: undefined } : d, // villa/müstakil: kat "uygulanamaz"
  );

export type TasinmazGirdi = z.infer<typeof tasinmazSema>;

/** FormData → düz nesne → doğrulama. Hata mesajları alan adına göre. */
export function tasinmazDogrula(fd: FormData | Record<string, unknown>) {
  const ham = fd instanceof FormData ? Object.fromEntries(fd.entries()) : fd;
  const r = tasinmazSema.safeParse(ham);
  if (r.success) return { ok: true as const, veri: r.data };
  const hatalar: Record<string, string> = {};
  // Çapraz kurallar (superRefine) başka alan hatalıyken çalışmaz; "alan yok" uyarısı yine de gösterilsin.
  const bosMu = (v: unknown) => bos(typeof v === "string" ? v.trim() : v) === undefined;
  if (bosMu(ham.gross_area_m2) && bosMu(ham.net_area_m2)) hatalar.gross_area_m2 = "Brüt veya net alandan en az birini girin.";
  for (const i of r.error.issues) {
    const k = String(i.path[0] ?? "_");
    hatalar[k] ??= i.message;
  }
  return { ok: false as const, hatalar };
}
