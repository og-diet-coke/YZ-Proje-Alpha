"use client";

import { useState } from "react";

/** Şifre alanı + "göster/gizle" düğmesi. Düğme formu göndermez (type="button"). */
export function SifreGirdisi(props: {
  id: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  hata?: boolean;
}) {
  const [gorunur, setGorunur] = useState(false);
  return (
    <div className="relative">
      <input
        id={props.id}
        name={props.name}
        type={gorunur ? "text" : "password"}
        autoComplete={props.autoComplete}
        minLength={props.minLength}
        required
        className="girdi pr-11"
        aria-invalid={props.hata || undefined}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        onClick={() => setGorunur((g) => !g)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-stone-500 hover:text-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-marka-100"
        aria-label={gorunur ? "Şifreyi gizle" : "Şifreyi göster"}
        aria-pressed={gorunur}
        aria-controls={props.id}
        title={gorunur ? "Şifreyi gizle" : "Şifreyi göster"}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {gorunur && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
