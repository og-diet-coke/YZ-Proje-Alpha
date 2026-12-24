import type { Metadata } from "next";
import Link from "next/link";
import { cikisYap } from "./auth-actions";
import { cookies } from "next/headers";
import { oturumKullanicisi } from "@/lib/oturum";
import { TEMA_CEREZI, YAZI_CEREZI, temaCoz, yaziCoz } from "@/lib/gorunum";
import { Audiowide, Barlow, Exo_2, Fraunces, Manrope, Michroma, Tiny5 } from "next/font/google";
import "./globals.css";

// Tema yazı tipleri: preload kapalı → yalnızca o temayı seçen tarayıcı indirir (CSS'te kullanılınca).
const michroma = Michroma({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--yt-michroma", preload: false, display: "swap" });
const manrope = Manrope({ subsets: ["latin", "latin-ext"], variable: "--yt-manrope", preload: false, display: "swap" });
const audiowide = Audiowide({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--yt-audiowide", preload: false, display: "swap" });
const exo2 = Exo_2({ subsets: ["latin", "latin-ext"], variable: "--yt-exo2", preload: false, display: "swap" });
const barlow = Barlow({ weight: ["400", "500", "600"], subsets: ["latin", "latin-ext"], variable: "--yt-barlow", preload: false, display: "swap" });
// Piksel yazı tipi: Silkscreen'de İ Ğ Ş ı ğ ş yok ("latin-ext" alt kümesi Türkçe'yi garanti etmiyor) → Tiny5.
const tiny5 = Tiny5({ subsets: ["latin", "latin-ext"], variable: "--yt-piksel", preload: false, display: "swap" });
const fraunces = Fraunces({ subsets: ["latin", "latin-ext"], axes: ["SOFT", "WONK"], variable: "--yt-fraunces", preload: false, display: "swap" });
const temaYazilari = [michroma, manrope, audiowide, exo2, barlow, tiny5, fraunces].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  title: { default: "Alpha Emlak — Fiyat önerisi", template: "%s · Alpha Emlak" },
  description: "Evinizin bilgilerini girin, veriye dayalı bir satış fiyat aralığı alın.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [kullanici, c] = await Promise.all([oturumKullanicisi(), cookies()]);
  return (
    <html lang="tr" className={temaYazilari} data-tema={temaCoz(c.get(TEMA_CEREZI)?.value)} data-yazi={yaziCoz(c.get(YAZI_CEREZI)?.value)}>
      {/* suppressHydrationWarning: bazı tarayıcı eklentileri <body>'ye sınıf ekliyor (ör. "vc-init"); yalnızca bu etiketi etkiler */}
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <header className="ust-bant border-b border-stone-200 bg-yuzey">
          <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <Link href="/" className="logo text-lg font-bold text-marka-700">Alpha Emlak</Link>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {kullanici ? (
                <>
                  <Link href="/panel" className="hover:text-marka-700">Taşınmazlarım</Link>
                  <Link href="/tasinmaz/yeni" className="hover:text-marka-700">Yeni taşınmaz</Link>
                  <Link href="/hesap" className="hover:text-marka-700">Hesabım</Link>
                  <form action={cikisYap}>
                    <button className="text-stone-500 hover:text-stone-800">Çıkış</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/giris" className="hover:text-marka-700">Giriş yap</Link>
                  <Link href="/kayit" className="dugme">Kayıt ol</Link>
                </>
              )}
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
        <footer className="alt-bant mx-auto max-w-5xl px-4 pb-8 text-xs text-stone-500">
          Gösterilen fiyatlar tahmindir; ekspertiz raporu yerine geçmez. ·{" "}
          <Link href="/kvkk" className="underline hover:text-stone-700">Kişisel verilerin korunması</Link>
          {" · "}
          <Link href="/gorunum" className="underline hover:text-stone-700">Görünüm</Link>
          {" · "}
          <Link href="/doviz" className="underline hover:text-stone-700">Döviz karşılığı</Link>
          {kullanici && (
            <>
              {" · "}
              <Link href="/geri-bildirim" className="underline hover:text-stone-700">Geri bildirim</Link>
            </>
          )}
        </footer>
      </body>
    </html>
  );
}
