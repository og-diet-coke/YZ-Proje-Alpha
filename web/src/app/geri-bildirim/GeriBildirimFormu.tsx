"use client";

import { startTransition, useActionState } from "react";
import { geriBildirimGonder, type GeriBildirimDurumu } from "./actions";
import { METIN_SINIRI, SORULAR } from "@/lib/geri-bildirim";
import { Bildirim } from "@/components/Alan";

export function GeriBildirimFormu() {
  const [durum, eylem, bekliyor] = useActionState<GeriBildirimDurumu, FormData>(geriBildirimGonder, {});
  return (
    // onSubmit + startTransition: hata olursa yazılanlar silinmesin.
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => eylem(fd));
      }}
    >
      {SORULAR.map((s, i) => (
        <fieldset key={s.kod} className="kart space-y-2">
          <legend className="sr-only">{s.soru}</legend>
          <p className="font-medium" aria-hidden="true">
            <span className="text-stone-400">{i + 1}. </span>{s.soru}
          </p>
          {s.tur === "metin" ? (
            <textarea name={s.kod} rows={3} maxLength={METIN_SINIRI} className="girdi" placeholder={s.ipucu} aria-label={s.soru} />
          ) : (
            <div className="flex flex-wrap gap-2">
              {s.secenekler.map(([kod, ad]) => (
                <label key={kod}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-stone-200 px-3 py-1.5 text-sm hover:border-stone-400 has-[:checked]:border-marka-600 has-[:checked]:bg-marka-50">
                  <input type={s.tur === "tek" ? "radio" : "checkbox"} name={s.kod} value={kod} /> {ad}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      ))}
      {durum.hata && <Bildirim tur="hata">{durum.hata}</Bildirim>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="dugme" disabled={bekliyor}>{bekliyor ? "Gönderiliyor…" : "Gönder"}</button>
        <span className="text-xs text-stone-500">Tüm sorular isteğe bağlıdır. Yanıtlarınızı yalnızca site yöneticisi görür.</span>
      </div>
    </form>
  );
}
