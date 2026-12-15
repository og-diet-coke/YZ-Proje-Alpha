"use client";

import { useActionState, useState } from "react";
import { hesabiSil, type SilmeDurumu } from "./actions";

export function HesapSilFormu() {
  const [acik, setAcik] = useState(false);
  const [durum, gonder, bekliyor] = useActionState<SilmeDurumu, FormData>(hesabiSil, {});
  if (!acik)
    return (
      <button type="button" className="rounded-md border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
        onClick={() => setAcik(true)}>
        Hesabımı sil…
      </button>
    );
  return (
    <form action={gonder} className="space-y-3 rounded-md border border-rose-200 bg-rose-50 p-4">
      <p className="text-sm text-rose-900">
        Hesabınız, taşınmazlarınız, fiyat önerileriniz ve geri bildirimleriniz <strong>kalıcı olarak</strong> silinir.
        Bu işlem geri alınamaz.
      </p>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium text-rose-900">Onay için e-posta adresinizi yazın</label>
        <input id="email" name="email" type="email" autoComplete="off" required className="girdi" />
      </div>
      <label className="flex items-start gap-2 text-sm text-rose-900">
        <input type="checkbox" name="onay" className="mt-1" required /> Silmenin geri alınamayacağını anladım.
      </label>
      {durum.hata && <p className="hata" role="alert">{durum.hata}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
          disabled={bekliyor}>
          {bekliyor ? "Siliniyor…" : "Hesabımı kalıcı olarak sil"}
        </button>
        <button type="button" className="dugme-ikincil" onClick={() => setAcik(false)}>Vazgeç</button>
      </div>
    </form>
  );
}
