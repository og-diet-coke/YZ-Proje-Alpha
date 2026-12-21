"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tahminIste } from "@/app/tasinmaz/[id]/actions";
import type { Tahmin, TahminSonucu } from "@/lib/hesaplayici-types";
import { TahminGorunumu, type GorunenAdlar } from "./TahminGorunumu";
import { Bildirim } from "./Alan";

/** Fiyat önerisi paneli.
 *  - Sayfa açılınca seçili (varsayılan: en son) kayıtlı öneri ayrıntılarıyla gösterilir (sunucudan gelir).
 *  - "Yeniden öner": Hesaplayıcı'ya sorulur; sonuç kaydedilince adres ?tahmin=<kimlik> olur ve sunucu onu gösterir.
 *    Bilgiler ve model değişmediyse Hesaplayıcı yeni kayıt açmaz (reused) → "değişiklik yok" notu.
 *  - Render ücretsiz katmanda servis uyuyorsa ilk istek ~1 dk sürebilir; kullanıcıya söylenir. */
export function TahminPaneli(p: {
  propertyId: string;
  /** Taşınmazın amacı kiraya vermek mi (başlık, düğme ve boş durum metinleri) */
  kira?: boolean;
  otomatik: boolean;
  adlar: GorunenAdlar;
  kayitli: Tahmin | null;
  kayitliTarih: string | null; // sunucuda biçimlenmiş (saat dilimi/ICU farkı olmasın)
  sonOneriMi: boolean;
  ayni: boolean;
}) {
  const [hata, setHata] = useState<TahminSonucu | null>(null);
  const [kaydedilmemis, setKaydedilmemis] = useState<Tahmin | null>(null);
  const [bekliyor, baslat] = useTransition();
  const [uzun, setUzun] = useState(false);
  const router = useRouter();
  const otomatikDenendi = useRef(false);

  function iste() {
    setUzun(false);
    setHata(null);
    const zamanlayici = setTimeout(() => setUzun(true), 6000);
    baslat(async () => {
      let r = await tahminIste(p.propertyId);
      if (r.durum === "uyaniyor") {
        setUzun(true);
        r = await tahminIste(p.propertyId); // servis uyanıyorsa bir kez kendiliğinden yeniden dene
      }
      clearTimeout(zamanlayici);
      if (r.durum === "tamam" && r.tahmin.prediction_id) {
        setKaydedilmemis(null);
        // Sunucu kayıtlı öneriyi gösterir; "?yeni=1" de adresten kalkar (yenileyince tekrar istenmez).
        const q = new URLSearchParams({ tahmin: r.tahmin.prediction_id });
        q.set(r.tahmin.reused ? "ayni" : "kaydedildi", "1");
        router.replace(`/tasinmaz/${p.propertyId}?${q}`, { scroll: false });
      } else if (r.durum === "tamam") {
        setKaydedilmemis(r.tahmin); // kaydedilmeden döndüyse (beklenmez) yine de göster
      } else {
        setHata(r);
        if (p.otomatik) router.replace(`/tasinmaz/${p.propertyId}`, { scroll: false }); // ?yeni=1 kalksın
      }
    });
  }

  useEffect(() => {
    fetch("/api/isit").catch(() => {}); // servisi önceden uyandır
    if (p.otomatik && !otomatikDenendi.current) {
      otomatikDenendi.current = true;
      iste();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gosterilen = kaydedilmemis ?? p.kayitli;

  return (
    <section className="kart space-y-4" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{p.kira ? "Kira önerisi" : "Fiyat önerisi"}</h2>
          {p.kayitliTarih && !kaydedilmemis && (
            <p className="text-xs text-stone-500">{p.kayitliTarih} tarihli öneri</p>
          )}
        </div>
        <button
          className={p.kayitli ? "dugme-ikincil" : "dugme"}
          onClick={iste}
          disabled={bekliyor}
          title={p.kayitli ? "Girdiğiniz bilgilerle güncel model üzerinden yeniden hesaplar" : undefined}
        >
          {bekliyor ? "Hesaplanıyor…" : p.kayitli ? "Aynı bilgilerle yeniden öner" : p.kira ? "Kira önerisi al" : "Fiyat önerisi al"}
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

      {!bekliyor && hata && <SonucDurumu sonuc={hata} adlar={p.adlar} propertyId={p.propertyId} kira={p.kira} />}

      {!bekliyor && p.ayni && !hata && (
        <Bildirim tur="bilgi">
          Bilgileriniz ve fiyat modeli son öneriden bu yana değişmedi; öneri aynı kaldı. Yeni bir kayıt oluşturulmadı.
          Model güncellendiğinde yeniden öneri alabilirsiniz.
        </Bildirim>
      )}

      {!p.sonOneriMi && p.kayitliTarih && !kaydedilmemis && (
        <Bildirim tur="uyari">
          Önceki bir öneriyi görüntülüyorsunuz.{" "}
          <Link href={`/tasinmaz/${p.propertyId}`} className="font-medium underline">Son öneriye dön</Link>
        </Bildirim>
      )}

      {gosterilen ? (
        <div className={bekliyor ? "opacity-50" : undefined}>
          <TahminGorunumu t={gosterilen} adlar={p.adlar} />
        </div>
      ) : (
        !bekliyor && !hata && (
          <p className="text-sm text-stone-600">
            Girdiğiniz bilgilere göre {p.kira ? "bir aylık kira aralığı" : "bir satış fiyat aralığı"} hesaplamak için düğmeye basın.
          </p>
        )
      )}
    </section>
  );
}

function SonucDurumu({ sonuc, adlar, propertyId, kira }: { sonuc: TahminSonucu; adlar: GorunenAdlar; propertyId: string; kira?: boolean }) {
  switch (sonuc.durum) {
    case "tamam":
      return <TahminGorunumu t={sonuc.tahmin} adlar={adlar} />;
    case "veri_toplaniyor":
      if (kira)
        return (
          <Bildirim tur="bilgi">
            Kira önerisi modeli henüz yayımlanmadı. Yayımlandığında bu sayfadan kira önerisi alabilirsiniz; satış fiyatı önerisi
            için <Link href={`/tasinmaz/${propertyId}/duzenle`} className="underline">amacı &quot;Satmak&quot; olarak değiştirebilirsiniz</Link>.
          </Bildirim>
        );
      return <Bildirim tur="bilgi">Hesaplayıcı için henüz yayımlanmış bir model yok; veriler toplanıyor. Lütfen daha sonra tekrar deneyin.</Bildirim>;
    case "uyaniyor":
      return <Bildirim tur="uyari">Hesaplayıcı şu an uyanıyor. Birkaç saniye sonra düğmeye tekrar basın.</Bildirim>;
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
          Taşınmaz bilgileri hesaplama için uygun değil{sonuc.hatalar.length ? `: ${sonuc.hatalar.join("; ")}` : "."}{" "}
          <Link href={`/tasinmaz/${propertyId}/duzenle`} className="underline">Bilgileri düzenleyin</Link>.
        </Bildirim>
      );
    case "hizmet_yok":
      if (sonuc.kod === "model_output_invalid")
        return (
          <Bildirim tur="hata">
            Bu taşınmaz için şu an geçerli bir fiyat hesaplanamadı. Girdiğiniz değerleri kontrol edin; sorun sürerse bize bildirin.
          </Bildirim>
        );
      if (sonuc.kod === "hesaplayici_adresi")
        return (
          <Bildirim tur="hata">
            Hesaplayıcıya ulaşılamıyor: sunucudaki servis adresi hatalı görünüyor. Lütfen site yöneticisine bildirin.
            <span className="ml-1 text-xs opacity-70">(kod: hesaplayici_adresi)</span>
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
