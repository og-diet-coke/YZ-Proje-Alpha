"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { oturumKullanicisi } from "@/lib/oturum";
import { FORM_SURUMU, yanitlariTopla } from "@/lib/geri-bildirim";

export type GeriBildirimDurumu = { hata?: string };

export async function geriBildirimGonder(_: GeriBildirimDurumu, fd: FormData): Promise<GeriBildirimDurumu> {
  if (!(await oturumKullanicisi())) redirect("/giris?sonra=/geri-bildirim");
  const r = yanitlariTopla(fd);
  if (!r.ok) return { hata: r.hata };
  const supabase = await createClient();
  // user_id veri tabanında auth.uid() ile dolar (istemci yazamaz); RLS yalnızca kendi adına eklemeye izin verir.
  const { error } = await supabase.from("feedback").insert({ form_version: FORM_SURUMU, answers: r.yanitlar });
  if (error) return { hata: "Gönderilemedi. Lütfen biraz sonra tekrar deneyin." };
  redirect("/geri-bildirim?tesekkurler=1");
}
