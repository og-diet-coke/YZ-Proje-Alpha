"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { girisSema, hatalariTopla, kayitSema, sifremiUnuttumSema, sifreYenileSema } from "@/lib/kayit-sema";
import { KVKK_SURUM } from "@/lib/kvkk";
import { captchaJetonu } from "@/lib/captcha";
import { YENILEME_CEREZI } from "@/lib/sifre-yenileme";

async function yenilemeIsaretiniSil() {
  (await cookies()).delete(YENILEME_CEREZI);
}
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
  if (kod === "email_address_not_authorized" || m.includes("not authorized"))
    return "Doğrulama e-postası gönderilemedi (sistemin e-posta ayarı henüz tamamlanmadı). Lütfen daha sonra tekrar deneyin.";
  if (kod === "same_password") return "Yeni şifre eskisiyle aynı olamaz.";
  if (kod === "captcha_failed" || m.includes("captcha"))
    return "Robot doğrulaması tamamlanamadı. Kutucuğun onaylanmasını bekleyip tekrar deneyin.";
  if (kod === "over_email_send_rate_limit" || kod === "over_request_rate_limit" || m.includes("rate limit"))
    return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.";
  return "İşlem şu an tamamlanamadı. Lütfen tekrar deneyin.";
}

/** E-posta bağlantılarının döneceği adres. Yayında SITE_URL tanımlanır (başlıklara güvenilmez);
 *  yerelde istekten türetilir. Supabase yalnızca "Redirect URLs" listesindeki adreslere yönlendirir. */
async function siteAdresi(): Promise<string> {
  const sabit = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (sabit) return sabit;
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
  const { error } = await supabase.auth.signInWithPassword({ ...r.data, options: { captchaToken: captchaJetonu(fd) } });
  if (error) return { mesaj: authHatasi(error.code, error.message), degerler };
  await yenilemeIsaretiniSil();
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
  const { full_name, email, phone, password, model_izni } = r.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // full_name: DB tetikleyicisi profiles'a yazar. phone: ilk girişte profiles.phone'a aktarılır (panel).
    // Onay kaydı: hangi aydınlatma metni sürümü, ne zaman; model eğitimi açık rızası ayrı ve isteğe bağlı.
    options: {
      data: {
        full_name, phone,
        kvkk_aydinlatma: { surum: KVKK_SURUM, zaman: new Date().toISOString() },
        model_egitimi_izni: model_izni === "on" ? { surum: KVKK_SURUM, zaman: new Date().toISOString() } : null,
      },
      emailRedirectTo: `${await siteAdresi()}/auth/confirm?sonra=/panel`,
      captchaToken: captchaJetonu(fd),
    },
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
  await yenilemeIsaretiniSil();
  redirect("/");
}

/** Sıfırlama bağlantısı ister. Hesabın var olup olmadığını SÖYLEMEZ (e-posta tahmin etmeyi önler). */
export async function sifreSifirlamaIste(_: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const r = sifremiUnuttumSema.safeParse(Object.fromEntries(fd));
  const degerler = { email: String(fd.get("email") ?? "") };
  if (!r.success) return { hatalar: hatalariTopla(r.error.issues), degerler };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(r.data.email, {
    redirectTo: `${await siteAdresi()}/auth/confirm?sonra=/sifre-yenile`,
    captchaToken: captchaJetonu(fd),
  });
  if (error && (error.code === "over_email_send_rate_limit" || error.code === "email_address_not_authorized" || error.code === "captcha_failed"))
    return { mesaj: authHatasi(error.code, error.message), degerler };
  return {
    tamam: true,
    mesaj: "Bu adrese kayıtlı bir hesap varsa şifre yenileme bağlantısı gönderildi. Gelen kutunuzu (ve istenmeyen klasörünü) kontrol edin.",
  };
}

/** Sıfırlama bağlantısıyla açılan oturumda yeni şifreyi kaydeder. */
export async function sifreYenile(_: FormDurumu, fd: FormData): Promise<FormDurumu> {
  const r = sifreYenileSema.safeParse(Object.fromEntries(fd));
  if (!r.success) return { hatalar: hatalariTopla(r.error.issues) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { mesaj: "Şifre yenileme bağlantısının süresi dolmuş. Yeni bir bağlantı isteyin." };
  const { error } = await supabase.auth.updateUser({ password: r.data.password });
  if (error) return { mesaj: authHatasi(error.code, error.message) };
  // Güvenlik: tüm cihazlardaki oturumları kapat; kullanıcı yeni şifresiyle yeniden giriş yapsın.
  await supabase.auth.signOut({ scope: "global" });
  await yenilemeIsaretiniSil();
  redirect("/giris?sifre=yenilendi"); // e-posta adresi adrese (URL) yazılmaz: geçmişe/günlüklere düşmesin
}

/** Şifre yenilemeden vazgeç: bağlantıyla açılan oturumu kapat. */
export async function sifreYenilemedenVazgec() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  await yenilemeIsaretiniSil();
  redirect("/giris");
}
