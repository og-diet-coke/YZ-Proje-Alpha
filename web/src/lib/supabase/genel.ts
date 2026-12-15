import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/** Oturumsuz (anon) sunucu istemcisi — yalnızca HERKESE AÇIK başvuru verisi için (türler, konum adları).
 *  Kullanıcıya özel hiçbir şey bununla okunmaz; RLS anon rolüne yalnızca bu tabloları açıyor. */
let istemci: SupabaseClient | null = null;
export function genelIstemci(): SupabaseClient {
  if (!istemci) {
    const { url, key } = supabaseEnv();
    istemci = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return istemci;
}

/** Sunucu örneği yaşadıkça bellekte tutulan basit süreli önbellek (başvuru verisi nadiren değişir). */
export function sureliOnbellek<T>(sureMs: number) {
  const kayit = new Map<string, { deger: T; bitis: number }>();
  return {
    al(anahtar: string): T | undefined {
      const k = kayit.get(anahtar);
      if (!k) return undefined;
      if (k.bitis < Date.now()) {
        kayit.delete(anahtar);
        return undefined;
      }
      return k.deger;
    },
    koy(anahtar: string, deger: T) {
      if (kayit.size > 5000) kayit.clear(); // sınırsız büyümesin
      kayit.set(anahtar, { deger, bitis: Date.now() + sureMs });
    },
  };
}
