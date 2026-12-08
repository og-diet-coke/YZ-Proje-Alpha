"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Tarayıcı istemcisi: yalnızca herkese açık okumalar (il/ilçe/mahalle) için. Yetki RLS'tedir. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
  );
}
