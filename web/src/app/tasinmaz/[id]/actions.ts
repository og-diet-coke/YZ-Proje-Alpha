"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tahminAl } from "@/lib/hesaplayici";
import { basligiKaydet, tasinmazGetir } from "@/lib/veri";
import { oturumKullanicisi } from "@/lib/oturum";
import { ARSA, niteliklerBirlestir } from "@/lib/arsa";
import { baslikSema, dbKisitHatasi, tasinmazDogrula, arsaAlanlari } from "@/lib/tasinmaz-sema";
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
 *  Konum (il/ilçe/mahalle) GÜNCELLENMEZ: adres değişirse başka taşınmazdır (DB tetikleyicisi de reddeder).
 *  Formdaki konum alanları yalnızca ile göre yaş sınırı için okunur; il kayıttakiyle değiştirilir.
 *  Ardından sayfa yeni bilgilerle kendiliğinden öneri ister (bilgiler değişmediyse Hesaplayıcı yeni kayıt açmaz). */
export async function tasinmazGuncelle(propertyId: string, _: TasinmazFormDurumu, fd: FormData): Promise<TasinmazFormDurumu> {
  const kullanici = await oturumKullanicisi();
  if (!kullanici) redirect(`/giris?sonra=/tasinmaz/${propertyId}/duzenle`);

  const mevcut = await tasinmazGetir(propertyId); // RLS: başkasınınki → null
  if (!mevcut) return { mesaj: "Taşınmaz bulunamadı ya da size ait değil." };

  // Konum kilitli: formdan geleni değil kayıttakini kullan (gizli alanlar değiştirilmiş olsa bile).
  fd.set("province_id", String(mevcut.t.province_id ?? ""));
  fd.set("district_id", String(mevcut.t.district_id ?? ""));
  fd.set("neighborhood_id", String(mevcut.t.neighborhood_id));
  const s = tasinmazDogrula(fd);
  if (!s.ok) return { hatalar: s.hatalar, mesaj: "Lütfen işaretli alanları düzeltin." };
  const v = s.veri;

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("properties")
    .update(
      {
        title: v.title ?? null,
        street_name: v.street_name ?? null,
        property_type_code: v.property_type_code,
        gross_area_m2: v.gross_area_m2 ?? null,
        net_area_m2: v.net_area_m2 ?? null,
        building_age: v.building_age ?? null,
        floor: v.floor ?? null,
        building_total_floors: v.building_total_floors ?? null,
        // Başka anahtarlar (ileride eklenebilir) korunur; yalnızca amaç yazılır.
        // Arsa bilgileri attributes içinde; tür arsa değilse arsa anahtarları silinir.
        attributes: niteliklerBirlestir(mevcut.t.attributes, v.property_type_code === ARSA, arsaAlanlari(v), v.amac),
      },
      { count: "exact" },
    )
    .eq("id", propertyId);

  if (error) {
    if (error.code === "23514") return dbKisitHatasi(error);
    return { mesaj: "Bilgiler kaydedilemedi. Lütfen tekrar deneyin." };
  }
  if (!count) return { mesaj: "Taşınmaz bulunamadı ya da size ait değil." };
  revalidatePath("/panel");
  redirect(`/tasinmaz/${propertyId}?guncellendi=1`);
}
