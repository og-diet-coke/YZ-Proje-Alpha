import type { Metadata } from "next";
import { DovizCevirici } from "@/components/DovizCevirici";
import { tutarOku } from "@/lib/doviz";
import { formatSayi } from "@/lib/format";

export const metadata: Metadata = { title: "Döviz karşılığı" };

export default async function Doviz({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const tl = q.tl ? tutarOku(q.tl) : null;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Döviz karşılığı</h1>
        <p className="text-sm text-stone-600">Bir TL tutarının (ör. önerilen fiyatın) dolar, euro ve sterlin karşılığını görün.</p>
      </div>
      <DovizCevirici baslangicTutar={tl !== null ? formatSayi(Math.round(tl)) : undefined} />
    </div>
  );
}
