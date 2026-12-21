import "server-only";
import { createClient } from "./supabase/server";
import { genelIstemci, sureliOnbellek } from "./supabase/genel";
import { TELEFON_DESENI } from "./kayit-sema";
import type { OturumKullanicisi } from "./oturum";
import type { Tahmin } from "./hesaplayici-types";
import { kayittanTahmin, type KatkiKaydi, type ModelBilgisi, type TahminKaydi } from "./tahmin-kaydi";

/** Sunucu tarafı veri erişimi. Tüm sorgular kullanıcının oturumuyla yapılır → yetkiyi RLS belirler. */

export type TasinmazSatiri = {
  id: string;
  title: string | null;
  property_type_code: string | null;
  neighborhood_id: number;
  street_name: string | null;
  district_id: number | null;
  province_id: number | null;
  attributes: Record<string, unknown> | null;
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
  "id, title, property_type_code, neighborhood_id, street_name, district_id, province_id, attributes, gross_area_m2, net_area_m2, building_age, floor, building_total_floors, missing_fields, completeness, created_at, updated_at";
const TAHMIN_ALANLARI = "id, property_id, model_version_id, predicted_price, price_lower, price_upper, confidence_level, warnings, created_at";

/** numeric sütunlar PostgREST'ten metin gelebilir → sayıya çevir. */
const sayi = (v: unknown) => (v === null || v === undefined ? null : Number(v));
function tasinmazCevir(r: Record<string, unknown>): TasinmazSatiri {
  const { son: _s, toplam: _t, gecmis: _g, ...alanlar } = r; // gömülü ilişkiler satıra karışmasın
  return {
    ...(alanlar as TasinmazSatiri),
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

export type TahminOzeti = { son: TahminSatiri; onceki: TahminSatiri | null; sayi: number };

/** Panel: kullanıcının taşınmazları + her birinin son iki önerisi ve öneri sayısı — TEK sorguda
 *  (PostgREST ilişkili tablo gömme). Önceden taşınmazlar ve öneriler iki ayrı gidiş-dönüşle okunuyordu. */
export async function tasinmazlarim(kullaniciId: string): Promise<{ liste: TasinmazSatiri[]; ozetler: Map<string, TahminOzeti> }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .select(`${TASINMAZ_ALANLARI}, son:predictions(${TAHMIN_ALANLARI}), toplam:predictions(count)`)
    .eq("owner_id", kullaniciId)
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "son", ascending: false })
    .limit(2, { referencedTable: "son" });
  if (error) throw new Error("Taşınmazlar okunamadı.");
  const ozetler = new Map<string, TahminOzeti>();
  const liste = (data ?? []).map((r: Record<string, unknown>) => {
    const t = tasinmazCevir(r);
    const son = ((r.son as Record<string, unknown>[] | null) ?? []).map(tahminCevir);
    const sayi = Number((r.toplam as { count: number }[] | null)?.[0]?.count ?? son.length);
    if (son[0]) ozetler.set(t.id, { son: son[0], onceki: son[1] ?? null, sayi });
    return t;
  });
  return { liste, ozetler };
}

/** Taşınmaz + öneri geçmişi (yeniden eskiye, en çok 50) tek sorguda. RLS: başkasının taşınmazı → null. */
export async function tasinmazGetir(id: string): Promise<{ t: TasinmazSatiri; gecmis: TahminSatiri[] } | null> {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .select(`${TASINMAZ_ALANLARI}, gecmis:predictions(${TAHMIN_ALANLARI})`)
    .eq("id", id)
    .order("created_at", { referencedTable: "gecmis", ascending: false })
    .limit(50, { referencedTable: "gecmis" })
    .maybeSingle();
  if (error) throw new Error("Taşınmaz okunamadı.");
  if (!data) return null;
  const r = data as Record<string, unknown>;
  return { t: tasinmazCevir(r), gecmis: ((r.gecmis as Record<string, unknown>[] | null) ?? []).map(tahminCevir) };
}

