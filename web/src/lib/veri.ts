import "server-only";
import { createClient } from "./supabase/server";
import { TELEFON_DESENI } from "./kayit-sema";
import type { User } from "@supabase/supabase-js";

/** Sunucu tarafı veri erişimi. Tüm sorgular kullanıcının oturumuyla yapılır → yetkiyi RLS belirler. */

export type TasinmazSatiri = {
  id: string;
  property_type_code: string | null;
  neighborhood_id: number;
  gross_area_m2: number | null;
  net_area_m2: number | null;
  building_age: number | null;
  floor: number | null;
  building_total_floors: number | null;
  missing_fields: string[];
  completeness: number;
  created_at: string;
};

export type KonumAdi = { neighborhood_id: number; neighborhood_name: string; district_name: string; province_name: string };

export type TahminSatiri = {
  id: string;
  property_id: string | null;
  predicted_price: number;
  price_lower: number | null;
  price_upper: number | null;
  confidence_level: number | null;
  warnings: string[];
  created_at: string;
};

const TASINMAZ_ALANLARI =
  "id, property_type_code, neighborhood_id, gross_area_m2, net_area_m2, building_age, floor, building_total_floors, missing_fields, completeness, created_at";
const TAHMIN_ALANLARI = "id, property_id, predicted_price, price_lower, price_upper, confidence_level, warnings, created_at";

/** numeric sütunlar PostgREST'ten metin gelebilir → sayıya çevir. */
const sayi = (v: unknown) => (v === null || v === undefined ? null : Number(v));
function tasinmazCevir(r: Record<string, unknown>): TasinmazSatiri {
  return {
    ...(r as TasinmazSatiri),
    gross_area_m2: sayi(r.gross_area_m2),
    net_area_m2: sayi(r.net_area_m2),
    completeness: Number(r.completeness ?? 0),
  };
}
function tahminCevir(r: Record<string, unknown>): TahminSatiri {
  return {
    ...(r as TahminSatiri),
    predicted_price: Number(r.predicted_price),
    price_lower: sayi(r.price_lower),
    price_upper: sayi(r.price_upper),
    confidence_level: sayi(r.confidence_level),
  };
}

export async function tasinmazlarim(kullaniciId: string): Promise<TasinmazSatiri[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .select(TASINMAZ_ALANLARI)
    .eq("owner_id", kullaniciId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Taşınmazlar okunamadı.");
  return (data ?? []).map(tasinmazCevir);
}

export async function tasinmazGetir(id: string): Promise<TasinmazSatiri | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("properties").select(TASINMAZ_ALANLARI).eq("id", id).maybeSingle();
  if (error) throw new Error("Taşınmaz okunamadı.");
  return data ? tasinmazCevir(data) : null;
}

export async function konumAdlari(mahalleIdleri: number[]): Promise<Map<number, KonumAdi>> {
  const m = new Map<number, KonumAdi>();
  if (mahalleIdleri.length === 0) return m;
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_neighborhoods_full")
    .select("neighborhood_id, neighborhood_name, district_name, province_name")
    .in("neighborhood_id", [...new Set(mahalleIdleri)]);
  for (const r of (data ?? []) as KonumAdi[]) m.set(r.neighborhood_id, r);
  return m;
}

export async function turAdlari(): Promise<Map<string, { ad: string; katUygulanir: boolean }>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("property_types")
    .select("code, name_tr, floor_applicable, sort_order")
    .eq("is_active", true)
    .order("sort_order");
  return new Map((data ?? []).map((r) => [r.code as string, { ad: r.name_tr as string, katUygulanir: r.floor_applicable as boolean }]));
}

/** Her taşınmazın en son tahmini (panel listesi için). */
export async function sonTahminler(tasinmazIdleri: string[]): Promise<Map<string, TahminSatiri>> {
  const m = new Map<string, TahminSatiri>();
  if (tasinmazIdleri.length === 0) return m;
  const supabase = await createClient();
  const { data } = await supabase
    .from("predictions")
    .select(TAHMIN_ALANLARI)
    .in("property_id", tasinmazIdleri)
    .order("created_at", { ascending: false })
    .limit(500);
  for (const r of (data ?? []).map(tahminCevir)) if (r.property_id && !m.has(r.property_id)) m.set(r.property_id, r);
  return m;
}

export async function tahminGecmisi(tasinmazId: string): Promise<TahminSatiri[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("predictions")
    .select(TAHMIN_ALANLARI)
    .eq("property_id", tasinmazId)
    .order("created_at", { ascending: false })
    .limit(20);
  return (data ?? []).map(tahminCevir);
}

/** Kayıtta girilen telefon, DB tetikleyicisi yalnızca ad soyadı aktardığı için profile burada yazılır (bir kez). */
export async function telefonuProfileAktar(kullanici: User): Promise<void> {
  const tel = kullanici.user_metadata?.phone;
  if (typeof tel !== "string" || !TELEFON_DESENI.test(tel)) return;
  const supabase = await createClient();
  await supabase.from("profiles").update({ phone: tel }).eq("id", kullanici.id).is("phone", null);
}
