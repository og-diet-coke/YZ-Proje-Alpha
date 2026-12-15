"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tahminAl } from "@/lib/hesaplayici";
import { baslikSema } from "@/lib/tasinmaz-sema";
import { basligiKaydet, tasinmazGetir } from "@/lib/veri";
import { oturumKullanicisi } from "@/lib/oturum";
import { tasinmazDogrula } from "@/lib/tasinmaz-sema";
import type { TasinmazFormDurumu } from "@/app/tasinmaz/yeni/actions";
import { revalidatePath } from "next/cache";
import type { TahminSonucu } from "@/lib/hesaplayici-types";

/** Tarayıcı Hesaplayıcı'yı doğrudan çağırmaz: istek sunucudan, kullanıcının kendi oturum belirteciyle gider.
 *  Hesaplayıcı belirteci doğrular, taşınmazın bu kullanıcıya ait olduğunu denetler ve sonucu kaydeder. */
export async function tahminIste(propertyId: string): Promise<TahminSonucu> {
  const supabase = await createClient();
  const { data: dogrulama } = await supabase.auth.getClaims(); // önce imzayı doğrula (gerekirse oturumu yeniler)
  if (!dogrulama?.claims?.sub) return { durum: "oturum" };
  const { data: { session } } = await supabase.auth.getSession(); // doğrulanmış belirteci al (Hesaplayıcı da doğrular)
  if (!session) return { durum: "oturum" };
  return tahminAl(propertyId, session.access_token);
}

export async function tasinmazSil(propertyId: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("properties").delete().eq("id", propertyId); // RLS: yalnızca sahibi silebilir
  redirect("/panel?silindi=1");
}

export type BaslikDurumu = { hata?: string; tamam?: boolean };

/** Taşınmazın adını değiştir (boş bırakılırsa ad kaldırılır, otomatik başlık kullanılır). */
export async function basligiDegistir(propertyId: string, _: BaslikDurumu, fd: FormData): Promise<BaslikDurumu> {
  const r = baslikSema.safeParse(fd.get("title"));
  if (!r.success) return { hata: r.error.issues[0]?.message ?? "Ad geçersiz." };
  const ok = await basligiKaydet(propertyId, r.data ?? null);
  if (!ok) return { hata: "Ad kaydedilemedi. Lütfen tekrar deneyin." };
  revalidatePath(`/tasinmaz/${propertyId}`);
  revalidatePath("/panel");
  return { tamam: true };
}

/** Taşınmaz bilgilerini güncelle. Yetki: properties_update RLS (yalnızca sahibi).
 *  Konum değişirse il/ilçe DB tetikleyicisiyle yeniden türetilir; eksik alanlar/tamlık da tetikleyicide hesaplanır.
 *  Ardından sayfa yeni bilgilerle kendiliğinden öneri ister (bilgiler değişmediyse Hesaplayıcı yeni kayıt açmaz). */
export async function tasinmazGuncelle(propertyId: string, _: TasinmazFormDurumu, fd: FormData): Promise<TasinmazFormDurumu> {
  const kullanici = await oturumKullanicisi();
  if (!kullanici) redirect(`/giris?sonra=/tasinmaz/${propertyId}/duzenle`);

  const s = tasinmazDogrula(fd);
  if (!s.ok) return { hatalar: s.hatalar, mesaj: "Lütfen işaretli alanları düzeltin." };
  const v = s.veri;

  const mevcut = await tasinmazGetir(propertyId); // RLS: başkasınınki → null
  if (!mevcut) return { mesaj: "Taşınmaz bulunamadı ya da size ait değil." };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("properties")
    .update(
      {
        title: v.title ?? null,
        neighborhood_id: v.neighborhood_id,
        property_type_code: v.property_type_code,
        gross_area_m2: v.gross_area_m2 ?? null,
        net_area_m2: v.net_area_m2 ?? null,
        building_age: v.building_age ?? null,
        floor: v.floor ?? null,
        building_total_floors: v.building_total_floors ?? null,
        // Başka anahtarlar (ileride eklenebilir) korunur; yalnızca amaç yazılır.
        attributes: { ...(mevcut.t.attributes ?? {}), listing_intent: v.amac },
      },
      { count: "exact" },
    )
    .eq("id", propertyId);

  if (error) {
    if (error.code === "23503") return { hatalar: { neighborhood_id: "Seçilen mahalle bulunamadı. Konumu yeniden seçin." } };
    if (error.code === "23514") return { mesaj: "Girilen değerlerden biri kabul edilmedi. Alanları kontrol edin." };
    return { mesaj: "Bilgiler kaydedilemedi. Lütfen tekrar deneyin." };
  }
  if (!count) return { mesaj: "Taşınmaz bulunamadı ya da size ait değil." };
  revalidatePath("/panel");
  redirect(`/tasinmaz/${propertyId}?guncellendi=1`);
}
