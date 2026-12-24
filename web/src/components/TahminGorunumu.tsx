import Link from "next/link";
import type { Katki, Tahmin } from "@/lib/hesaplayici-types";
import { UYARI_METNI, dusukGuven } from "@/lib/hesaplayici-types";
import { formatTL, formatTLIsaretli, formatTLKisa, formatYuzde, formatSayi } from "@/lib/format";
import { Bildirim } from "./Alan";
import { gorunenDeger, type GorunenAdlar } from "@/lib/katki-metni";
import { kiraMi } from "@/lib/kiralik";

/** Modelin eğitim verisi 2024 İzmir ilanları + KFE güncellemesi (docs/hesaplayici/roller-arasi-talimatlar.md 2.2.1). */
const KFE_NOTU = "Tahmin, 2024 İzmir ilanlarından konut fiyat endeksiyle güncellenerek üretilmiştir.";
const KIRA_NOTU =
  "Kira önerisi, 2024 İzmir satış ilanlarıyla eğitilmiş fiyat modelinin tahmininin TCMB il kira/fiyat oranıyla (Kaynak: TCMB EVDS) aylık kiraya çevrilmesiyle üretilmiştir; kira ilanlarıyla eğitilmiş bir model değildir.";

export type { GorunenAdlar } from "@/lib/katki-metni";

export function TahminGorunumu({ t, adlar = {} }: { t: Tahmin; adlar?: GorunenAdlar }) {
  const dusuk = dusukGuven(t);
  const kira = kiraMi(t);
  const tl = (v: number) => (kira ? formatTL(v) : formatTLKisa(v));
  // Etkisi tam 0 olan satırlar (ör. modelin henüz öğrenemediği net/brüt oranı) gösterilmez.
  const katkilar = t.contributions.filter((c) => c.pct_effect !== 0 || c.try_effect !== 0);
  const enBuyuk = Math.max(1, ...katkilar.map((c) => Math.abs(c.pct_effect)));
  return (
    <div className="space-y-5">
      <div className="rounded-lg bg-marka-50 p-5">
        <p className="text-sm text-marka-800">{kira ? "Önerilen aylık kira aralığı" : "Önerilen satış fiyat aralığı"}</p>
        <p className="mt-1 text-3xl font-bold text-marka-800 sm:text-4xl">
          {tl(t.price_lower)} – {tl(t.price_upper)}
          {kira && <span className="ml-1 text-lg font-semibold sm:text-xl"> / ay</span>}
        </p>
        <p className="mt-2 text-sm text-stone-700">
          Orta değer: <strong>{formatTL(t.price)}{kira ? " / ay" : ""}</strong>
          <span className="text-stone-500">
            {/* Satışta kapsama oranı ilanlarla ölçüldü; kirada kiralık ilan olmadığından ölçülemedi. */}
            {kira
              ? ` · Aralık %${Math.round(t.confidence_level * 100)} güven düzeyiyle hesaplandı; gerçek kiralarla henüz doğrulanmadı`
              : ` · Benzer evlerin yaklaşık %${Math.round(t.confidence_level * 100)}'i bu aralıkta`}
          </span>
        </p>
        <p className="mt-1 text-xs">
          <Link href={`/doviz?tl=${Math.round(t.price)}`} className="text-marka-700 underline">Döviz karşılığına bak →</Link>
        </p>
        {dusuk && (
          <p className="mt-2 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Düşük güven</p>
        )}
      </div>

      {t.warnings.length > 0 && (
        <div className="space-y-2">
          {t.warnings.map((w) => (
            <Bildirim key={w} tur="uyari">{UYARI_METNI[w] ?? w}</Bildirim>
          ))}
        </div>
      )}

      {katkilar.length > 0 && (
        <div>
          <h3 className="font-semibold">{kira ? "Kirayı ne etkiledi?" : "Fiyatı ne etkiledi?"}</h3>
          <p className="mb-3 text-sm text-stone-500">
            {/* Baz değer modelin İzmir eğitim verisindeki tipik evdir; il farkı "Konum" satırındadır. */}
            {kira
              ? "Başlangıç noktası, modelin eğitildiği İzmir verisindeki tipik bir evin aylık kirası: "
              : "Başlangıç noktası, modelin eğitildiği İzmir verisindeki tipik bir evin fiyatı: "}
            <strong>{formatTL(t.base_price)}{kira ? " / ay" : ""}</strong>. Her satır bu {kira ? "kirayı" : "fiyatı"} yukarı ya da
            aşağı çeken etkiyi gösterir.
            {t.warnings.includes("regional_price_level") && " İzmir ile bu il arasındaki fiyat düzeyi farkı “Konum” satırındadır."}
          </p>
          <ul className="space-y-2">
            {katkilar.map((c) => (
              <KatkiSatiri key={c.feature} c={c} enBuyuk={enBuyuk} deger={gorunenDeger(c, t.warnings, adlar)} />
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-stone-500">
        {kira ? KIRA_NOTU : KFE_NOTU} Model: {t.model.label} ({formatSayi(t.model.n_train)} ilan). Bu bir tahmindir; ekspertiz raporu yerine geçmez.
      </p>
    </div>
  );
}

function KatkiSatiri({ c, enBuyuk, deger }: { c: Katki; enBuyuk: number; deger: string | null }) {
  const genislik = `${Math.max(2, (Math.abs(c.pct_effect) / enBuyuk) * 50)}%`;
  const arti = c.pct_effect >= 0;
  return (
    <li className="grid grid-cols-[minmax(0,9rem)_1fr_minmax(0,7rem)] items-center gap-3 text-sm sm:grid-cols-[12rem_1fr_9rem]">
      <div className="min-w-0">
        <p className="truncate font-medium">{c.label_tr}</p>
        <p className="truncate text-xs text-stone-500">
          {deger ?? "—"}
          {c.is_imputed && <span className="ml-1 rounded bg-stone-100 px-1 text-stone-600" title="Bu değeri siz girmediniz; benzer evlere göre tahmin edildi.">tahmin edildi</span>}
        </p>
      </div>
      {/* Ortası sıfır olan çubuk: sağa = fiyatı artıran, sola = düşüren */}
      <div className="relative h-4 rounded bg-stone-100" aria-hidden>
        <div className="absolute inset-y-0 left-1/2 w-px bg-stone-300" />
        <div
          className={`absolute inset-y-0 rounded ${arti ? "left-1/2 bg-marka-600" : "right-1/2 bg-rose-500"}`}
          style={{ width: genislik }}
        />
      </div>
      <div className={`text-right tabular-nums ${arti ? "text-marka-700" : "text-rose-700"}`}>
        <p className="font-medium">{formatYuzde(c.pct_effect)}</p>
        <p className="text-xs opacity-80">{formatTLIsaretli(c.try_effect)}</p>
      </div>
    </li>
  );
}
