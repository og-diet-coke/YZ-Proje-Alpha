"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tahminAl } from "@/lib/hesaplayici";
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
