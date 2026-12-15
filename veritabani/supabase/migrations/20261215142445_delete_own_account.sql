-- ============================================================================
-- delete_own_account() — kullanıcının kendi hesabını ve verilerini silmesi (KVKK md. 7, 11)
-- ----------------------------------------------------------------------------
-- İstek: web (talimatlar 1.3.1, kullanıcı kararı 2026-12-15).
-- Web sunucusunda gizli (service_role) anahtar YOK → Auth yönetici API'si kullanılamaz;
-- bu yüzden yalnızca auth.uid()'e dokunan security definer fonksiyon.
--
-- Silinenler (yalnızca çağıran kullanıcınınkiler):
--  1. Kullanıcının taşınmazlarına ait ve kullanıcının istediği tahminler (katkılar cascade).
--     Tahmin girdisi taşınmaz özelliklerini içerdiğinden anonimleştirme yerine silme.
--  2. Kullanıcının taşınmazları (ilanlar cascade).
--  3. auth.users satırı → profiles cascade → feedback cascade; diğer tablolardaki
--     created_by/advisor_id gibi başvurular ON DELETE SET NULL.
-- Geri alınamaz. Web, kullanıcıdan e-postasını yazarak onay ister ve ardından oturumu kapatır.
-- ============================================================================

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Oturum gerekli.' using errcode = '42501';
  end if;

  delete from public.predictions pr
   where pr.requested_by = v_uid
      or pr.property_id in (select p.id from public.properties p where p.owner_id = v_uid);

  delete from public.properties p
   where p.owner_id = v_uid
      or (p.owner_id is null and p.created_by = v_uid);

  delete from auth.users u where u.id = v_uid;
end;
$$;

comment on function public.delete_own_account() is
  'Çağıran kullanıcının hesabını, taşınmazlarını, tahminlerini ve geri bildirimlerini siler (geri alınamaz).';

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
