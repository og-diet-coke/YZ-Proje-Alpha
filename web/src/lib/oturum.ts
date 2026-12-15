import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { supabaseHazirMi } from "./supabase/env";

/** Sayfaların ihtiyaç duyduğu kadarı: kimlik, e-posta ve kayıtta yazılan meta veri. */
export type OturumKullanicisi = { id: string; email: string | null; user_metadata: Record<string, unknown> };

/** İstek başına bir kez: oturumdaki kullanıcı.
 *  getClaims(), oturum belirtecinin imzasını projenin açık anahtarıyla (JWKS, önbellekli) YEREL olarak doğrular —
 *  getUser()'ın her sayfada yaptığı Auth sunucusu gidiş-dönüşü olmaz (veri tabanı Singapur'da; her gidiş-dönüş
 *  sayfayı belirgin yavaşlatıyordu). Proje eski simetrik anahtar kullanıyorsa kütüphane kendiliğinden getUser()'a döner.
 *  Asıl yetki yine RLS'te: her sorgu aynı belirteçle gider ve veri tabanı da doğrular. */
export const oturumKullanicisi = cache(async (): Promise<OturumKullanicisi | null> => {
  await cookies(); // sayfayı her istekte dinamik yap (ortam ayarı eksik olsa bile statik önbelleğe alınmasın)
  if (!supabaseHazirMi()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (error || !c?.sub) return null;
  return {
    id: c.sub,
    email: typeof c.email === "string" ? c.email : null,
    user_metadata: (c.user_metadata as Record<string, unknown> | undefined) ?? {},
  };
});

/** Korumalı sayfalar için: kullanıcı yoksa girişe gönder (proxy'ye ek güvence). */
export async function kullaniciGerekli(sonra: string) {
  const u = await oturumKullanicisi();
  if (!u) redirect(`/giris?sonra=${encodeURIComponent(sonra)}`);
  return u;
}
