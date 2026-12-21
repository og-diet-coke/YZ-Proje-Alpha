import Link from "next/link";
import { formatTarih, formatYuzde } from "@/lib/format";
import { degisimYuzdesi } from "@/lib/tahmin-kaydi";
import { ozellikOzeti, tasinmazBasligi } from "@/lib/tasinmaz-ozeti";
import type { KonumAdi, TahminOzeti, TasinmazSatiri } from "@/lib/veri";
import { ARSA } from "@/lib/arsa";
import { amacEtiketi, amacOku, ayniTurMu, oneriAraligi } from "@/lib/kiralik";

/** Panel listesindeki taşınmaz kartı. Her taşınmaz için TEK kart: yeniden alınan öneriler yeni kart açmaz,
 *  kartın altında "N öneri · önceki …" satırıyla özetlenir. */
export function TasinmazKarti({
  t, konum: k, tur, ozet: o,
}: {
  t: TasinmazSatiri;
  konum?: KonumAdi;
  tur?: { ad: string; katUygulanir: boolean };
  ozet?: TahminOzeti;
}) {
  const ozellik = ozellikOzeti(t, tur?.katUygulanir ?? true);
  const degisim = o?.onceki && ayniTurMu(o.onceki, o.son) ? degisimYuzdesi(o.onceki.predicted_price, o.son.predicted_price) : null;
  const amac = amacOku(t.attributes);
  return (
    <Link href={`/tasinmaz/${t.id}`} className="kart block h-full transition hover:border-marka-600">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{tasinmazBasligi(t, k?.neighborhood_name, tur?.ad)}</p>
          <p className="text-sm text-stone-600">
            {[t.title ? [tur?.ad, k?.neighborhood_name].filter(Boolean).join(" · ") : null,
              k ? `${k.district_name} / ${k.province_name}` : null].filter(Boolean).join(" · ")}
          </p>
          {ozellik && <p className="mt-0.5 text-xs text-stone-500">{ozellik}</p>}
        </div>
        <span className="shrink-0 rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">{amacEtiketi(amac)}</span>
      </div>
      <div className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
        {o ? (
          <>
            <p>
              <span className="text-stone-500">Son öneri: </span>
              <span className="font-semibold text-marka-700">{oneriAraligi(o.son)}</span>
              <span className="text-stone-400"> · {formatTarih(o.son.created_at)}</span>
            </p>
            {o.onceki && (
              <p className="text-xs text-stone-500">
                {o.sayi} öneri · önceki: {oneriAraligi(o.onceki)}
                {degisim !== null && Math.abs(degisim) >= 0.05 && (
                  <span className={degisim > 0 ? "text-emerald-700" : "text-rose-700"}> ({formatYuzde(degisim)})</span>
                )}
              </p>
            )}
          </>
        ) : (
          <p className="text-stone-500">
            {t.property_type_code === ARSA ? "Arsa için fiyat önerisi henüz verilmiyor."
              : amac === "rent" ? "Henüz kira önerisi alınmadı →" : "Henüz fiyat önerisi alınmadı →"}
          </p>
        )}
        <p className="text-xs text-stone-400">Eklendi: {formatTarih(t.created_at)}</p>
      </div>
    </Link>
  );
}
