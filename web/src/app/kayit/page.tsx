import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KayitFormu } from "./KayitFormu";
import { oturumKullanicisi } from "@/lib/oturum";

export const metadata: Metadata = { title: "Kayıt ol" };

export default async function KayitSayfasi() {
  if (await oturumKullanicisi()) redirect("/panel");
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Kayıt ol</h1>
      <p className="text-sm text-stone-600">Hesap oluşturun, evinizin bilgilerini girin ve fiyat önerisi alın.</p>
      <KayitFormu />
    </div>
  );
}
