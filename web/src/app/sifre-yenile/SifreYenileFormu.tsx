"use client";

import { useActionState } from "react";
import { sifreYenile, type FormDurumu } from "../auth-actions";
import { Alan, Bildirim } from "@/components/Alan";

export function SifreYenileFormu() {
  const [durum, eylem, bekliyor] = useActionState<FormDurumu, FormData>(sifreYenile, {});
  const h = durum.hatalar ?? {};
  return (
    <form action={eylem} className="kart space-y-4" noValidate>
      {durum.mesaj && <Bildirim tur="hata">{durum.mesaj}</Bildirim>}
      <Alan ad="password" etiket="Yeni şifre" hata={h.password} aciklama="En az 8 karakter.">
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className="girdi" />
      </Alan>
      <Alan ad="password2" etiket="Yeni şifre (tekrar)" hata={h.password2}>
        <input id="password2" name="password2" type="password" autoComplete="new-password" required className="girdi" />
      </Alan>
      <button className="dugme w-full" disabled={bekliyor}>{bekliyor ? "Kaydediliyor…" : "Şifreyi kaydet"}</button>
    </form>
  );
}
