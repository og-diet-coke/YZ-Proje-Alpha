"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { BaslikDurumu } from "@/app/tasinmaz/[id]/actions";

/** Sayfa başlığı + yerinde ad değiştirme. Boş bırakılırsa ad kaldırılır (otomatik başlık kullanılır). */
export function BaslikDuzenle({
  baslik, mevcut, eylem,
}: {
  baslik: string;
  mevcut: string | null;
  eylem: (d: BaslikDurumu, fd: FormData) => Promise<BaslikDurumu>;
}) {
  const [duzenle, setDuzenle] = useState(false);
  const [durum, gonder, bekliyor] = useActionState<BaslikDurumu, FormData>(eylem, {});
  const girdi = useRef<HTMLInputElement>(null);
  const sonDurum = useRef(durum);

  useEffect(() => {
    if (durum !== sonDurum.current && durum.tamam) setDuzenle(false);
    sonDurum.current = durum;
  }, [durum]);
  useEffect(() => {
    if (duzenle) girdi.current?.select();
  }, [duzenle]);

  if (!duzenle)
    return (
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-2xl font-bold">{baslik}</h1>
        <button type="button" onClick={() => setDuzenle(true)} className="text-sm text-marka-700 hover:underline">
          {mevcut ? "Adı değiştir" : "Ad ver"}
        </button>
      </div>
    );

  return (
    <form action={gonder} className="max-w-xl space-y-1">
      <h1 className="sr-only">{baslik}</h1>
      <label htmlFor="title" className="text-sm font-medium text-stone-700">Taşınmazın adı</label>
      <div className="flex flex-wrap gap-2">
        <input ref={girdi} id="title" name="title" defaultValue={mevcut ?? ""} maxLength={80}
          className="girdi min-w-0 flex-1" placeholder="ör. Annemin evi" aria-invalid={!!durum.hata}
          onKeyDown={(e) => { if (e.key === "Escape") setDuzenle(false); }} />
        <button className="dugme" disabled={bekliyor}>{bekliyor ? "Kaydediliyor…" : "Kaydet"}</button>
        <button type="button" className="dugme-ikincil" onClick={() => setDuzenle(false)}>Vazgeç</button>
      </div>
      {durum.hata && <p className="hata" role="alert">{durum.hata}</p>}
      <p className="text-xs text-stone-500">Boş bırakıp kaydederseniz otomatik ad (mahalle · tür) kullanılır.</p>
    </form>
  );
}
