# E-posta şablonları (Supabase)

Supabase → **Authentication → Emails → Templates**. Her şablon için:

| Supabase şablonu | **Subject** alanına yalnızca şunu yaz | **Body** alanına |
|---|---|---|
| Confirm signup | `Alpha Emlak — e-posta adresinizi doğrulayın` | [`kayit-onayi.html`](kayit-onayi.html) dosyasının tamamı |
| Reset Password | `Alpha Emlak — şifre yenileme` | [`sifre-sifirlama.html`](sifre-sifirlama.html) dosyasının tamamı |

`{{ .ConfirmationURL }}` ifadesine dokunma: Supabase onu gerçek bağlantıyla değiştirir.
