import "server-only";
import { createClient } from "./supabase/server";
import { TELEFON_DESENI } from "./kayit-sema";
import type { User } from "@supabase/supabase-js";
import type { Tahmin } from "./hesaplayici-types";
import { kayittanTahmin, type KatkiKaydi, type ModelBilgisi, type TahminKaydi } from "./tahmin-kaydi";

/** Sunucu tarafı veri erişimi. Tüm sorgular kullanıcının oturumuyla yapılır → yetkiyi RLS belirler. */

export type TasinmazSatiri = {
  id: string;
  title: string | null;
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
  updated_at: string;
};

export type KonumAdi = { neighborhood_id: number; neighborhood_name: string; district_name: string; province_name: string };

export type TahminSatiri = {
  id: string;
  property_id: string | null;
  model_version_id: string;
  predicted_price: number;
  price_lower: number | null;
  price_upper: number | null;
  confidence_level: number | null;
  warnings: string[];
  created_at: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TASINMAZ_ALANLARI =
  "id, title, property_type_code, neighborhood_id, gross_area_m2, net_area_m2, building_age, floor, building_total_floors, missing_fields, completeness, created_at, updated_at";
const TAHMIN_ALANLARI = "id, property_id, model_version_id, predicted_price, price_lower, price_upper, confidence_level, warnings, created_at";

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
  if (!UUID.test(id)) return null;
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

export type TahminOzeti = { son: TahminSatiri; onceki: TahminSatiri | null; sayi: number };

/** Her taşınmaz için son öneri, bir önceki öneri ve toplam öneri sayısı (panel kartı için). */
export async function tahminOzetleri(tasinmazIdleri: string[]): Promise<Map<string, TahminOzeti>> {
  const m = new Map<string, TahminOzeti>();
  if (tasinmazIdleri.length === 0) return m;
  const supabase = await createClient();
  const { data } = await supabase
    .from("predictions")
    .select(TAHMIN_ALANLARI)
    .in("property_id", tasinmazIdleri)
    .order("created_at", { ascending: false })
    .limit(1000);
  for (const r of (data ?? []).map(tahminCevir)) {
    if (!r.property_id) continue;
    const o = m.get(r.property_id);
    if (!o) m.set(r.property_id, { son: r, onceki: null, sayi: 1 });
    else {
      o.sayi += 1;
      o.onceki ??= r;
    }
  }
  return m;
}

/** Tek bir önerinin ayrıntısı (katkılarla). Önerinin bu taşınmaza ait olduğu da denetlenir; yetkiyi RLS belirler. */
export async function tahminDetayi(tahminId: string, tasinmazId: string): Promise<Tahmin | null> {
  if (!UUID.test(tahminId)) return null;
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("predictions")
    .select(`${TAHMIN_ALANLARI}, baseline_price, missing_fields, imputed_fields`)
    .eq("id", tahminId)
    .eq("property_id", tasinmazId)
    .maybeSingle();
  if (!p) return null;
  const [{ data: katkilar }, { data: model }] = await Promise.all([
    supabase
      .from("prediction_contributions")
      .select("feature_name, feature_value_text, feature_value_num, is_imputed, contribution, contribution_try")
      .eq("prediction_id", tahminId),
    supabase
      .from("model_versions") // RLS: yalnızca aktif sürüm okunabilir → eski sürümde null
      .select("name, version, training_row_count, trained_at")
      .eq("id", p.model_version_id as string)
      .maybeSingle(),
  ]);
  return kayittanTahmin(p as unknown as TahminKaydi, (katkilar ?? []) as KatkiKaydi[], (model as ModelBilgisi | null) ?? null);
}

/** Kullanıcının verdiği adı kaydeder (boş = ad yok). Yetki: properties_update RLS (yalnızca sahibi). */
export async function basligiKaydet(tasinmazId: string, baslik: string | null): Promise<boolean> {
  if (!UUID.test(tasinmazId)) return false;
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("properties")
    .update({ title: baslik }, { count: "exact" })
    .eq("id", tasinmazId);
  return !error && (count ?? 0) > 0;
}

export async function tahminGecmisi(tasinmazId: string): Promise<TahminSatiri[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("predictions")
    .select(TAHMIN_ALANLARI)
    .eq("property_id", tasinmazId)
    .order("created_at", { ascending: false })
    .limit(50);
  return (data ?? []).map(tahminCevir);
}

/** Kayıtta girilen telefon, DB tetikleyicisi yalnızca ad soyadı aktardığı için profile burada yazılır (bir kez). */
export async function telefonuProfileAktar(kullanici: User): Promise<void> {
  const tel = kullanici.user_metadata?.phone;
  if (typeof tel !== "string" || !TELEFON_DESENI.test(tel)) return;
  const supabase = await createClient();
  await supabase.from("profiles").update({ phone: tel }).eq("id", kullanici.id).is("phone", null);
}
