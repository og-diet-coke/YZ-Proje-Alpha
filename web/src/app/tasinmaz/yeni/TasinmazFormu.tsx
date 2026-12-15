"use client";

import { startTransition, useActionState, useState } from "react";
import type { TasinmazFormDurumu } from "./actions";
import { Alan, Bildirim } from "@/components/Alan";
import { KonumSecici, type KonumBaslangici } from "@/components/KonumSecici";

export type TurSecenegi = { code: string; ad: string; katUygulanir: boolean };

/** Düzenlemede formun dolu gelmesi için kayıtlı değerler. */
export type TasinmazBaslangici = {
  title: string | null;
  property_type_code: string | null;
  konum: KonumBaslangici | null;
  gross_area_m2: number | null;
  net_area_m2: number | null;
  building_age: number | null;
  floor: number | null;
  building_total_floors: number | null;
};

const d = (v: number | null | undefined) => (v === null || v === undefined ? undefined : v);

/** Yeni taşınmaz ve düzenleme için ortak form. Eylem (oluştur / güncelle) dışarıdan verilir. */
export function TasinmazFormu({
  turler, kaydet, baslangic, dugmeMetni = "Kaydet ve fiyat önerisi al",
}: {
  turler: TurSecenegi[];
  kaydet: (d: TasinmazFormDurumu, fd: FormData) => Promise<TasinmazFormDurumu>;
  baslangic?: TasinmazBaslangici;
  dugmeMetni?: string;
}) {
  const [durum, eylem, bekliyor] = useActionState<TasinmazFormDurumu, FormData>(kaydet, {});
  const [tur, setTur] = useState(baslangic?.property_type_code ?? turler[0]?.code ?? "apartment");
  const h = durum.hatalar ?? {};
  const katUygulanir = turler.find((t) => t.code === tur)?.katUygulanir ?? true;

  return (
    // onSubmit + startTransition: React'in eylem sonrası formu sıfırlamasını önler — hata olursa girilen değerler kaybolmaz.
    <form
      className="space-y-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => eylem(fd));
      }}
    >
      {durum.mesaj && <Bildirim tur="hata">{durum.mesaj}</Bildirim>}

      <section className="kart space-y-4">
        <fieldset>
          <legend className="etiket">Ne yapmak istiyorsunuz?</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-marka-600 bg-marka-50 px-4 py-2 text-sm">
              <input type="radio" name="amac" value="sale" defaultChecked /> Satmak
            </label>
            <label className="flex cursor-not-allowed items-center gap-2 rounded-md border border-stone-200 px-4 py-2 text-sm text-stone-400"
              title="Kira fiyat önerisi yakında">
              <input type="radio" name="amac" value="rent" disabled /> Kiraya vermek
              <span className="rounded bg-stone-100 px-1.5 text-xs">yakında</span>
            </label>
          </div>
          {h.amac && <p className="hata">{h.amac}</p>}
        </fieldset>

        <Alan ad="title" etiket="Taşınmaza bir ad verin (isteğe bağlı)" hata={h.title}
          aciklama="Listede kolayca ayırt etmeniz için. Boş bırakırsanız mahalle ve türden otomatik bir ad oluşturulur.">
          <input id="title" name="title" maxLength={80} className="girdi" defaultValue={baslangic?.title ?? undefined} placeholder="ör. Bostanlı'daki daire, Annemin evi" />
        </Alan>

        <Alan ad="property_type_code" etiket="Taşınmaz türü" hata={h.property_type_code}>
          <select id="property_type_code" name="property_type_code" className="girdi" value={tur} onChange={(e) => setTur(e.target.value)}>
            {turler.map((t) => <option key={t.code} value={t.code}>{t.ad}</option>)}
          </select>
        </Alan>

        <KonumSecici hatalar={h} baslangic={baslangic?.konum ?? undefined} />
      </section>

      <section className="kart space-y-4">
        <div>
          <h2 className="font-semibold">Özellikler</h2>
          <p className="text-sm text-stone-500">
            Bilmediğiniz alanı boş bırakın; hesaplayıcı benzer evlere göre tahmin eder ve bunu açıkça belirtir.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Alan ad="gross_area_m2" etiket="Brüt alan (m²)" hata={h.gross_area_m2} aciklama="Tapudaki / ortak alanlar dahil alan.">
            <input id="gross_area_m2" name="gross_area_m2" defaultValue={d(baslangic?.gross_area_m2)} type="number" inputMode="decimal" min={1} step="0.01" className="girdi" />
          </Alan>
          <Alan ad="net_area_m2" etiket="Net alan (m²)" hata={h.net_area_m2} aciklama="Duvarlar içindeki kullanım alanı.">
            <input id="net_area_m2" name="net_area_m2" defaultValue={d(baslangic?.net_area_m2)} type="number" inputMode="decimal" min={1} step="0.01" className="girdi" />
          </Alan>
          <Alan ad="building_age" etiket="Bina yaşı" hata={h.building_age} aciklama="Yeni bina için 0.">
            <input id="building_age" name="building_age" defaultValue={d(baslangic?.building_age)} type="number" inputMode="numeric" min={0} max={250} className="girdi" />
          </Alan>
          <Alan ad="building_total_floors" etiket="Binanın kat sayısı" hata={h.building_total_floors}>
            <input id="building_total_floors" name="building_total_floors" defaultValue={d(baslangic?.building_total_floors)} type="number" inputMode="numeric" min={1} max={150} className="girdi" />
          </Alan>
          {katUygulanir && (
            <Alan ad="floor" etiket="Bulunduğu kat" hata={h.floor} aciklama="Zemin kat 0, bodrum için eksi (ör. −1).">
              <input id="floor" name="floor" defaultValue={d(baslangic?.floor)} type="number" inputMode="numeric" min={-10} max={150} className="girdi" />
            </Alan>
          )}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button className="dugme" disabled={bekliyor}>{bekliyor ? "Kaydediliyor…" : dugmeMetni}</button>
        <span className="text-xs text-stone-500">Bilgileriniz yalnızca sizin hesabınızda görünür.</span>
      </div>
    </form>
  );
}
