import Link from "next/link";
import { formatTarih, formatYuzde } from "@/lib/format";
import { degisimYuzdesi } from "@/lib/tahmin-kaydi";
import { ayniTurMu, kiraMi, oneriAraligi } from "@/lib/kiralik";
import type { TahminSatiri } from "@/lib/veri";


/** Bir taşınmazın öneri geçmişi (yeniden eskiye). Her satır tıklanınca o önerinin ayrıntısı gösterilir.
 *  Satırda bir önceki öneriye göre orta değer değişimi ve fiyat modelinin değişip değişmediği yazar. */
export function OneriGecmisi({
  tasinmazId, gecmis, seciliId,
}: { tasinmazId: string; gecmis: TahminSatiri[]; seciliId: string | null }) {
  if (gecmis.length === 0) return null;
  return (
    <section className="kart">
      <h2 className="font-semibold">Öneri geçmişi</h2>
      <p className="mb-3 text-xs text-stone-500">
        {gecmis.length > 1 ? "Ayrıntısını görmek için bir öneriye tıklayın." : "Bu taşınmaz için alınan öneriler burada listelenir."}
      </p>
      <ol className="space-y-1.5 text-sm">
        {gecmis.map((p, i) => {
          const onceki = gecmis[i + 1];
          const karsilastirilir = onceki !== undefined && ayniTurMu(onceki, p);
          const degisim = onceki && karsilastirilir ? degisimYuzdesi(onceki.predicted_price, p.predicted_price) : null;
          const modelDegisti = onceki !== undefined && onceki.model_version_id !== p.model_version_id;
          const seciliMi = p.id === seciliId;
          return (
            <li key={p.id}>
              <Link
                href={i === 0 ? `/tasinmaz/${tasinmazId}` : `/tasinmaz/${tasinmazId}?tahmin=${p.id}`}
                scroll={false}
                aria-current={seciliMi ? "true" : undefined}
                className={`block rounded-md border px-3 py-2 transition ${
                  seciliMi ? "border-marka-600 bg-marka-50" : "border-stone-200 hover:border-stone-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{oneriAraligi(p)}</span>
                  {i === 0 && (
                    <span className="rounded bg-marka-600 px-1.5 py-0.5 text-[10px] font-semibold text-marka-ust">EN SON</span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-2 text-xs text-stone-500">
                  <span>{formatTarih(p.created_at)}</span>
                  {degisim !== null && (
                    <span className={degisim >= 0.05 ? "text-emerald-700" : degisim <= -0.05 ? "text-rose-700" : ""}>
                      {Math.abs(degisim) < 0.05 ? "değişim yok" : `${formatYuzde(degisim)} öncekine göre`}
                    </span>
                  )}
                </div>
                {onceki && !karsilastirilir ? (
                  <p className="mt-0.5 text-[11px] text-stone-500">{kiraMi(p) ? "Satılıktan kiralığa geçildi" : "Kiralıktan satılığa geçildi"}</p>
                ) : modelDegisti && <p className="mt-0.5 text-[11px] text-stone-500">Fiyat modeli güncellendi</p>}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
