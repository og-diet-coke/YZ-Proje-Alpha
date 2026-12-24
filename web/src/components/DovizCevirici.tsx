"use client";

import { useCallback, useEffect, useState } from "react";
import { Alan, Bildirim } from "@/components/Alan";
import { PARA_ADI, PARA_BIRIMLERI, formatDoviz, formatGun, formatKur, tlKarsiligi, tutarOku, yanitiCoz, type DovizYaniti } from "@/lib/doviz";

type Durum = { tur: "yukleniyor" } | { tur: "hata"; mesaj: string } | { tur: "hazir"; veri: DovizYaniti };

/** TL tutarını güncel kurlarla dövize çevirir. Üç durum: yükleniyor (iskelet), hata (tekrar dene), hazır. */
export function DovizCevirici({ baslangicTutar }: { baslangicTutar?: string }) {
  const [durum, setDurum] = useState<Durum>({ tur: "yukleniyor" });
  const [metin, setMetin] = useState(baslangicTutar ?? "5.000.000");

  const yukle = useCallback(async () => {
    setDurum({ tur: "yukleniyor" });
    try {
      const r = await fetch("/api/doviz", { signal: AbortSignal.timeout(12000) });
      const json: unknown = await r.json().catch(() => null);
      const veri = r.ok ? yanitiCoz(json) : null;
      if (veri) return setDurum({ tur: "hazir", veri });
      const mesaj = json && typeof json === "object" && "hata" in json && typeof json.hata === "string" ? json.hata : "Kurlar alınamadı.";
      setDurum({ tur: "hata", mesaj });
    } catch {
      setDurum({ tur: "hata", mesaj: "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin." });
    }
  }, []);

  useEffect(() => {
    void yukle();
  }, [yukle]);

  const tutar = tutarOku(metin);

  return (
    <div className="space-y-5">
      <div className="kart space-y-3">
        <Alan ad="tutar" etiket="Tutar (TL)" hata={metin.trim() !== "" && tutar === null ? "Geçerli bir tutar girin (ör. 4.750.000)." : undefined}>
          <input
            id="tutar"
            className="girdi"
            inputMode="decimal"
            autoComplete="off"
            value={metin}
            onChange={(e) => setMetin(e.target.value)}
            aria-describedby="tutar-hata"
          />
        </Alan>

        <div aria-live="polite" aria-busy={durum.tur === "yukleniyor"}>
          {durum.tur === "yukleniyor" && (
            <div className="space-y-2" role="status">
              <span className="sr-only">Kurlar yükleniyor…</span>
              {PARA_BIRIMLERI.map((p) => (
                <div key={p} className="h-12 animate-pulse rounded-md bg-stone-100" />
              ))}
              <p className="text-xs text-stone-500" aria-hidden>Kurlar yükleniyor…</p>
            </div>
          )}

          {durum.tur === "hata" && (
            <div className="space-y-3">
              <Bildirim tur="hata">{durum.mesaj}</Bildirim>
              <button type="button" className="dugme-ikincil" onClick={() => void yukle()}>Tekrar dene</button>
            </div>
          )}

          {durum.tur === "hazir" && (
            <ul className="divide-y divide-stone-200">
              {PARA_BIRIMLERI.map((p) => {
                const kur = durum.veri.kurlar[p];
                return (
                  <li key={p} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                    <span>
                      <span className="font-semibold">{PARA_ADI[p]}</span>
                      <span className="ml-2 text-xs text-stone-500">1 {p} = {formatKur(tlKarsiligi(kur))}</span>
                    </span>
                    <span className="text-xl font-bold text-marka-800">{tutar === null ? "—" : formatDoviz(tutar * kur, p)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {durum.tur === "hazir" && (
        <p className="text-xs text-stone-500">
          Kur tarihi: {formatGun(durum.veri.tarih)}. Kaynak: Avrupa Merkez Bankası referans kurları (Frankfurter API, ücretsiz). Kurlar
          iş günlerinde bir kez güncellenir; bankanızın alış/satış kuru farklı olabilir.
        </p>
      )}
    </div>
  );
}
