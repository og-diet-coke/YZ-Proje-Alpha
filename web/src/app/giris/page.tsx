import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GirisFormu } from "./GirisFormu";
import { Bildirim } from "@/components/Alan";
import { guvenliYol } from "@/lib/guvenli-yonlendirme";
import { oturumKullanicisi } from "@/lib/oturum";

export const metadata: Metadata = { title: "Giriş yap" };

export default async function GirisSayfasi({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const sonra = guvenliYol(q.sonra);
  if (await oturumKullanicisi()) redirect(sonra);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Giriş yap</h1>
      {q.sifre === "yenilendi" && (
        <Bildirim tur="basari">Şifreniz güncellendi ve tüm oturumlarınız kapatıldı. Yeni şifrenizle giriş yapın.</Bildirim>
      )}
      {q.dogrulama === "hata" && (
        <Bildirim tur="hata">Bağlantı geçersiz ya da süresi dolmuş. Bağlantıyı, isteği yaptığınız tarayıcıda açtığınızdan emin olun;
          gerekirse giriş yapmayı deneyin ya da yeni bir şifre yenileme bağlantısı isteyin.</Bildirim>
      )}
      <GirisFormu sonra={sonra} />
    </div>
  );
}
