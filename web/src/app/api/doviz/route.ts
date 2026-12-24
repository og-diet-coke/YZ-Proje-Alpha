import { NextResponse } from "next/server";
import { DOVIZ_KAYNAK_URL, kaynakYanitiniCoz } from "@/lib/doviz";

/** TL → USD/EUR/GBP kurları. Tarayıcı doğrudan dış API'ye gitmez: yanıt burada doğrulanır ve
 *  1 saat önbelleklenir → dış servise en fazla saatte bir istek gider (herkese açık uç kötüye kullanılamaz). */
export const dynamic = "force-dynamic"; // yanıt fetch önbelleğinden gelir; derleme anında üretilip hata önbelleğe alınmasın

export async function GET() {
  try {
    const r = await fetch(DOVIZ_KAYNAK_URL, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (!r.ok) return hata(`Kur servisi ${r.status} yanıtı verdi.`);
    const veri = kaynakYanitiniCoz(await r.json());
    if (!veri) return hata("Kur servisinin yanıtı beklenen biçimde değil.");
    return NextResponse.json(veri, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch (e) {
    const zamanAsimi = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return hata(zamanAsimi ? "Kur servisi zamanında yanıt vermedi." : "Kur servisine ulaşılamadı.");
  }
}

function hata(mesaj: string) {
  return NextResponse.json({ hata: mesaj }, { status: 502, headers: { "Cache-Control": "no-store" } });
}
