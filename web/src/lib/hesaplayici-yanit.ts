import type { Tahmin, TahminSonucu } from "./hesaplayici-types.ts";

/** HTTP yanıtı → ekran durumu. Sunucuya bağımlı değil (test edilebilir). */
export async function yanitiCoz(res: Response): Promise<TahminSonucu> {
  let govde: unknown = null;
  try {
    govde = await res.json();
  } catch {
    /* gövde JSON değil */
  }
  const detay = (govde as { detail?: { code?: string; errors?: string[] } } | null)?.detail;
  if (res.ok) return { durum: "tamam", tahmin: govde as Tahmin };
  switch (res.status) {
    case 401:
      return { durum: "oturum" };
    case 404:
      // Yalnızca Hesaplayıcı'nın kendi "taşınmaz yok" yanıtı. Kodsuz 404 = yanlış adres
      // (ör. HESAPLAYICI_URL'de yanlış Render adı ya da fazladan yol) → kullanıcıya "taşınmaz yok" denmez.
      return detay?.code === "property_not_found"
        ? { durum: "bulunamadi" }
        : { durum: "hizmet_yok", kod: "hesaplayici_adresi" };
    case 422:
      return { durum: "gecersiz", hatalar: detay?.errors ?? [] };
    case 502:
    case 504:
      return { durum: "uyaniyor" }; // barındırma vekil sunucusu, servis uyanırken
    case 503:
      return detay?.code === "no_model" ? { durum: "veri_toplaniyor" } : { durum: "hizmet_yok", kod: detay?.code };
    default:
      return { durum: "hizmet_yok", kod: detay?.code ?? String(res.status) };
  }
}
