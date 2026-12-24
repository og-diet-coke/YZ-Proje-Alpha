"use client";

import Link from "next/link";
import { useActionState } from "react";
import { sifreSifirlamaIste, type FormDurumu } from "../auth-actions";
import { Alan, Bildirim } from "@/components/Alan";
import { Captcha } from "@/components/Captcha";

export default function SifremiUnuttum() {
  const [durum, eylem, bekliyor] = useActionState<FormDurumu, FormData>(sifreSifirlamaIste, {});
  const h = durum.hatalar ?? {};
  return (
    <div className="mx-auto max-w-md space-y-4">
      <title>Şifremi unuttum · Alpha Emlak</title>
      <h1 className="text-2xl font-bold">Şifremi unuttum</h1>
      {durum.tamam ? (
        <div className="kart space-y-3">
          <Bildirim tur="basari">{durum.mesaj}</Bildirim>
          <p className="text-sm text-stone-600">Bağlantıyı, bu isteği yaptığınız tarayıcıda açın.</p>
          <Link href="/giris" className="dugme-ikincil">Giriş sayfasına dön</Link>
        </div>
      ) : (
        <form action={eylem} className="kart space-y-4" noValidate>
          <p className="text-sm text-stone-600">Kayıtlı e-posta adresinizi girin; şifrenizi yenilemeniz için bir bağlantı gönderelim.</p>
          {durum.mesaj && <Bildirim tur="hata">{durum.mesaj}</Bildirim>}
          <Alan ad="email" etiket="E-posta" hata={h.email}>
            <input id="email" name="email" type="email" autoComplete="email" required className="girdi" defaultValue={durum.degerler?.email} />
          </Alan>
          <Captcha sifirla={durum} />
          <button className="dugme w-full" disabled={bekliyor}>{bekliyor ? "Gönderiliyor…" : "Bağlantı gönder"}</button>
          <p className="text-center text-sm"><Link href="/giris" className="text-marka-700 hover:underline">Girişe dön</Link></p>
        </form>
      )}
    </div>
  );
}
