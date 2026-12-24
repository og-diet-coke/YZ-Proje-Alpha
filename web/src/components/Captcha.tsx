"use client";

import { useEffect, useRef, useState } from "react";
import { CAPTCHA_ALANI } from "@/lib/captcha";

type Turnstile = {
  render: (el: HTMLElement, secenekler: Record<string, unknown>) => string;
  reset: (kimlik?: string) => void;
  remove: (kimlik: string) => void;
};
declare global {
  interface Window { turnstile?: Turnstile }
}

/** Herkese açık site anahtarı (gizli değildir; gizli anahtar yalnızca Supabase panelinde durur). */
const SITE_ANAHTARI = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
const BETIK = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let yukleme: Promise<void> | null = null;
function betikYukle(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  yukleme ??= new Promise<void>((tamam, hata) => {
    const s = document.createElement("script");
    s.src = BETIK;
    s.async = true;
    s.onload = () => tamam();
    s.onerror = () => { yukleme = null; hata(new Error("Turnstile yüklenemedi")); };
    document.head.appendChild(s);
  });
  return yukleme;
}

/** Formun içine konur; Turnstile jetonu `cf-turnstile-response` gizli alanıyla forma eklenir.
 *  `sifirla` değişince (ör. sunucu eyleminden hata döndüğünde) kutucuk yenilenir: jetonlar tek kullanımlıktır. */
export function Captcha({ sifirla }: { sifirla?: unknown }) {
  const kutu = useRef<HTMLDivElement>(null);
  const kimlik = useRef<string | null>(null);
  const [yuklenemedi, setYuklenemedi] = useState(false);

  useEffect(() => {
    if (!SITE_ANAHTARI) return;
    let iptal = false;
    betikYukle()
      .then(() => {
        if (iptal || !kutu.current || !window.turnstile) return;
        kimlik.current = window.turnstile.render(kutu.current, {
          sitekey: SITE_ANAHTARI,
          language: "tr",
          theme: "auto",
          size: "flexible",
          "response-field-name": CAPTCHA_ALANI,
        });
      })
      .catch(() => { if (!iptal) setYuklenemedi(true); });
    return () => {
      iptal = true;
      if (kimlik.current && window.turnstile) window.turnstile.remove(kimlik.current);
      kimlik.current = null;
    };
  }, []);

  useEffect(() => {
    if (kimlik.current && window.turnstile) window.turnstile.reset(kimlik.current);
  }, [sifirla]);

  if (!SITE_ANAHTARI) return null;
  return (
    <div>
      <div ref={kutu} className="min-h-[65px]" aria-label="Robot doğrulaması" />
      {yuklenemedi && (
        <p className="hata">Robot doğrulaması yüklenemedi. Sayfayı yenileyin; reklam engelleyici açıksa bu site için kapatın.</p>
      )}
    </div>
  );
}
