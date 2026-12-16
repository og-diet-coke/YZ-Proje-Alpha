import type { Metadata } from "next";
import Link from "next/link";
import { HesapSilFormu } from "./HesapSilFormu";
import { kullaniciGerekli } from "@/lib/oturum";

export const metadata: Metadata = { title: "Hesabım" };

export default async function Hesap() {
  const k = await kullaniciGerekli("/hesap");
  const m = k.user_metadata;
  const satirlar: [string, string][] = [
    ["Ad Soyad", typeof m.full_name === "string" ? m.full_name : "—"],
    ["E-posta", k.email ?? "—"],
    ["Telefon", typeof m.phone === "string" ? m.phone : "—"],
    ["Model geliştirme izni", m.model_egitimi_izni ? "Verildi" : "Verilmedi"],
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Hesabım</h1>

      <section className="kart">
        <h2 className="mb-3 font-semibold">Bilgilerim</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          {satirlar.map(([a, d]) => (
            <div key={a} className="contents">
              <dt className="text-stone-500">{a}</dt>
              <dd className="break-all font-medium">{d}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm">
          <Link href="/sifremi-unuttum" className="text-marka-700 hover:underline">Şifremi değiştir</Link>
          <span className="text-stone-400"> · </span>
          <Link href="/kvkk" className="text-marka-700 hover:underline">Kişisel verilerin korunması</Link>
          <span className="text-stone-400"> · </span>
          <Link href="/gorunum" className="text-marka-700 hover:underline">Görünüm (tema, yazı boyutu)</Link>
        </p>
      </section>

      <section className="kart space-y-2">
        <h2 className="font-semibold">Geri bildirim</h2>
        <p className="text-sm text-stone-600">Karşılaştığınız hataları ve görmek istediğiniz özellikleri bize iletin (2–3 dakika).</p>
        <Link href="/geri-bildirim" className="dugme">Geri bildirim formu</Link>
      </section>

      <section className="kart space-y-3">
        <h2 className="font-semibold text-rose-800">Hesabı sil</h2>
        <p className="text-sm text-stone-600">
          Hesabınızı ve tüm verilerinizi buradan kendiniz silebilirsiniz (KVKK md. 7 ve 11).
        </p>
        <HesapSilFormu />
      </section>
    </div>
  );
}
