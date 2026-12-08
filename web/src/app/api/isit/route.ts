import { NextResponse } from "next/server";
import { isit } from "@/lib/hesaplayici";
import { oturumKullanicisi } from "@/lib/oturum";

/** Taşınmaz sayfası açılınca çağrılır: Render ücretsiz katmanda uyuyan Hesaplayıcı'yı önceden uyandırır. */
export const dynamic = "force-dynamic";

export async function GET() {
  // Yalnızca giriş yapmış kullanıcılar: herkese açık olsaydı servisi sürekli uyanık tutmak için kötüye kullanılabilirdi.
  if (!(await oturumKullanicisi())) return NextResponse.json({ hazir: false }, { status: 401 });
  return NextResponse.json({ hazir: await isit() });
}
