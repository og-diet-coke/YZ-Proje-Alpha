/** Şifre yenileme bağlantısıyla açılan oturumu işaretleyen çerez.
 *  Supabase, yeni şifrenin kaydedilebilmesi için bağlantı tıklanınca oturum açar; bu çerez varken
 *  kullanıcı yeni şifreyi belirlemeden başka sayfaya gidemez (proxy.ts). Şifre kaydedilince ya da
 *  vazgeçilince silinir ve tüm oturumlar kapatılır. */
export const YENILEME_CEREZI = "alpha_sifre_yenileme";
export const YENILEME_SURESI_SN = 60 * 60; // Supabase bağlantısının varsayılan geçerlilik süresiyle aynı
export const YENILEME_SAYFASI = "/sifre-yenile";

/** Yenileme oturumunda gidilebilecek yollar. */
export function yenilemedeIzinli(yol: string): boolean {
  return yol === YENILEME_SAYFASI || yol.startsWith("/auth/") || yol === "/kvkk";
}
