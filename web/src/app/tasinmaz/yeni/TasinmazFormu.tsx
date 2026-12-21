"use client";

import { startTransition, useActionState, useState } from "react";
import type { TasinmazFormDurumu } from "./actions";
import { Alan, Bildirim } from "@/components/Alan";
import { EN_AZ_BRUT_M2, EN_AZ_NET_M2 } from "@/lib/tasinmaz-sema";
import { ARSA, IMAR_DURUMLARI, TAPU_TURLERI, type ArsaBilgisi } from "@/lib/arsa";
import { KonumSecici, type KonumBaslangici } from "@/components/KonumSecici";
import type { Amac } from "@/lib/kiralik";

export type TurSecenegi = { code: string; ad: string; katUygulanir: boolean };

/** Düzenlemede formun dolu gelmesi için kayıtlı değerler. */
export type TasinmazBaslangici = {
  title: string | null;
  property_type_code: string | null;
  konum: KonumBaslangici | null;
  /** Düzenlemede konum kilitli: yalnızca gösterilir (adres değişirse başka taşınmazdır). */
  konumMetni?: string | null;
  street_name: string | null;
  gross_area_m2: number | null;
  net_area_m2: number | null;
  building_age: number | null;
  floor: number | null;
  building_total_floors: number | null;
  arsa?: ArsaBilgisi;
  amac?: Amac;
};

const d = (v: number | null | undefined) => (v === null || v === undefined ? undefined : v);

