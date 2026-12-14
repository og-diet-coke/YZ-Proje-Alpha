"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tahminAl } from "@/lib/hesaplayici";
import { baslikSema } from "@/lib/tasinmaz-sema";
import { basligiKaydet } from "@/lib/veri";
import { revalidatePath } from "next/cache";
import type { TahminSonucu } from "@/lib/hesaplayici-types";

/** Tarayıcı Hesaplayıcı'yı doğrudan çağırmaz: istek sunucudan, kullanıcının kendi oturum belirteciyle gider.
 *  Hesaplayıcı belirteci doğrular, taşınmazın bu kullanıcıya ait olduğunu denetler ve sonucu kaydeder. */
export async function tahminIste(propertyId: string): Promise<TahminSonucu> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser(); // önce doğrula
  if (!user) return { durum: "oturum" };
  const { data: { session } } = await supabase.auth.getSession(); // belirteci al (getUser sonrası güvenli)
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
