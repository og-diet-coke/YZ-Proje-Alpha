import type { Metadata } from "next";
import { TasinmazFormu } from "./TasinmazFormu";
import { tasinmazOlustur } from "./actions";
import { kullaniciGerekli } from "@/lib/oturum";
import { kiraModeliVar, turAdlari } from "@/lib/veri";

export const metadata: Metadata = { title: "Yeni taşınmaz" };

export default async function YeniTasinmaz() {
  await kullaniciGerekli("/tasinmaz/yeni");
  const [turMap, kiraAcik] = await Promise.all([turAdlari(), kiraModeliVar()]);
  const turler = [...turMap].map(([code, t]) => ({ code, ...t }));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Yeni taşınmaz</h1>
        <p className="text-sm text-stone-600">Evinizin bilgilerini girin; kaydettikten sonra fiyat (ya da kira) önerisi hesaplanır.</p>
      </div>
      <TasinmazFormu turler={turler} kaydet={tasinmazOlustur} kiraAcik={kiraAcik} />
    </div>
  );
}
