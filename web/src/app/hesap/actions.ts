"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { oturumKullanicisi } from "@/lib/oturum";

export type SilmeDurumu = { hata?: string };

/** Hesabı ve tüm verileri kalıcı olarak siler (DB: public.delete_own_account, yalnızca auth.uid()).
 *  Yanlışlıkla silmeyi önlemek için kullanıcı e-posta adresini yazar ve onay kutusunu işaretler. */
export async function hesabiSil(_: SilmeDurumu, fd: FormData): Promise<SilmeDurumu> {
  const kullanici = await oturumKullanicisi();
  if (!kullanici) redirect("/giris?sonra=/hesap");

  const yazilan = String(fd.get("email") ?? "").trim().toLocaleLowerCase("tr");
  if (!kullanici.email || yazilan !== kullanici.email.toLocaleLowerCase("tr")) {
    return { hata: "Onay için hesabınızın e-posta adresini aynen yazın." };
  }
  if (fd.get("onay") !== "on") return { hata: "Silmenin geri alınamayacağını onaylayın." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_own_account");
  if (error) return { hata: "Hesap silinemedi. Lütfen biraz sonra tekrar deneyin." };

  // Kullanıcı artık yok: yalnızca bu tarayıcıdaki oturum çerezlerini temizle (sunucu çağrısı başarısız olabilir, önemsiz).
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  redirect("/?hesap=silindi");
}
