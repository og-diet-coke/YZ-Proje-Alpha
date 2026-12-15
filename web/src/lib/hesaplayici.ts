import "server-only";
import type { TahminSonucu } from "./hesaplayici-types";
import { yanitiCoz } from "./hesaplayici-yanit";

/** Hesaplayıcı adresi yalnızca sunucuda — tarayıcı servisi doğrudan çağırmaz (CORS ve anahtar gerekmez). */
function tabanUrl(): string | null {
  const u = process.env.HESAPLAYICI_URL;
  return u ? u.replace(/\/+$/, "") : null;
}

/** Render ücretsiz katman uykudan ~30–60 sn'de uyanır; bekleme süresi buna göre. */
const ZAMAN_ASIMI_MS = 75_000;

/** Kayıtlı taşınmaz için tahmin al (sonuç Hesaplayıcı tarafından DB'ye kaydedilir). */
export async function tahminAl(propertyId: string, accessToken: string): Promise<TahminSonucu> {
  const taban = tabanUrl();
  if (!taban) return { durum: "hizmet_yok", kod: "hesaplayici_url_yok" };
  let res: Response;
  try {
    res = await fetch(`${taban}/v1/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ property_id: propertyId }),
      cache: "no-store",
      signal: AbortSignal.timeout(ZAMAN_ASIMI_MS),
    });
  } catch {
    return { durum: "uyaniyor" };
  }
  const sonuc = await yanitiCoz(res);
  if (sonuc.durum !== "tamam") {
    // Barındırma günlüğünde (Vercel → Logs) teşhis için; belirteç ve kişisel veri yazılmaz.
    console.error(`[hesaplayici] ${res.status} ${new URL(taban).host} → ${sonuc.durum}${"kod" in sonuc && sonuc.kod ? ` (${sonuc.kod})` : ""}`);
  }
  return sonuc;
}

/** Sayfa açılınca servisi uyandırmak için (sonucu önemsiz). */
export async function isit(): Promise<boolean> {
  const taban = tabanUrl();
  if (!taban) return false;
  try {
    const r = await fetch(`${taban}/health`, { cache: "no-store", signal: AbortSignal.timeout(ZAMAN_ASIMI_MS) });
    return r.ok;
  } catch {
    return false;
  }
}
