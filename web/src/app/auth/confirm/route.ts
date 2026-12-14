import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { guvenliYol } from "@/lib/guvenli-yonlendirme";
import { YENILEME_CEREZI, YENILEME_SAYFASI, YENILEME_SURESI_SN } from "@/lib/sifre-yenileme";

/** E-posta doğrulama bağlantısı buraya gelir.
 *  İki biçim desteklenir: token_hash+type (önerilen şablon) ve code (PKCE varsayılanı). */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const sonra = guvenliYol(q.get("sonra"));
  const supabase = await createClient();

  const tokenHash = q.get("token_hash");
  const type = q.get("type") as EmailOtpType | null;
  const code = q.get("code");

  let hata = true;
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    hata = Boolean(error);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    hata = Boolean(error);
  }

  const hedef = request.nextUrl.clone();
  hedef.search = "";
  if (hata) {
    hedef.pathname = "/giris";
    hedef.searchParams.set("dogrulama", "hata");
  } else {
    hedef.pathname = sonra;
  }
  const yanit = NextResponse.redirect(hedef);
  // Şifre yenileme bağlantısı: oturum yalnızca yeni şifreyi belirlemek için kullanılabilsin.
  if (!hata && (type === "recovery" || sonra === YENILEME_SAYFASI)) {
    yanit.cookies.set(YENILEME_CEREZI, "1", {
      httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: YENILEME_SURESI_SN,
    });
  }
  return yanit;
}
