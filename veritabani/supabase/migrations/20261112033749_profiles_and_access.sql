-- ============================================================================
-- 02 | Kullanıcı profilleri ve rol yardımcıları
-- Danışman / ev sahibi ayrı akışları için rol bilgisi burada tutulur.
-- ============================================================================

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.app_role not null default 'homeowner',
  full_name   text,
  phone       text,            -- kişisel veri (KVKK): yalnızca gerekli ise doldurulmalı
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint profiles_phone_format_chk
    check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$')
);

comment on table public.profiles is
  'auth.users ile 1-1 uygulama profili. Rol atamasını yalnızca yönetici yapar.';

alter table public.profiles enable row level security;

create trigger trg_90_profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.trg_set_updated_at();

-- ----------------------------------------------------------------------------
-- Rol yardımcıları (RLS politikalarında kullanılır)
-- SECURITY DEFINER: profiles üzerindeki RLS'e takılmadan (ve özyinelemeye
-- düşmeden) çağıranın rolünü okuyabilmek için.
-- Politikalarda `(select public.is_staff())` biçiminde çağrılmalı; böylece
-- sorgu başına bir kez değerlendirilir (satır başına değil).
-- ----------------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role in ('advisor', 'admin') from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

revoke all on function public.current_app_role() from public, anon, authenticated;
revoke all on function public.is_admin()         from public, anon, authenticated;
revoke all on function public.is_staff()         from public, anon, authenticated;
grant execute on function public.current_app_role() to authenticated, service_role;
grant execute on function public.is_admin()         to authenticated, service_role;
grant execute on function public.is_staff()         to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Rol yükseltmeyi engelle: kullanıcı kendi rolünü değiştiremez.
-- auth.uid() NULL ise çağrı güvenilir sunucu bağlamındandır (service_role,
-- SQL editörü, migration) ve izin verilir.
-- ----------------------------------------------------------------------------
create or replace function public.trg_profiles_guard_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and (select auth.uid()) is not null
     and not public.is_admin() then
    raise exception 'Rol yalnızca yönetici tarafından değiştirilebilir.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_10_profiles_guard_role
  before update on public.profiles
  for each row execute function public.trg_profiles_guard_role();

-- ----------------------------------------------------------------------------
-- Yeni kayıtta profil oluştur.
-- GÜVENLİK: rol, raw_user_meta_data'dan ALINMAZ (kayıt sırasında kullanıcı
-- tarafından belirlenebilir). Herkes 'homeowner' başlar; danışman/yönetici
-- ataması yönetici tarafından yapılır.
-- ----------------------------------------------------------------------------
create or replace function public.app_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.app_handle_new_user() from public, anon, authenticated;

create trigger trg_app_on_auth_user_created
  after insert on auth.users
  for each row execute function public.app_handle_new_user();

-- Migration'dan önce var olan kullanıcılar için geriye dönük profil oluştur.
insert into public.profiles (id)
select u.id from auth.users u
on conflict (id) do nothing;
