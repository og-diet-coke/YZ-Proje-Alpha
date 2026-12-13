import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { tasinmazSil } from "./actions";
import { TahminPaneli } from "@/components/TahminPaneli";
import { Bildirim } from "@/components/Alan";
import { formatSayi, formatTarih, formatTLKisa } from "@/lib/format";
import { kullaniciGerekli } from "@/lib/oturum";
import { konumAdlari, tahminGecmisi, tasinmazGetir, turAdlari } from "@/lib/veri";

export const metadata: Metadata = { title: "Taşınmaz" };

const ALAN_ADI: Record<string, string> = {
  gross_area_m2: "brüt alan", net_area_m2: "net alan", building_age: "bina yaşı",
  floor: "bulunduğu kat", building_total_floors: "binanın kat sayısı", property_type_code: "taşınmaz türü",
};

export default async function TasinmazSayfasi({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  await kullaniciGerekli(`/tasinmaz/${id}`);

  const t = await tasinmazGetir(id); // RLS: başkasının taşınmazı → null
  if (!t) notFound();
  const [konumlar, turler, gecmis] = await Promise.all([konumAdlari([t.neighborhood_id]), turAdlari(), tahminGecmisi(t.id)]);
  const k = konumlar.get(t.neighborhood_id);
  const tur = turler.get(t.property_type_code ?? "");
  // Sokak formda sorulmuyor (ilk sürüm) → eksikler listesinde gösterilmez.
  const eksik = t.missing_fields.filter((f) => f in ALAN_ADI).map((f) => ALAN_ADI[f]);

  const ozellikler: [string, string][] = [
    ["Tür", tur?.ad ?? "—"],
    ["Brüt alan", t.gross_area_m2 ? `${formatSayi(t.gross_area_m2)} m²` : "—"],
    ["Net alan", t.net_area_m2 ? `${formatSayi(t.net_area_m2)} m²` : "—"],
    ["Bina yaşı", t.building_age !== null ? String(t.building_age) : "—"],
    ["Bulunduğu kat", tur && !tur.katUygulanir ? "Uygulanamaz" : t.floor !== null ? String(t.floor) : "—"],
    ["Binanın kat sayısı", t.building_total_floors !== null ? String(t.building_total_floors) : "—"],
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/panel" className="text-sm text-stone-500 hover:text-stone-800">← Taşınmazlarım</Link>
        <h1 className="mt-1 text-2xl font-bold">
          {tur?.ad ?? "Taşınmaz"}{k ? ` · ${k.neighborhood_name}` : ""}
        </h1>
        <p className="text-sm text-stone-600">{k ? `${k.district_name} / ${k.province_name}` : ""} · Satılık</p>
      </div>

      {q.yeni && <Bildirim tur="basari">Taşınmaz kaydedildi. Fiyat önerisi hesaplanıyor; ilk hesaplama bir dakikaya kadar sürebilir.</Bildirim>}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <TahminPaneli
          propertyId={t.id}
          otomatik={Boolean(q.yeni)}
          adlar={{ mahalle: k?.neighborhood_name, ilce: k?.district_name, tur: tur?.ad }}
        />

        <aside className="space-y-4">
          <section className="kart">
            <h2 className="mb-3 font-semibold">Girilen bilgiler</h2>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              {ozellikler.map(([a, d]) => (
                <div key={a} className="contents">
                  <dt className="text-stone-500">{a}</dt>
                  <dd className="text-right font-medium">{d}</dd>
                </div>
              ))}
            </dl>
            {eksik.length > 0 && (
              <p className="mt-3 text-xs text-stone-500">Eksik: {eksik.join(", ")}. Hesaplayıcı bunları tahmin eder.</p>
            )}
          </section>

          {gecmis.length > 0 && (
            <section className="kart">
              <h2 className="mb-3 font-semibold">Önceki öneriler</h2>
              <ul className="space-y-2 text-sm">
                {gecmis.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span className="text-stone-500">{formatTarih(p.created_at)}</span>
                    <span className="font-medium">
                      {p.price_lower !== null && p.price_upper !== null
                        ? `${formatTLKisa(p.price_lower)} – ${formatTLKisa(p.price_upper)}`
                        : formatTLKisa(p.predicted_price)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <form action={tasinmazSil.bind(null, t.id)}>
            <button className="text-sm text-rose-700 hover:underline">Bu taşınmazı sil</button>
          </form>
        </aside>
      </div>
    </div>
  );
}
