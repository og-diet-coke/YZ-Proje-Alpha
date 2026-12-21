import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TasinmazFormu } from "@/app/tasinmaz/yeni/TasinmazFormu";
import { tasinmazGuncelle } from "../actions";
import { kullaniciGerekli } from "@/lib/oturum";
import { kiraModeliVar, konumAdlari, tasinmazGetir, turAdlari } from "@/lib/veri";
import { arsaBilgisiOku } from "@/lib/arsa";
import { amacOku } from "@/lib/kiralik";

export const metadata: Metadata = { title: "Bilgileri düzenle" };

export default async function TasinmazDuzenle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await kullaniciGerekli(`/tasinmaz/${id}/duzenle`);
  const [kayit, turMap, kiraAcik] = await Promise.all([tasinmazGetir(id), turAdlari(), kiraModeliVar()]); // RLS: başkasınınki → null
  if (!kayit) notFound();
  const { t } = kayit;
  const k = (await konumAdlari([t.neighborhood_id])).get(t.neighborhood_id);
  const turler = [...turMap].map(([code, x]) => ({ code, ...x }));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href={`/tasinmaz/${t.id}`} className="text-sm text-stone-500 hover:text-stone-800">← Taşınmaza dön</Link>
        <h1 className="mt-1 text-2xl font-bold">Bilgileri düzenle</h1>
        <p className="text-sm text-stone-600">
          Kaydettiğinizde güncel bilgilerle yeni bir öneri hesaplanır (arsa hariç). Önceki öneriler geçmişte kalır.
        </p>
      </div>
      <TasinmazFormu
        turler={turler}
        kaydet={tasinmazGuncelle.bind(null, t.id)}
        dugmeMetni="Kaydet ve yeniden öner"
        kiraAcik={kiraAcik}
        baslangic={{
          title: t.title,
          property_type_code: t.property_type_code,
          konum: t.province_id && t.district_id ? { il: t.province_id, ilce: t.district_id, mahalle: t.neighborhood_id } : null,
          konumMetni: k ? `${k.neighborhood_name} · ${k.district_name} / ${k.province_name}` : null,
          street_name: t.street_name,
          gross_area_m2: t.gross_area_m2,
          net_area_m2: t.net_area_m2,
          building_age: t.building_age,
          floor: t.floor,
          building_total_floors: t.building_total_floors,
          arsa: arsaBilgisiOku(t.attributes),
          amac: amacOku(t.attributes),
        }}
      />
    </div>
  );
}
