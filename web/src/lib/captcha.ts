/** Robot doğrulaması (Cloudflare Turnstile). Supabase Auth'ta CAPTCHA açıksa kayıt, giriş ve şifre sıfırlama
 *  isteklerinde jeton zorunludur. Site anahtarı tanımlı değilse kutucuk gösterilmez ve jeton gönderilmez
 *  (Supabase'de CAPTCHA kapalıyken site eskisi gibi çalışır). Açma sırası: önce web'e anahtar, sonra Supabase. */

/** Turnstile'ın forma eklediği gizli alanın adı. */
export const CAPTCHA_ALANI = "cf-turnstile-response";

/** Formdan jetonu okur; yoksa ya da boşsa undefined (Supabase'e hiç gönderilmez). */
export function captchaJetonu(fd: FormData): string | undefined {
  const v = fd.get(CAPTCHA_ALANI);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}
