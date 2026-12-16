"use client";

import { useState } from "react";
import { TEMALAR, TEMA_CEREZI, YAZI_BOYUTLARI, YAZI_CEREZI, type Tema, type YaziBoyutu } from "@/lib/gorunum";

const BIR_YIL = 60 * 60 * 24 * 365;

function cerezYaz(ad: string, deger: string) {
  document.cookie = `${ad}=${deger}; path=/; max-age=${BIR_YIL}; SameSite=Lax`;
}

/** Seçim anında uygulanır (sayfa yenilenmez) ve çereze yazılır; sonraki sayfalarda sunucu aynı görünümü çizer. */
export function GorunumAyarlari({ tema, yazi }: { tema: Tema; yazi: YaziBoyutu }) {
  const [t, setT] = useState(tema);
  const [y, setY] = useState(yazi);

  return (
    <div className="space-y-6">
      <fieldset className="kart space-y-3">
        <legend className="sr-only">Tema</legend>
        <h2 className="font-semibold">Tema</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {TEMALAR.map((x) => (
            <label key={x.deger}
              className={`flex cursor-pointer gap-3 rounded-md border px-3 py-2 text-sm ${t === x.deger ? "border-marka-600 bg-marka-50" : "border-stone-200"}`}>
              <input type="radio" name="tema" value={x.deger} checked={t === x.deger} className="mt-1"
                onChange={() => { setT(x.deger); document.documentElement.dataset.tema = x.deger; cerezYaz(TEMA_CEREZI, x.deger); }} />
              <span>
                <span className="flex items-center gap-2 font-medium">
                  {x.ad}
                  <span aria-hidden className="flex overflow-hidden rounded-full border border-stone-300">
                    {x.renkler.map((r) => <span key={r} className="h-3 w-3" style={{ background: r }} />)}
                  </span>
                </span>
                <span className="block text-stone-500">{x.aciklama}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="kart space-y-3">
        <legend className="sr-only">Yazı boyutu</legend>
        <h2 className="font-semibold">Yazı boyutu</h2>
        <div className="flex flex-wrap gap-2">
          {YAZI_BOYUTLARI.map((x) => (
            <label key={x.deger}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${y === x.deger ? "border-marka-600 bg-marka-50" : "border-stone-200"}`}>
              <input type="radio" name="yazi" value={x.deger} checked={y === x.deger}
                onChange={() => { setY(x.deger); document.documentElement.dataset.yazi = x.deger; cerezYaz(YAZI_CEREZI, x.deger); }} />
              {x.ad}
            </label>
          ))}
        </div>
        <p className="text-sm text-stone-500">Tarayıcınızın yakınlaştırma ayarıyla (Ctrl + / Ctrl −) birlikte çalışır.</p>
      </fieldset>

      <p className="text-xs text-stone-500">
        Tercihleriniz yalnızca bu tarayıcıda, bir çerezde saklanır; hesabınıza kaydedilmez ve kişisel veri içermez.
      </p>
    </div>
  );
}
