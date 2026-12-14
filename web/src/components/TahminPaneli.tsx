"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tahminIste } from "@/app/tasinmaz/[id]/actions";
import type { TahminSonucu } from "@/lib/hesaplayici-types";
import { TahminGorunumu, type GorunenAdlar } from "./TahminGorunumu";
import { Bildirim } from "./Alan";

/** Tahmin iste → sonucu göster. Render ücretsiz katmanda servis uyuyorsa ilk istek ~1 dk sürebilir; kullanıcıya söylenir. */
export function TahminPaneli({
  propertyId, otomatik, adlar,
}: { propertyId: string; otomatik: boolean; adlar: GorunenAdlar }) {
  const [sonuc, setSonuc] = useState<TahminSonucu | null>(null);
  const [bekliyor, baslat] = useTransition();
  const [uzun, setUzun] = useState(false);
  const router = useRouter();
  const otomatikDenendi = useRef(false);
  const uyanmaDenemesi = useRef(0);

  function iste() {
    setUzun(false);
    const zamanlayici = setTimeout(() => setUzun(true), 6000);
    baslat(async () => {
      const r = await tahminIste(propertyId);
      clearTimeout(zamanlayici);
      // Servis uyanıyorsa bir kez kendiliğinden tekrar dene.
      if (r.durum === "uyaniyor" && uyanmaDenemesi.current < 1) {
        uyanmaDenemesi.current += 1;
        setUzun(true);
        const r2 = await tahminIste(propertyId);
        setSonuc(r2);
      } else {
        setSonuc(r);
      }
      // Geçmiş listesini güncelle; "?yeni=1" adresten kalkar → sayfa yenilenince tahmin tekrar istenmez,
      // "hesaplanıyor" bildirimi de kaybolur.
      router.replace(`/tasinmaz/${propertyId}`, { scroll: false });
    });
  }

  useEffect(() => {
    fetch("/api/isit").catch(() => {}); // servisi önceden uyandır
    if (otomatik && !otomatikDenendi.current) {
      otomatikDenendi.current = true;
      iste();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="kart space-y-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Fiyat önerisi</h2>
        <button className="dugme" onClick={iste} disabled={bekliyor}>
          {bekliyor ? "Hesaplanıyor…" : sonuc?.durum === "tamam" ? "Yeniden hesapla" : "Fiyat önerisi al"}
        </button>
      </div>

      {bekliyor && (
        <div className="space-y-2">
          <div className="h-2 overflow-hidden rounded bg-stone-100">
            <div className="h-full w-1/3 animate-pulse rounded bg-marka-600" />
          </div>
          {uzun && (
            <p className="text-sm text-stone-600">
              Hesaplayıcı hazırlanıyor… Ücretsiz sunucu bir süre kullanılmayınca uykuya geçiyor; ilk hesaplama bir dakikaya kadar sürebilir.
            </p>
          )}
        </div>
      )}

      {!bekliyor && sonuc && <SonucDurumu sonuc={sonuc} adlar={adlar} />}
      {!bekliyor && !sonuc && (
        <p className="text-sm text-stone-600">Girdiğiniz bilgilere göre bir satış fiyat aralığı hesaplamak için düğmeye basın.</p>
      )}
    </section>
  );
}

function SonucDurumu({ sonuc, adlar }: { sonuc: TahminSonucu; adlar: GorunenAdlar }) {
  switch (sonuc.durum) {
    case "tamam":
      return <TahminGorunumu t={sonuc.tahmin} adlar={adlar} />;
    case "veri_toplaniyor":
      return <Bildirim tur="bilgi">Hesaplayıcı için henüz yayımlanmış bir model yok; veriler toplanıyor. Lütfen daha sonra tekrar deneyin.</Bildirim>;
    case "uyaniyor":
      return <Bildirim tur="uyari">Hesaplayıcı şu an uyanıyor. Birkaç saniye sonra “Fiyat önerisi al” düğmesine tekrar basın.</Bildirim>;
    case "oturum":
      return (
        <Bildirim tur="hata">
          Oturumunuzun süresi dolmuş. <Link href="/giris" className="underline">Tekrar giriş yapın</Link>.
        </Bildirim>
      );
    case "bulunamadi":
      return <Bildirim tur="hata">Bu taşınmaz bulunamadı ya da size ait değil.</Bildirim>;
    case "gecersiz":
      return (
        <Bildirim tur="hata">
          Taşınmaz bilgileri hesaplama için uygun değil{sonuc.hatalar.length ? `: ${sonuc.hatalar.join("; ")}` : "."}
        </Bildirim>
      );
    case "hizmet_yok":
      if (sonuc.kod === "model_output_invalid")
        return (
          <Bildirim tur="hata">
            Bu taşınmaz için şu an geçerli bir fiyat hesaplanamadı. Girdiğiniz değerleri kontrol edin; sorun sürerse bize bildirin.
          </Bildirim>
        );
      if (sonuc.kod === "db_rejected")
        return <Bildirim tur="hata">Fiyat hesaplandı ama kaydedilemedi. Lütfen biraz sonra tekrar deneyin.</Bildirim>;
      return (
        <Bildirim tur="hata">
          Hesaplayıcıya şu an ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.
          {sonuc.kod && <span className="ml-1 text-xs opacity-70">(kod: {sonuc.kod})</span>}
        </Bildirim>
      );
  }
}
