import type { Metadata } from "next";
import Link from "next/link";
import { cikisYap } from "./auth-actions";
import { oturumKullanicisi } from "@/lib/oturum";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Alpha Emlak — Fiyat önerisi", template: "%s · Alpha Emlak" },
  description: "Evinizin bilgilerini girin, veriye dayalı bir satış fiyat aralığı alın.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const kullanici = await oturumKullanicisi();
  return (
    <html lang="tr">
      {/* suppressHydrationWarning: bazı tarayıcı eklentileri <body>'ye sınıf ekliyor (ör. "vc-init"); yalnızca bu etiketi etkiler */}
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <header className="border-b border-stone-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-marka-700">Alpha Emlak</Link>
            <div className="flex items-center gap-3 text-sm">
              {kullanici ? (
                <>
                  <Link href="/panel" className="hover:text-marka-700">Taşınmazlarım</Link>
                  <Link href="/tasinmaz/yeni" className="hover:text-marka-700">Yeni taşınmaz</Link>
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
        <footer className="mx-auto max-w-5xl px-4 pb-8 text-xs text-stone-500">
          Alpha sürüm — ders projesi. Gösterilen fiyatlar tahmindir; ekspertiz raporu yerine geçmez. ·{" "}
          <Link href="/kvkk" className="underline hover:text-stone-700">Kişisel verilerin korunması</Link>
        </footer>
      </body>
    </html>
  );
}
