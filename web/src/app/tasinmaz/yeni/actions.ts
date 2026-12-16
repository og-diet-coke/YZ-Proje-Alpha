"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { oturumKullanicisi } from "@/lib/oturum";
import { ARSA, niteliklerBirlestir } from "@/lib/arsa";
import { dbKisitHatasi, tasinmazDogrula, arsaAlanlari } from "@/lib/tasinmaz-sema";

export type TasinmazFormDurumu = { hatalar?: Record<string, string>; mesaj?: string };

export async function tasinmazOlustur(_: TasinmazFormDurumu, fd: FormData): Promise<TasinmazFormDurumu> {
  const kullanici = await oturumKullanicisi();
  if (!kullanici) redirect("/giris?sonra=/tasinmaz/yeni");

  const s = tasinmazDogrula(fd);
  if (!s.ok) return { hatalar: s.hatalar, mesaj: "Lütfen işaretli alanları düzeltin." };
  const v = s.veri;

  const supabase = await createClient();
  // province_id / district_id ve created_by DB tetikleyicileriyle doldurulur; mahalle ilçeye ait değilse bileşik FK reddeder.
  const { data, error } = await supabase
    .from("properties")
    .insert({
      owner_id: kullanici.id,
      title: v.title ?? null,
      neighborhood_id: v.neighborhood_id,
      street_name: v.street_name ?? null,
      property_type_code: v.property_type_code,
      gross_area_m2: v.gross_area_m2 ?? null,
      net_area_m2: v.net_area_m2 ?? null,
      building_age: v.building_age ?? null,
      floor: v.floor ?? null,
      building_total_floors: v.building_total_floors ?? null,
      // Arsa bilgileri attributes içinde; tür arsa değilse arsa anahtarları silinir.
      attributes: niteliklerBirlestir({}, v.property_type_code === ARSA, arsaAlanlari(v), v.amac),
    })
    .select("id")
    .single();

  if (error || !data) {
    if (error?.code === "23503") return { hatalar: { neighborhood_id: "Seçilen mahalle bulunamadı. Konumu yeniden seçin." } };
    if (error?.code === "23514") return dbKisitHatasi(error);
    return { mesaj: "Taşınmaz kaydedilemedi. Lütfen tekrar deneyin." };
  }
  redirect(`/tasinmaz/${data.id}?yeni=1`);
}
