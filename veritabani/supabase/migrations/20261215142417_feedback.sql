-- ============================================================================
-- feedback — isteğe bağlı site geri bildirim anketi
-- ----------------------------------------------------------------------------
-- İstek: web (kullanıcı kararı 2026-12-15) — site arkadaşlara açılmadan önce hatalar, yavaşlık,
-- istenen özellikler ve görünüm tercihleri için isteğe bağlı anket.
--
-- Tasarım:
--  * Yanıtlar jsonb (soru seti sürümlenir: form_version) → anket değişince şema değişmez.
--  * Yalnızca giriş yapmış kullanıcı gönderir (anonim spam yok); user_id = auth.uid() zorunlu.
--  * Kullanıcı kendi yanıtını bile okuyamaz/değiştiremez (yalnızca ekler); okuma yalnızca yönetici.
--  * Hesap silinince yanıtlar da silinir (public.delete_own_account) — serbest metin kişisel bilgi içerebilir.
-- ============================================================================

create table public.feedback (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid default auth.uid() references public.profiles (id) on delete cascade,
  form_version  text not null default 'v1',
  answers       jsonb not null,
  created_at    timestamptz not null default now(),
  constraint feedback_answers_chk check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 10000),
  constraint feedback_version_chk check (char_length(form_version) between 1 and 20)
);

comment on table public.feedback is
  'İsteğe bağlı site geri bildirim anketi yanıtları (web /geri-bildirim). Okuma yalnızca yönetici.';
comment on column public.feedback.answers is
  'Soru kodu → yanıt. Soru seti web/src/lib/geri-bildirim.ts (form_version ile eşleşir).';

create index feedback_created_at_idx on public.feedback (created_at desc);
create index feedback_user_id_idx on public.feedback (user_id);

alter table public.feedback enable row level security;

create policy feedback_insert_own on public.feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy feedback_admin_select on public.feedback
  for select to authenticated
  using ((select app_private.is_admin()));

revoke all on public.feedback from anon;
revoke all on public.feedback from authenticated;
grant insert (form_version, answers) on public.feedback to authenticated;
grant select on public.feedback to authenticated; -- satırları yine RLS süzer (yalnızca yönetici)
