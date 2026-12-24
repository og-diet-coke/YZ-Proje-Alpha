import { z } from "zod";

/** Döviz karşılığı (veri uygulaması): Frankfurter API — Avrupa Merkez Bankası günlük referans kurları.
 *  Ücretsiz, anahtar gerektirmez. Kurlar iş günlerinde bir kez güncellenir. */
export const DOVIZ_KAYNAK_URL = "https://api.frankfurter.dev/v1/latest?base=TRY&symbols=USD,EUR,GBP";
export const PARA_BIRIMLERI = ["USD", "EUR", "GBP"] as const;
export type ParaBirimi = (typeof PARA_BIRIMLERI)[number];

export const PARA_ADI: Record<ParaBirimi, string> = {
  USD: "ABD doları",
  EUR: "Euro",
  GBP: "İngiliz sterlini",
};

/** Web'in kendi API'sinin (/api/doviz) yanıtı. `kurlar[X]` = 1 TL'nin X cinsinden değeri. */
export type DovizYaniti = { tarih: string; kurlar: Record<ParaBirimi, number> };

const pozitif = z.number().finite().positive();
const kaynakSema = z.object({
  base: z.literal("TRY"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.object({ USD: pozitif, EUR: pozitif, GBP: pozitif }),
});

/** Frankfurter yanıtını doğrular; biçim beklenenden farklıysa null döner (sayfada hata durumu gösterilir). */
export function kaynakYanitiniCoz(json: unknown): DovizYaniti | null {
  const r = kaynakSema.safeParse(json);
  if (!r.success) return null;
  return { tarih: r.data.date, kurlar: r.data.rates };
}

/** Web API yanıtını tarayıcı tarafında doğrular. */
export function yanitiCoz(json: unknown): DovizYaniti | null {
  const r = z
    .object({ tarih: z.string(), kurlar: z.object({ USD: pozitif, EUR: pozitif, GBP: pozitif }) })
    .safeParse(json);
  return r.success ? r.data : null;
}

/** "1.250.000" / "1250000,5" gibi Türkçe yazımı sayıya çevirir; geçersiz ya da negatifse null. */
export function tutarOku(metin: string): number | null {
  const temiz = metin.trim().replace(/\s|₺|TL/gi, "").replace(/\./g, "").replace(",", ".");
  if (temiz === "") return null;
  const v = Number(temiz);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

/** 1 X kaç TL? (ör. 1 USD = 35,7 TL) */
export const tlKarsiligi = (kur: number) => 1 / kur;

const dovizBicim = new Map<ParaBirimi, Intl.NumberFormat>(
  PARA_BIRIMLERI.map((p) => [p, new Intl.NumberFormat("tr-TR", { style: "currency", currency: p, maximumFractionDigits: 0 })]),
);
export const formatDoviz = (v: number, p: ParaBirimi) => dovizBicim.get(p)!.format(v);
const kurBicim = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 35.7142 → "₺35,71" */
export const formatKur = (tl: number) => kurBicim.format(tl);
const gunBicim = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "UTC" });
/** "2026-12-23" → "23 Aralık 2026" */
export const formatGun = (iso: string) => gunBicim.format(new Date(`${iso}T00:00:00Z`));
