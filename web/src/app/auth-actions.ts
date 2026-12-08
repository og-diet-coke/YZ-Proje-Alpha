"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { girisSema, hatalariTopla, kayitSema } from "@/lib/kayit-sema";
import { guvenliYol } from "@/lib/guvenli-yonlendirme";

export type FormDurumu = { hatalar?: Record<string, string>; mesaj?: string; tamam?: boolean; degerler?: Record<string, string> };

/** Supabase hata mesajlarını kullanıcıya Türkçe ve bilgi sızdırmadan çevir. */
function authHatasi(kod: string | undefined, mesaj: string): string {
  const m = mesaj.toLowerCase();
  if (kod === "invalid_credentials" || m.includes("invalid login")) return "E-posta veya şifre hatalı.";
  if (kod === "email_not_confirmed" || m.includes("not confirmed"))
    return "E-posta adresiniz henüz doğrulanmadı. Gelen kutunuzdaki bağlantıya tıklayın.";
  if (kod === "user_already_exists" || m.includes("already registered"))
    return "Bu e-posta ile bir hesap zaten var. Giriş yapmayı deneyin.";
  if (kod === "weak_password") return "Şifre çok zayıf. Daha uzun ve tahmin edilmesi zor bir şifre seçin.";
  if (kod === "over_email_send_rate_limit" || kod === "over_request_rate_limit" || m.includes("rate limit"))
    return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.";
  return "İşlem şu an tamamlanamadı. Lütfen tekrar deneyin.";
}

async function siteAdresi(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function girisYap(_: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const r = girisSema.safeParse(Object.fromEntries(fd));
  const degerler = { email: String(fd.get("email") ?? "") };
  if (!r.success) return { hatalar: hatalariTopla(r.error.issues), degerler };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(r.data);
  if (error) return { mesaj: authHatasi(error.code, error.message), degerler };
  redirect(guvenliYol(fd.get("sonra")));
}

export async function kayitOl(_: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const r = kayitSema.safeParse(Object.fromEntries(fd));
  const degerler = {
    full_name: String(fd.get("full_name") ?? ""),
    email: String(fd.get("email") ?? ""),
    phone: String(fd.get("phone") ?? ""),
  };
  if (!r.success) return { hatalar: hatalariTopla(r.error.issues), degerler };
  const { full_name, email, phone, password } = r.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // full_name: DB tetikleyicisi profiles'a yazar. phone: ilk girişte profiles.phone'a aktarılır (panel).
    options: { data: { full_name, phone }, emailRedirectTo: `${await siteAdresi()}/auth/confirm?sonra=/panel` },
  });
  if (error) return { mesaj: authHatasi(error.code, error.message), degerler };
  if (data.session) redirect("/panel"); // e-posta doğrulaması kapalıysa doğrudan oturum açılır
  return {
    tamam: true,
    mesaj: `${email} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsiniz.`,
  };
}

export async function cikisYap() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
