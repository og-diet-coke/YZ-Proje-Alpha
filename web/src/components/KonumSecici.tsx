"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Secenek = { id: number; name: string };

/** İl → ilçe → mahalle zinciri. Konum verisi veri tabanındaki sabit tablolardan (herkese açık, salt okunur) okunur.
 *  Sunucuya yalnızca mahalle kimliği yeterli; il/ilçe DB tetikleyicisiyle türetilir. */
export type KonumBaslangici = { il: number; ilce: number; mahalle: number };

export function KonumSecici({
  hatalar, baslangic,
}: { hatalar: Record<string, string | undefined>; baslangic?: KonumBaslangici }) {
  const [iller, setIller] = useState<Secenek[]>([]);
  const [ilceler, setIlceler] = useState<Secenek[]>([]);
  const [mahalleler, setMahalleler] = useState<Secenek[]>([]);
  const [il, setIl] = useState("");
  const [ilce, setIlce] = useState("");
  const [mahalle, setMahalle] = useState("");
  const [yukleniyor, setYukleniyor] = useState<"il" | "ilce" | "mahalle" | null>("il");
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    const db = createClient();
    // Düzenlemede üç liste birlikte yüklenir ve kayıtlı konum seçili gelir.
    Promise.all([
      db.from("provinces").select("id, name").order("plate_code"),
      baslangic ? db.from("districts").select("id, name").eq("province_id", baslangic.il).order("name") : null,
      baslangic ? db.from("neighborhoods").select("id, name").eq("district_id", baslangic.ilce).order("name") : null,
    ]).then(([p, d, n]) => {
      if (p.error || d?.error || n?.error) setHata("Konum listeleri yüklenemedi. Sayfayı yenileyin.");
      setIller((p.data as Secenek[]) ?? []);
      if (baslangic && d && n) {
        setIlceler(sirala((d.data as Secenek[]) ?? []));
        setMahalleler(sirala((n.data as Secenek[]) ?? []));
        setIl(String(baslangic.il));
        setIlce(String(baslangic.ilce));
        setMahalle(String(baslangic.mahalle));
      }
      setYukleniyor(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ilSec(v: string) {
    setIl(v); setIlce(""); setMahalle(""); setIlceler([]); setMahalleler([]);
    if (!v) return;
    setYukleniyor("ilce");
    const { data, error } = await createClient().from("districts").select("id, name").eq("province_id", Number(v)).order("name");
    if (error) setHata("İlçeler yüklenemedi.");
    setIlceler(sirala((data as Secenek[]) ?? []));
    setYukleniyor(null);
  }

  async function ilceSec(v: string) {
    setIlce(v); setMahalle(""); setMahalleler([]);
    if (!v) return;
    setYukleniyor("mahalle");
    // Bir ilçede en fazla birkaç yüz mahalle/köy var; PostgREST varsayılan sınırı (1000) yeterli.
    const { data, error } = await createClient().from("neighborhoods").select("id, name").eq("district_id", Number(v)).order("name");
    if (error) setHata("Mahalleler yüklenemedi.");
    setMahalleler(sirala((data as Secenek[]) ?? []));
    setYukleniyor(null);
  }

  return (
    <fieldset className="grid gap-4 sm:grid-cols-3">
      <legend className="etiket mb-2">Konum</legend>
      {hata && <p className="hata sm:col-span-3">{hata}</p>}
      <Secim ad="province_id" etiket="İl" deger={il} degisti={ilSec} secenekler={iller}
        bos={yukleniyor === "il" ? "Yükleniyor…" : "İl seçin"} hata={hatalar.province_id} />
      <Secim ad="district_id" etiket="İlçe" deger={ilce} degisti={ilceSec} secenekler={ilceler} kapali={!il}
        bos={yukleniyor === "ilce" ? "Yükleniyor…" : il ? "İlçe seçin" : "Önce il seçin"} hata={hatalar.district_id} />
      <Secim ad="neighborhood_id" etiket="Mahalle / köy" deger={mahalle} degisti={async (v) => setMahalle(v)} secenekler={mahalleler}
        kapali={!ilce} bos={yukleniyor === "mahalle" ? "Yükleniyor…" : ilce ? "Mahalle seçin" : "Önce ilçe seçin"}
        hata={hatalar.neighborhood_id} />
    </fieldset>
  );
}

/** Türkçe alfabetik sıra (DB "order by name" harmanlaması Türkçe olmayabilir). */
const harman = new Intl.Collator("tr");
const sirala = (l: Secenek[]) => [...l].sort((a, b) => harman.compare(a.name, b.name));

function Secim(p: {
  ad: string; etiket: string; deger: string; degisti: (v: string) => Promise<void> | void;
  secenekler: Secenek[]; bos: string; kapali?: boolean; hata?: string;
}) {
  return (
    <div>
      <label htmlFor={p.ad} className="mb-1 block text-xs text-stone-500">{p.etiket}</label>
      <select id={p.ad} name={p.ad} className="girdi" value={p.deger} disabled={p.kapali} required
        onChange={(e) => p.degisti(e.target.value)} aria-invalid={!!p.hata}>
        <option value="">{p.bos}</option>
        {p.secenekler.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      {p.hata && <p className="hata">{p.hata}</p>}
    </div>
  );
}
