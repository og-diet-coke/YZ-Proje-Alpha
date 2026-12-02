-- ============================================================================
-- 07 | Satır düzeyi güvenlik (RLS) politikaları ve yetkiler
--
-- Roller:  homeowner (ev sahibi) | advisor (danışman) | admin
--          is_staff() = advisor + admin
-- Varsayım: tek ofis (tek kiracı). Çok ofise geçişte tablolara organization_id
--           eklenip politikalar buna göre güncellenir.
--
-- Not: Tüm tablolarda RLS önceki migration'larda zaten ETKİNLEŞTİRİLDİ; burada
--      yalnızca politikalar tanımlanır. Politikasız tablo = erişim yok.
--      service_role RLS'i atlar (sunucu tarafı: tahmin yazımı, içe aktarma).
--      Politikalarda `(select auth.uid())` / `(select public.is_staff())`
--      kalıbı, değerin sorgu başına bir kez hesaplanmasını sağlar.
-- ============================================================================

-- ------------------------------------------------------------- profiles -----
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));

-- Rol değişikliği ayrıca trg_profiles_guard_role ile korunur.
create policy profiles_update on public.profiles
  for update to authenticated
  using      (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

-- ----------------------------------------- referans veriler (konum, türler) --
create policy provinces_select     on public.provinces      for select to anon, authenticated using (true);
create policy districts_select     on public.districts      for select to anon, authenticated using (true);
create policy neighborhoods_select on public.neighborhoods  for select to anon, authenticated using (true);
create policy streets_select       on public.streets        for select to anon, authenticated using (true);
create policy property_types_select on public.property_types for select to anon, authenticated using (true);

do $$
declare
  t text;
begin
  foreach t in array array['provinces', 'districts', 'neighborhoods', 'property_types'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.is_admin()))',
      t || '_admin_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',
      t || '_admin_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.is_admin()))',
      t || '_admin_delete', t);
  end loop;
end
$$;

-- Sokak verisinde eksikler sık olur: danışmanlar ekleyebilir, değiştirme/silme yönetici.
create policy streets_staff_insert on public.streets
  for insert to authenticated with check ((select public.is_staff()));
create policy streets_admin_update on public.streets
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy streets_admin_delete on public.streets
  for delete to authenticated using ((select public.is_admin()));

-- ----------------------------------------------------------- properties -----
create policy properties_select on public.properties
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or created_by = (select auth.uid())
    or (select public.is_staff())
  );

create policy properties_insert on public.properties
  for insert to authenticated
  with check (
    (select public.is_staff())
    or owner_id = (select auth.uid())
  );

create policy properties_update on public.properties
  for update to authenticated
  using      ((select public.is_staff()) or owner_id = (select auth.uid()))
  with check ((select public.is_staff()) or owner_id = (select auth.uid()));

create policy properties_delete on public.properties
  for delete to authenticated
  using ((select public.is_admin()) or owner_id = (select auth.uid()));

-- ------------------------------------------------------------- listings -----
-- Okuma: danışman/yönetici hepsini; diğerleri yalnızca görebildiği taşınmazın
-- ilanlarını (iç sorgu properties RLS'ine tabidir).
create policy listings_select on public.listings
  for select to authenticated
  using (
    (select public.is_staff())
    or exists (select 1 from public.properties p where p.id = listings.property_id)
  );

create policy listings_staff_insert on public.listings
  for insert to authenticated with check ((select public.is_staff()));
create policy listings_staff_update on public.listings
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy listings_admin_delete on public.listings
  for delete to authenticated using ((select public.is_admin()));

-- Fiyat geçmişi: yalnızca okuma; yazım tetikleyici (security definer) ile.
create policy listing_price_history_select on public.listing_price_history
  for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_price_history.listing_id));

-- -------------------------------------------------- model_versions/metrics --
create policy model_versions_select on public.model_versions
  for select to authenticated
  using (status = 'active' or (select public.is_staff()));

create policy model_versions_admin_insert on public.model_versions
  for insert to authenticated with check ((select public.is_admin()));
create policy model_versions_admin_update on public.model_versions
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy model_versions_admin_delete on public.model_versions
  for delete to authenticated using ((select public.is_admin()));

create policy model_metrics_select on public.model_metrics
  for select to authenticated
  using (exists (select 1 from public.model_versions mv where mv.id = model_metrics.model_version_id));

create policy model_metrics_admin_insert on public.model_metrics
  for insert to authenticated with check ((select public.is_admin()));
create policy model_metrics_admin_update on public.model_metrics
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy model_metrics_admin_delete on public.model_metrics
  for delete to authenticated using ((select public.is_admin()));

-- ------------------------------------------- predictions / contributions ----
-- Yazım yalnızca service_role (RLS'i atlar). Okuma: kendi tahminleri + personel.
create policy predictions_select on public.predictions
  for select to authenticated
  using (requested_by = (select auth.uid()) or (select public.is_staff()));

create policy prediction_contributions_select on public.prediction_contributions
  for select to authenticated
  using (exists (select 1 from public.predictions p where p.id = prediction_contributions.prediction_id));

-- ------------------------------------------------------ içe aktarma tabloları
create policy import_batches_admin_select on public.import_batches
  for select to authenticated using ((select public.is_admin()));
create policy import_batches_admin_insert on public.import_batches
  for insert to authenticated with check ((select public.is_admin()));
create policy import_batches_admin_update on public.import_batches
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy import_batches_admin_delete on public.import_batches
  for delete to authenticated using ((select public.is_admin()));

create policy raw_listing_imports_admin_select on public.raw_listing_imports
  for select to authenticated using ((select public.is_admin()));
create policy raw_listing_imports_admin_insert on public.raw_listing_imports
  for insert to authenticated with check ((select public.is_admin()));
create policy raw_listing_imports_admin_update on public.raw_listing_imports
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy raw_listing_imports_admin_delete on public.raw_listing_imports
  for delete to authenticated using ((select public.is_admin()));

-- ===================================================================== GRANTS
-- Savunma derinliği: Supabase varsayılan olarak anon/authenticated'a geniş yetki
-- verir. Yalnızca BU migration'ın tablolarını daraltıyoruz (projedeki diğer
-- tablolara dokunulmaz).
do $$
declare
  t text;
  all_tables text[] := array[
    'profiles', 'provinces', 'districts', 'neighborhoods', 'streets',
    'property_types', 'properties', 'listings', 'listing_price_history',
    'model_versions', 'model_metrics', 'predictions', 'prediction_contributions',
    'import_batches', 'raw_listing_imports'
  ];
  public_read text[] := array['provinces', 'districts', 'neighborhoods', 'streets', 'property_types'];
  append_only text[] := array['listing_price_history', 'predictions', 'prediction_contributions'];
begin
  foreach t in array all_tables loop
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
  end loop;

  foreach t in array public_read loop
    execute format('grant select on public.%I to anon', t);
  end loop;

  foreach t in array append_only loop
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
  end loop;
end
$$;

-- Görünümler: anonim erişim yok.
revoke all on public.v_listing_features, public.v_training_dataset,
              public.v_prediction_accuracy from anon;
-- Konum görünümü (typeahead) herkese açık referans veridir.
grant select on public.v_neighborhoods_full to anon, authenticated;
