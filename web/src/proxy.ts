import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { YENILEME_CEREZI, YENILEME_SAYFASI, yenilemedeIzinli } from "./lib/sifre-yenileme";

/** Her istekte Supabase oturumunu yeniler; korumalı sayfalara oturumsuz erişimi girişe yönlendirir.
 *  Not: bu yalnızca kullanıcı deneyimi içindir — asıl yetki veri tabanındaki RLS'tedir. */
const KORUMALI = ["/panel", "/tasinmaz", "/hesap", "/geri-bildirim"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response; // yapılandırılmamış ortam: sayfalar kendi hata mesajını gösterir

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims(): süresi dolmak üzereyse oturumu yeniler (çerezleri yazar) ve belirtecin imzasını yerel olarak
  // doğrular (JWKS önbellekli) → her istekte Auth sunucusuna gidiş-dönüş yok. getSession()'a tek başına güvenilmez.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? { id: data.claims.sub } : null;
  const path = request.nextUrl.pathname;
  // Şifre yenileme bağlantısıyla açılmış oturum: yeni şifre belirlenmeden başka sayfaya geçilmez.
  if (user && request.cookies.get(YENILEME_CEREZI) && !yenilemedeIzinli(path)) {
    const to = request.nextUrl.clone();
    to.pathname = YENILEME_SAYFASI;
    to.search = "";
    return NextResponse.redirect(to);
  }
  if (!user && KORUMALI.some((p) => path === p || path.startsWith(p + "/"))) {
    const to = request.nextUrl.clone();
    to.pathname = "/giris";
    to.searchParams.set("sonra", path);
    return NextResponse.redirect(to);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
