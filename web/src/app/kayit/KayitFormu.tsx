"use client";

import Link from "next/link";
import { useActionState } from "react";
import { kayitOl, type FormDurumu } from "../auth-actions";
import { Alan, Bildirim } from "@/components/Alan";
import { SifreGirdisi } from "@/components/SifreGirdisi";
import { Captcha } from "@/components/Captcha";

export function KayitFormu() {
  const [durum, eylem, bekliyor] = useActionState<FormDurumu, FormData>(kayitOl, {});
  const h = durum.hatalar ?? {};
  const d = durum.degerler ?? {};
  if (durum.tamam) {
    return (
      <div className="kart space-y-3">
        <Bildirim tur="basari">{durum.mesaj}</Bildirim>
        <p className="text-sm text-stone-600">E-posta birkaç dakika içinde gelmezse önce istenmeyen (spam) klasörünü kontrol edin.</p>
        {/* Supabase, zaten kayıtlı bir adrese güvenlik gereği hata vermeden "başarılı" döner ve e-posta göndermez.
            Hesabın var olup olmadığını burada söylemiyoruz (e-posta tahmin etmeyi önler); yalnızca yol gösteriyoruz. */}
        <p className="text-sm text-stone-600">
          Hâlâ gelmediyse bu adresle daha önce hesap açılmış olabilir: giriş yapmayı deneyin, şifrenizi hatırlamıyorsanız{" "}
          <Link href="/sifremi-unuttum" className="underline">şifrenizi sıfırlayın</Link>.
        </p>
        <Link href="/giris" className="dugme-ikincil">Giriş sayfasına git</Link>
      </div>
    );
  }
  return (
    <form action={eylem} className="kart space-y-4" noValidate>
      {durum.mesaj && <Bildirim tur="hata">{durum.mesaj}</Bildirim>}
      <Alan ad="full_name" etiket="Ad Soyad" hata={h.full_name}>
        <input id="full_name" name="full_name" autoComplete="name" required className="girdi" defaultValue={d.full_name} />
      </Alan>
      <Alan ad="email" etiket="E-posta" hata={h.email}>
        <input id="email" name="email" type="email" autoComplete="email" required className="girdi" defaultValue={d.email} />
      </Alan>
      <Alan ad="phone" etiket="Telefon" hata={h.phone} aciklama="Ör. 0532 123 45 67">
        <input id="phone" name="phone" type="tel" autoComplete="tel" required className="girdi" defaultValue={d.phone} />
      </Alan>
      <Alan ad="password" etiket="Şifre" hata={h.password} aciklama="En az 8 karakter.">
        <SifreGirdisi id="password" name="password" autoComplete="new-password" minLength={8} hata={!!h.password} />
      </Alan>
      <div className="space-y-3">
        <div>
          <label className="flex items-start gap-2 text-sm text-stone-700">
            <input type="checkbox" name="kvkk" className="mt-1" />
            <span>
              Kişisel verilerimin işlenmesine ilişkin{" "}
              <Link href="/kvkk" target="_blank" className="font-medium text-marka-700 underline">aydınlatma metnini</Link>{" "}
              okudum. <span className="text-stone-500">(zorunlu)</span>
            </span>
          </label>
          {h.kvkk && <p className="hata" role="alert">{h.kvkk}</p>}
        </div>
        <label className="flex items-start gap-2 text-sm text-stone-700">
          <input type="checkbox" name="model_izni" className="mt-1" />
          <span>
            Taşınmaz bilgilerimin, adım ve iletişim bilgilerimden ayrılarak fiyat tahmin modelinin geliştirilmesinde
            kullanılmasına açık rıza veriyorum. <span className="text-stone-500">(isteğe bağlı)</span>
          </span>
        </label>
      </div>
      <Captcha sifirla={durum} />
      <button className="dugme w-full" disabled={bekliyor}>{bekliyor ? "Kaydediliyor…" : "Kayıt ol"}</button>
      <p className="text-center text-sm text-stone-600">
        Zaten hesabınız var mı? <Link href="/giris" className="font-medium text-marka-700 hover:underline">Giriş yapın</Link>
      </p>
    </form>
  );
}