/** Yeni taşınmaz ve düzenleme için ortak form. Eylem (oluştur / güncelle) dışarıdan verilir. */
export function TasinmazFormu({
  turler, kaydet, baslangic, dugmeMetni, kiraAcik = false,
}: {
  turler: TurSecenegi[];
  /** Yayında bir kira modeli var mı (yoksa "Kiraya vermek" "yakında" olarak kapalı; kayıtlı kiralık taşınmazda açık) */
  kiraAcik?: boolean;
  kaydet: (d: TasinmazFormDurumu, fd: FormData) => Promise<TasinmazFormDurumu>;
  baslangic?: TasinmazBaslangici;
  dugmeMetni?: string;
}) {
  const [durum, eylem, bekliyor] = useActionState<TasinmazFormDurumu, FormData>(kaydet, {});
  const [tur, setTur] = useState(baslangic?.property_type_code ?? turler[0]?.code ?? "apartment");
  const h = durum.hatalar ?? {};
  const katUygulanir = turler.find((t) => t.code === tur)?.katUygulanir ?? true;
  const arsa = tur === ARSA;
  const a = baslangic?.arsa ?? {};
  const [amac, setAmac] = useState<Amac>(baslangic?.amac ?? "sale");
  const kiraSecilebilir = kiraAcik || baslangic?.amac === "rent";
  const secenek = (secili: boolean, kapali = false) =>
    `flex items-center gap-2 rounded-md border px-4 py-2 text-sm ${kapali ? "cursor-not-allowed border-stone-200 text-stone-400"
      : secili ? "cursor-pointer border-marka-600 bg-marka-50" : "cursor-pointer border-stone-200 hover:border-stone-400"}`;
  const dugme = dugmeMetni ?? (arsa ? "Kaydet" : amac === "rent" ? "Kaydet ve kira önerisi al" : "Kaydet ve fiyat önerisi al");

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
            <label className={secenek(amac === "sale")}>
              <input type="radio" name="amac" value="sale" checked={amac === "sale"} onChange={() => setAmac("sale")} /> Satmak
            </label>
            <label className={secenek(amac === "rent", !kiraSecilebilir)} title={kiraSecilebilir ? undefined : "Kira önerisi yakında"}>
              <input type="radio" name="amac" value="rent" checked={amac === "rent"} disabled={!kiraSecilebilir}
                onChange={() => setAmac("rent")} /> Kiraya vermek
              {!kiraSecilebilir && <span className="rounded bg-stone-100 px-1.5 text-xs">yakında</span>}
            </label>
          </div>
          {amac === "rent" && !arsa && (
            <p className="mt-1 text-xs text-stone-500">
              Aylık kira aralığı önerilir. Kiralık ilan verimiz henüz olmadığı için öneri, evin tahmini satış değeri ve TCMB&apos;nin
              il için yayımladığı kira/fiyat oranıyla hesaplanır.
            </p>
          )}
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

        {baslangic?.konum ? (
          <div>
            <p className="etiket">Konum</p>
            <p className="mt-1 rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-sm">
              {baslangic.konumMetni ?? "Kayıtlı konum"}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Konum kayıttan sonra değiştirilemez. Farklı bir adres için yeni taşınmaz ekleyin.
            </p>
            <input type="hidden" name="province_id" value={baslangic.konum.il} />
            <input type="hidden" name="district_id" value={baslangic.konum.ilce} />
            <input type="hidden" name="neighborhood_id" value={baslangic.konum.mahalle} />
          </div>
        ) : (
          <KonumSecici hatalar={h} />
        )}

        <Alan ad="street_name" etiket="Sokak / cadde (isteğe bağlı)" hata={h.street_name}
          aciklama="Kapı ve daire numarası yazmayın. Şimdilik fiyatı etkilemez; yalnızca sizin hesabınızda görünür.">
          <input id="street_name" name="street_name" maxLength={100} className="girdi" autoComplete="off"
            defaultValue={baslangic?.street_name ?? undefined} placeholder="ör. Kıbrıs Şehitleri Caddesi" />
        </Alan>
      </section>

      {arsa ? (
        <section className="kart space-y-4">
          <div>
            <h2 className="font-semibold">Arsa bilgileri</h2>
            <p className="text-sm text-stone-500">
              Arsa için şimdilik fiyat önerisi verilemiyor (arsa satış verisi henüz yok). Bilgilerinizi kaydedebilirsiniz;
              arsa modeli hazır olunca bu bilgilerle öneri alırsınız.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Alan ad="gross_area_m2" etiket="Arsa alanı (m²)" hata={h.gross_area_m2} aciklama="Tapudaki yüzölçümü. 1 dönüm = 1.000 m².">
              <input id="gross_area_m2" name="gross_area_m2" defaultValue={d(baslangic?.gross_area_m2)} type="number" inputMode="decimal" min={EN_AZ_BRUT_M2} step="0.01" className="girdi" />
            </Alan>
            <Alan ad="arsa_imar" etiket="İmar durumu" hata={h.arsa_imar} aciklama="Tarla, bağ-bahçe ve zeytinlik de burada seçilir.">
              <select id="arsa_imar" name="arsa_imar" className="girdi" defaultValue={a.arsa_imar ?? ""}>
                <option value="" disabled>Seçin</option>
                {IMAR_DURUMLARI.map((i) => <option key={i.deger} value={i.deger}>{i.ad}</option>)}
              </select>
            </Alan>
            <Alan ad="arsa_emsal" etiket="Emsal / KAKS (isteğe bağlı)" hata={h.arsa_emsal} aciklama="İmar durum belgesinde yazar; ör. 0,30 ya da 1,50.">
              <input id="arsa_emsal" name="arsa_emsal" defaultValue={a.arsa_emsal} type="number" inputMode="decimal" min={0.05} max={20} step="0.01" className="girdi" />
            </Alan>
            <Alan ad="arsa_yola_cephe" etiket="Yola cephesi var mı? (isteğe bağlı)" hata={h.arsa_yola_cephe}>
              <select id="arsa_yola_cephe" name="arsa_yola_cephe" className="girdi"
                defaultValue={a.arsa_yola_cephe === undefined ? "" : a.arsa_yola_cephe ? "evet" : "hayir"}>
                <option value="">Bilmiyorum</option>
                <option value="evet">Evet</option>
                <option value="hayir">Hayır</option>
              </select>
            </Alan>
            <Alan ad="arsa_tapu" etiket="Tapu türü (isteğe bağlı)" hata={h.arsa_tapu}>
              <select id="arsa_tapu" name="arsa_tapu" className="girdi" defaultValue={a.arsa_tapu ?? ""}>
                <option value="">Bilmiyorum</option>
                {TAPU_TURLERI.map((i) => <option key={i.deger} value={i.deger}>{i.ad}</option>)}
              </select>
            </Alan>
          </div>
        </section>
      ) : (
      <section className="kart space-y-4">
        <div>
          <h2 className="font-semibold">Özellikler</h2>
          <p className="text-sm text-stone-500">
            Bilmediğiniz alanı boş bırakın; hesaplayıcı benzer evlere göre tahmin eder ve bunu açıkça belirtir.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Alan ad="gross_area_m2" etiket="Brüt alan (m²)" hata={h.gross_area_m2} aciklama={`Tapudaki / ortak alanlar dahil alan. En az ${EN_AZ_BRUT_M2} m².`}>
            <input id="gross_area_m2" name="gross_area_m2" defaultValue={d(baslangic?.gross_area_m2)} type="number" inputMode="decimal" min={EN_AZ_BRUT_M2} step="0.01" className="girdi" />
          </Alan>
          <Alan ad="net_area_m2" etiket="Net alan (m²)" hata={h.net_area_m2} aciklama={`Duvarlar içindeki kullanım alanı. En az ${EN_AZ_NET_M2} m².`}>
            <input id="net_area_m2" name="net_area_m2" defaultValue={d(baslangic?.net_area_m2)} type="number" inputMode="decimal" min={EN_AZ_NET_M2} step="0.01" className="girdi" />
          </Alan>
          <Alan ad="building_age" etiket="Bina yaşı" hata={h.building_age} aciklama="Yeni bina için 0. En fazla 100; tarihi yapı stoku olan bazı illerde (ör. İstanbul, İzmir) 150.">
            <input id="building_age" name="building_age" defaultValue={d(baslangic?.building_age)} type="number" inputMode="numeric" min={0} max={150} className="girdi" />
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
      )}

      <div className="flex items-center gap-3">
        <button className="dugme" disabled={bekliyor}>{bekliyor ? "Kaydediliyor…" : arsa ? "Kaydet" : dugme}</button>
        <span className="text-xs text-stone-500">Bilgileriniz yalnızca sizin hesabınızda görünür.</span>
      </div>
    </form>
  );
}
