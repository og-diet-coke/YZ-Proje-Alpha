import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { basligiDegistir, tasinmazSil } from "./actions";
import { TahminPaneli } from "@/components/TahminPaneli";
import { BaslikDuzenle } from "@/components/BaslikDuzenle";
import { OneriGecmisi } from "@/components/OneriGecmisi";
import { Bildirim } from "@/components/Alan";
import { formatSayi, formatTarih, formatYuzde } from "@/lib/format";
import { kullaniciGerekli } from "@/lib/oturum";
import { degisimYuzdesi } from "@/lib/tahmin-kaydi";
import { ozellikOzeti, tasinmazBasligi } from "@/lib/tasinmaz-ozeti";
import { ARSA, arsaBilgisiOku, imarAdi, tapuAdi } from "@/lib/arsa";
import { amacEtiketi, amacOku, ayniTurMu } from "@/lib/kiralik";
import { konumAdlari, tahminDetayi, tasinmazGetir, turAdlari } from "@/lib/veri";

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

  // 1. tur: taşınmaz + öneri geçmişi (tek sorgu) ve türler (bellekten) paralel.
  const [kayit, turler] = await Promise.all([tasinmazGetir(id), turAdlari()]); // RLS: başkasının taşınmazı → null
  if (!kayit) notFound();
  const { t, gecmis } = kayit;
  const tur = turler.get(t.property_type_code ?? "");

  // Gösterilecek öneri: adresteki ?tahmin= (bu taşınmazın geçmişindeyse), yoksa en sonuncusu.
  const seciliId = gecmis.find((p) => p.id === q.tahmin)?.id ?? gecmis[0]?.id ?? null;
  // 2. tur: konum adı (çoğunlukla bellekten) ve seçili önerinin ayrıntısı (tek sorgu) paralel.
  const [konumlar, secili] = await Promise.all([
    konumAdlari([t.neighborhood_id]),
    seciliId ? tahminDetayi(seciliId, t.id) : Promise.resolve(null),
  ]);
  const k = konumlar.get(t.neighborhood_id);
  const seciliSatir = gecmis.find((p) => p.id === seciliId) ?? null;
  const sonOneriMi = seciliId === null || seciliId === gecmis[0]?.id;

  // Yeni öneri kaydedildiyse bir öncekine göre değişim (orta değer).
  const yeniKayit = Boolean(q.kaydedildi) && sonOneriMi && gecmis.length > 0;
  const oncekiDegisim =
    yeniKayit && gecmis[1] && ayniTurMu(gecmis[1], gecmis[0]) ? degisimYuzdesi(gecmis[1].predicted_price, gecmis[0].predicted_price) : null;
  const amac = amacOku(t.attributes);
  const kira = amac === "rent";
  const oneriAdi = kira ? "kira önerisi" : "fiyat önerisi";

  // Sokak serbest metin (street_name) olarak sorulur; resmî street_id hiç dolmadığı için eksikler listesinde gösterilmez.
  const eksik = t.missing_fields.filter((f) => f in ALAN_ADI).map((f) => ALAN_ADI[f]);
  const baslik = tasinmazBasligi(t, k?.neighborhood_name, tur?.ad);
  const ozet = ozellikOzeti(t, tur?.katUygulanir ?? true);

  const arsaMi = t.property_type_code === ARSA;
  const arsa = arsaBilgisiOku(t.attributes);
  const ozellikler: [string, string][] = arsaMi ? [
    ["Tür", tur?.ad ?? "Arsa"],
    ["Sokak / cadde", t.street_name ?? "—"],
    ["Arsa alanı", t.gross_area_m2 ? `${formatSayi(t.gross_area_m2)} m²` : "—"],
    ["İmar durumu", imarAdi(arsa.arsa_imar) ?? "—"],
    ["Emsal / KAKS", arsa.arsa_emsal !== undefined ? formatSayi(arsa.arsa_emsal) : "—"],
    ["Yola cephe", arsa.arsa_yola_cephe === undefined ? "—" : arsa.arsa_yola_cephe ? "Var" : "Yok"],
    ["Tapu", tapuAdi(arsa.arsa_tapu) ?? "—"],
  ] : [
    ["Tür", tur?.ad ?? "—"],
    ["Sokak / cadde", t.street_name ?? "—"],
    ["Brüt alan", t.gross_area_m2 ? `${formatSayi(t.gross_area_m2)} m²` : "—"],
    ["Net alan", t.net_area_m2 ? `${formatSayi(t.net_area_m2)} m²` : "—"],
    ["Bina yaşı", t.building_age !== null ? String(t.building_age) : "—"],
    ["Bulunduğu kat", tur && !tur.katUygulanir ? "Uygulanamaz" : t.floor !== null ? String(t.floor) : "—"],
    ["Binanın kat sayısı", t.building_total_floors !== null ? String(t.building_total_floors) : "—"],
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/panel" className="text-sm text-stone-500 hover:text-stone-800">← Taşınmazlarım</Link>
        <BaslikDuzenle baslik={baslik} mevcut={t.title} eylem={basligiDegistir.bind(null, t.id)} />
        <p className="text-sm text-stone-600">
          {[t.title ? [tur?.ad, k?.neighborhood_name].filter(Boolean).join(" · ") : null,
            t.street_name, k ? `${k.district_name} / ${k.province_name}` : null, amacEtiketi(amac)].filter(Boolean).join(" · ")}
        </p>
        {ozet && <p className="text-sm text-stone-500">{ozet}</p>}
      </div>

      {q.guncellendi && (
        <Bildirim tur="basari">{arsaMi ? "Bilgiler güncellendi." : `Bilgiler güncellendi. Yeni bilgilerle ${oneriAdi} hesaplanıyor…`}</Bildirim>
      )}
      {q.yeni && (
        <Bildirim tur="basari">
          {arsaMi ? "Arsa kaydedildi." : `Taşınmaz kaydedildi. ${kira ? "Kira" : "Fiyat"} önerisi hesaplanıyor; ilk hesaplama bir dakikaya kadar sürebilir.`}
        </Bildirim>
      )}
      {yeniKayit && (
        <Bildirim tur="basari">
          Yeni {oneriAdi} kaydedildi.
          {oncekiDegisim !== null &&
            (Math.abs(oncekiDegisim) < 0.05
              ? " Orta değer bir önceki öneriyle aynı."
              : ` Orta değer bir önceki öneriye göre ${formatYuzde(oncekiDegisim)} değişti.`)}
        </Bildirim>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        {arsaMi ? (
          <section className="kart space-y-2">
            <h2 className="font-semibold">Fiyat önerisi</h2>
            <p className="text-sm text-stone-600">
              Arsa için şimdilik fiyat önerisi veremiyoruz: modelimiz konut ilanlarıyla eğitildi ve arsa satış fiyatlarına dair
              açık bir veri kaynağı henüz yok. Arsa bilgileriniz kayıtlı; arsa modeli hazır olduğunda bu sayfadan öneri alabileceksiniz.
            </p>
          </section>
        ) : (
        <TahminPaneli
          propertyId={t.id}
          kira={kira}
          otomatik={(Boolean(q.yeni) && gecmis.length === 0) || Boolean(q.guncellendi)}
          adlar={{ mahalle: k?.neighborhood_name, ilce: k?.district_name, tur: tur?.ad }}
          kayitli={secili}
          kayitliTarih={seciliSatir ? formatTarih(seciliSatir.created_at) : null}
          sonOneriMi={sonOneriMi}
          ayni={Boolean(q.ayni) && sonOneriMi}
        />
        )}

        <aside className="space-y-4">
          <OneriGecmisi tasinmazId={t.id} gecmis={gecmis} seciliId={seciliId} />

          <section className="kart">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Girilen bilgiler</h2>
              <Link href={`/tasinmaz/${t.id}/duzenle`} className="text-sm text-marka-700 hover:underline">Düzenle</Link>
            </div>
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
            <p className="mt-3 text-xs text-stone-500">
              Eklendi: {formatTarih(t.created_at)}
              {Date.parse(t.updated_at) - Date.parse(t.created_at) > 60_000 && <> · Son değişiklik: {formatTarih(t.updated_at)}</>}
            </p>
          </section>

          <form action={tasinmazSil.bind(null, t.id)}>
            <button className="text-sm text-rose-700 hover:underline">Bu taşınmazı sil</button>
          </form>
        </aside>
      </div>
    </div>
  );
}
