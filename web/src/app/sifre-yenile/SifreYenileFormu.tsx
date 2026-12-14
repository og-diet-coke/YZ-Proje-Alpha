"use client";

import { useActionState } from "react";
import { sifreYenile, type FormDurumu } from "../auth-actions";
import { Alan, Bildirim } from "@/components/Alan";
import { SifreGirdisi } from "@/components/SifreGirdisi";

export function SifreYenileFormu() {
  const [durum, eylem, bekliyor] = useActionState<FormDurumu, FormData>(sifreYenile, {});
  const h = durum.hatalar ?? {};
  return (
    <form action={eylem} className="kart space-y-4" noValidate>
      {durum.mesaj && <Bildirim tur="hata">{durum.mesaj}</Bildirim>}
      <Alan ad="password" etiket="Yeni şifre" hata={h.password} aciklama="En az 8 karakter.">
        <SifreGirdisi id="password" name="password" autoComplete="new-password" minLength={8} hata={!!h.password} />
      </Alan>
      <Alan ad="password2" etiket="Yeni şifre (tekrar)" hata={h.password2}>
        <SifreGirdisi id="password2" name="password2" autoComplete="new-password" hata={!!h.password2} />
      </Alan>
      <button className="dugme w-full" disabled={bekliyor}>{bekliyor ? "Kaydediliyor…" : "Şifreyi kaydet"}</button>
    </form>
  );
}
