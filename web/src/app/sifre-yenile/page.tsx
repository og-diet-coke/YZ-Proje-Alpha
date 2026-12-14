import type { Metadata } from "next";
import Link from "next/link";
import { SifreYenileFormu } from "./SifreYenileFormu";
import { sifreYenilemedenVazgec } from "../auth-actions";
import { Bildirim } from "@/components/Alan";
import { oturumKullanicisi } from "@/lib/oturum";

export const metadata: Metadata = { title: "Yeni şifre" };

/** E-postadaki sıfırlama bağlantısı /auth/confirm üzerinden oturum açıp buraya getirir.
 *  Giriş yapmış kullanıcı da buradan şifresini değiştirebilir. */
export default async function SifreYenileSayfasi() {
  const kullanici = await oturumKullanicisi();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Yeni şifre belirleyin</h1>
      {kullanici ? (
        <>
          <p className="text-sm text-stone-600">
            Yeni şifrenizi kaydettikten sonra güvenliğiniz için tüm oturumlarınız kapatılır ve yeni şifrenizle yeniden giriş yaparsınız.
          </p>
          <SifreYenileFormu />
          <form action={sifreYenilemedenVazgec} className="text-center">
            <button className="text-sm text-stone-500 hover:text-stone-800 hover:underline">Vazgeç</button>
          </form>
        </>
      ) : (
        <div className="kart space-y-3">
          <Bildirim tur="hata">Şifre yenileme bağlantısının süresi dolmuş ya da geçersiz.</Bildirim>
          <Link href="/sifremi-unuttum" className="dugme-ikincil">Yeni bağlantı iste</Link>
        </div>
      )}
    </div>
  );
}