const konumOnbellegi = sureliOnbellek<KonumAdi>(60 * 60 * 1000);
const turOnbellegi = sureliOnbellek<Map<string, { ad: string; katUygulanir: boolean }>>(60 * 60 * 1000);

/** Mahalle → mahalle/ilçe/il adları. Herkese açık veri: oturumsuz istemciyle okunur ve 1 saat bellekte tutulur. */
export async function konumAdlari(mahalleIdleri: number[]): Promise<Map<number, KonumAdi>> {
  const m = new Map<number, KonumAdi>();
  const eksik: number[] = [];
  for (const id of new Set(mahalleIdleri)) {
    const k = konumOnbellegi.al(String(id));
    if (k) m.set(id, k);
    else eksik.push(id);
  }
  if (eksik.length === 0) return m;
  const { data } = await genelIstemci()
    .from("v_neighborhoods_full")
    .select("neighborhood_id, neighborhood_name, district_name, province_name")
    .in("neighborhood_id", eksik);
  for (const r of (data ?? []) as KonumAdi[]) {
    m.set(r.neighborhood_id, r);
    konumOnbellegi.koy(String(r.neighborhood_id), r);
  }
  return m;
}

/** Taşınmaz türleri (herkese açık, nadiren değişir) → 1 saat bellekte. */
export async function turAdlari(): Promise<Map<string, { ad: string; katUygulanir: boolean }>> {
  const k = turOnbellegi.al("hepsi");
  if (k) return k;
  const { data, error } = await genelIstemci()
    .from("property_types")
    .select("code, name_tr, floor_applicable, sort_order")
    .eq("is_active", true)
    .order("sort_order");
  const m = new Map((data ?? []).map((r) => [r.code as string, { ad: r.name_tr as string, katUygulanir: r.floor_applicable as boolean }]));
  if (!error && m.size > 0) turOnbellegi.koy("hepsi", m); // hata/boş sonuç önbelleğe alınmaz
  return m;
}

/** Tek bir önerinin ayrıntısı (katkılar ve model adıyla) tek sorguda. Önerinin bu taşınmaza ait olduğu da denetlenir;
 *  yetkiyi RLS belirler. model_versions'ı kullanıcı yalnızca AKTİF sürüm için okuyabilir → eski sürümde null. */
export async function tahminDetayi(tahminId: string, tasinmazId: string): Promise<Tahmin | null> {
  if (!UUID.test(tahminId)) return null;
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("predictions")
    .select(
      `${TAHMIN_ALANLARI}, baseline_price, missing_fields, imputed_fields,
       katkilar:prediction_contributions(feature_name, feature_value_text, feature_value_num, is_imputed, contribution, contribution_try),
       model:model_versions(name, version, training_row_count, trained_at)`,
    )
    .eq("id", tahminId)
    .eq("property_id", tasinmazId)
    .maybeSingle();
  if (!p) return null;
  const r = p as unknown as TahminKaydi & { katkilar: KatkiKaydi[] | null; model: ModelBilgisi | null };
  return kayittanTahmin(r, r.katkilar ?? [], r.model ?? null);
}

/** Yayında (aktif, varsayılan) bir kira modeli var mı? Yoksa formda "Kiraya vermek" "yakında" olarak kapalı kalır.
 *  model_versions'ı oturum açmış kullanıcı yalnızca aktif sürümler için okuyabilir (RLS). */
export async function kiraModeliVar(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("model_versions")
    .select("id")
    .eq("listing_type", "rent")
    .eq("status", "active")
    .eq("is_default", true)
    .limit(1);
  return !error && (data?.length ?? 0) > 0;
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

/** Kayıtta girilen telefon, DB tetikleyicisi yalnızca ad soyadı aktardığı için profile burada yazılır (bir kez). */
export async function telefonuProfileAktar(kullanici: OturumKullanicisi): Promise<void> {
  const tel = kullanici.user_metadata?.phone;
  if (typeof tel !== "string" || !TELEFON_DESENI.test(tel)) return;
  const supabase = await createClient();
  await supabase.from("profiles").update({ phone: tel }).eq("id", kullanici.id).is("phone", null);
}
