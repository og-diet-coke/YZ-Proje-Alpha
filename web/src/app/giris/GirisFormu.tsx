"use client";

import Link from "next/link";
import { useActionState } from "react";
import { girisYap, type FormDurumu } from "../auth-actions";
import { Alan, Bildirim } from "@/components/Alan";
import { SifreGirdisi } from "@/components/SifreGirdisi";
import { Captcha } from "@/components/Captcha";

export function GirisFormu({ sonra }: { sonra: string }) {
  const [durum, eylem, bekliyor] = useActionState<FormDurumu, FormData>(girisYap, {});
  const h = durum.hatalar ?? {};
  return (
    <form action={eylem} className="kart space-y-4" noValidate>
      {durum.mesaj && <Bildirim tur="hata">{durum.mesaj}</Bildirim>}
      <input type="hidden" name="sonra" value={sonra} />
      <Alan ad="email" etiket="E-posta" hata={h.email}>
        <input id="email" name="email" type="email" autoComplete="email" required className="girdi"
          defaultValue={durum.degerler?.email} aria-invalid={!!h.email} />
      </Alan>
      <Alan ad="password" etiket="Şifre" hata={h.password}>
        <Link href="/sifremi-unuttum" className="float-right -mt-6 text-xs text-marka-700 hover:underline">Şifremi unuttum</Link>
        <SifreGirdisi id="password" name="password" autoComplete="current-password" hata={!!h.password} />
      </Alan>
      <Captcha sifirla={durum} />
      <button className="dugme w-full" disabled={bekliyor}>{bekliyor ? "Giriş yapılıyor…" : "Giriş yap"}</button>
      <p className="text-center text-sm text-stone-600">
        Hesabınız yok mu? <Link href="/kayit" className="font-medium text-marka-700 hover:underline">Kayıt olun</Link>
      </p>
    </form>
  );
}
