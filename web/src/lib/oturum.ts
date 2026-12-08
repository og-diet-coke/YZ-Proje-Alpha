import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { supabaseHazirMi } from "./supabase/env";

/** İstek başına bir kez: oturumdaki kullanıcı (getUser sunucuda JWT'yi doğrular). */
export const oturumKullanicisi = cache(async () => {
  await cookies(); // sayfayı her istekte dinamik yap (ortam ayarı eksik olsa bile statik önbelleğe alınmasın)
  if (!supabaseHazirMi()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

/** Korumalı sayfalar için: kullanıcı yoksa girişe gönder (proxy'ye ek güvence). */
export async function kullaniciGerekli(sonra: string) {
  const u = await oturumKullanicisi();
  if (!u) redirect(`/giris?sonra=${encodeURIComponent(sonra)}`);
  return u;
}
