import { z } from "zod";

/** Kayıt formu. Telefon DB'deki profiles_phone_format_chk ile aynı biçim. */
export const TELEFON_DESENI = /^\+?[0-9 ()-]{7,20}$/;

export const kayitSema = z.object({
  full_name: z.string().trim().min(2, "Ad Soyad en az 2 karakter olmalı.").max(100, "Ad Soyad çok uzun."),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi girin."),
  phone: z
    .string()
    .trim()
    .regex(TELEFON_DESENI, "Telefon numarasını rakamlarla girin (ör. 0532 123 45 67)."),
  password: z.string().min(8, "Şifre en az 8 karakter olmalı.").max(72, "Şifre en fazla 72 karakter olabilir."),
  kvkk: z.literal("on", { error: "Devam etmek için aydınlatma metnini okuduğunuzu onaylayın." }),
  model_izni: z.literal("on").optional(), // isteğe bağlı açık rıza (KVKK md. 5/1)
});

const sifre = z.string().min(8, "Şifre en az 8 karakter olmalı.").max(72, "Şifre en fazla 72 karakter olabilir.");

export const sifremiUnuttumSema = z.object({
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi girin."),
});

export const sifreYenileSema = z
  .object({ password: sifre, password2: z.string() })
  .refine((d) => d.password === d.password2, { path: ["password2"], message: "Şifreler aynı değil." });

export const girisSema = z.object({
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi girin."),
  password: z.string().min(1, "Şifrenizi girin."),
});

export function hatalariTopla(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const h: Record<string, string> = {};
  for (const i of issues) h[String(i.path[0] ?? "_")] ??= i.message;
  return h;
}
