import type { Metadata } from "next";
import { cookies } from "next/headers";
import { GorunumAyarlari } from "@/components/GorunumAyarlari";
import { TEMA_CEREZI, YAZI_CEREZI, temaCoz, yaziCoz } from "@/lib/gorunum";

export const metadata: Metadata = { title: "Görünüm" };

export default async function Gorunum() {
  const c = await cookies();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Görünüm</h1>
        <p className="text-sm text-stone-600">Seçtiğiniz anda uygulanır.</p>
      </div>
      <GorunumAyarlari tema={temaCoz(c.get(TEMA_CEREZI)?.value)} yazi={yaziCoz(c.get(YAZI_CEREZI)?.value)} />
    </div>
  );
}
