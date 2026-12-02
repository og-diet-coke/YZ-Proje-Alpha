-- ============================================================================
-- 08 | Rol yardımcılarını API'ye açık olmayan özel şemaya taşı
-- Supabase linter 0029 (authenticated_security_definer_function_executable).
-- RLS politikaları fonksiyonlara OID ile bağlıdır; taşıma politikaları bozmaz.
-- ============================================================================
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated, service_role;

alter function public.current_app_role() set schema app_private;
alter function public.is_admin()         set schema app_private;
alter function public.is_staff()         set schema app_private;

-- Gövdede fonksiyon adı metin olarak geçtiği için yeniden tanımlanmalı.
create or replace function public.trg_profiles_guard_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and (select auth.uid()) is not null
     and not app_private.is_admin() then
    raise exception 'Rol yalnızca yönetici tarafından değiştirilebilir.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
