import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

/** Sunucu bileşenleri, server action'lar ve route handler'lar için Supabase istemcisi (kullanıcı oturumuyla, RLS geçerli). */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Sunucu bileşeninden çağrıldıysa çerez yazılamaz; oturum yenilemeyi proxy.ts yapar.
        }
      },
    },
  });
}
