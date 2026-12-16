-- ============================================================================
-- Arsa türü (land): kayıt + arsaya özgü bilgiler; fiyat önerisi HENÜZ YOK
-- ----------------------------------------------------------------------------
-- İstek: kullanıcı (2026-12-16) — "Gayrimenkul olarak arsa eklemeliyiz (tarla/bahçe gibisinden ama arsa olarak
-- geçmeli) ve ona göre özellikler". Karar (kullanıcı onayı "Arsaya başla"): önce kayıt + özellikler; fiyat
-- verisi olmadığı için öneri verilmez (İzmir verisinde arsa yok, TCMB'de arsa m² serisi yok). Arsa modeli sonra.
--
-- Tasarım:
--   * Tür: property_types 'land' (Arsa), kat uygulanamaz. Tarla, bağ-bahçe, zeytinlik vb. ayrı tür DEĞİL,
--     arsanın imar durumu (attributes.arsa_imar).
--   * Arsa alanı gross_area_m2'de (mevcut CHECK: 0 < alan < 100.000 m² ≈ 100 dönüm; alt sınır 25 m² tetikleyicide).
--   * Bina özellikleri (net alan, yaş, yapım yılı, kat, kat etiketi, kat sayısı) arsada NULL olmak zorunda.
--   * Arsaya özgü alanlar properties.attributes içinde (sütun açılmadı; şema "ileride sütuna terfi" diyor):
--       arsa_imar        text  konut | ticari | konut_ticari | sanayi | turizm | tarla | bag_bahce | zeytinlik | imarsiz  (zorunlu)
--       arsa_emsal       num   0,05–20 (emsal / KAKS)                                                                 (isteğe bağlı)
--       arsa_yola_cephe  bool                                                                                        (isteğe bağlı)
--       arsa_tapu        text  mustakil | hisseli                                                                    (isteğe bağlı)
--   * Eksik alan / tamlık (trg_20) arsa için: sokak, arsa alanı, imar durumu.
-- Mevcut satırlar etkilenmez (hiçbiri arsa değil).
-- ============================================================================

-- is_active = false: yayındaki (eski) web formu arsanın özel alanlarını bilmiyor → tür, yeni web yayımlanınca
-- ayrı bir göçle açılır (…_activate_land_type). Kurallar ve kalite hesabı şimdiden hazır.
insert into public.property_types (code, name_tr, floor_applicable, sort_order, is_active)
values ('land', 'Arsa', false, 70, false)
on conflict (code) do nothing;

-- Sınır tetikleyicisi: önceki sürüm (20261216090421) + arsa kuralları.
create or replace function public.trg_properties_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_yas_siniri smallint;
  v_a          jsonb := coalesce(new.attributes, '{}'::jsonb);
begin
  if tg_op = 'UPDATE' then
    if new.province_id     is distinct from old.province_id
       or new.district_id     is distinct from old.district_id
       or new.neighborhood_id is distinct from old.neighborhood_id
       or new.street_id       is distinct from old.street_id then
      raise exception 'Taşınmazın konumu kayıttan sonra değiştirilemez; farklı adres için yeni taşınmaz ekleyin.'
        using errcode = 'check_violation', constraint = 'properties_location_immutable';
    end if;
  end if;

  if (tg_op = 'INSERT' or new.gross_area_m2 is distinct from old.gross_area_m2)
     and new.gross_area_m2 is not null and new.gross_area_m2 < 25 then
    raise exception 'Brüt alan en az 25 m² olmalı.'
      using errcode = 'check_violation', constraint = 'properties_gross_area_min';
  end if;

  if (tg_op = 'INSERT' or new.net_area_m2 is distinct from old.net_area_m2)
     and new.net_area_m2 is not null and new.net_area_m2 < 20 then
    raise exception 'Net alan en az 20 m² olmalı.'
      using errcode = 'check_violation', constraint = 'properties_net_area_min';
  end if;

  v_yas_siniri := case when new.province_id in (7, 16, 22, 34, 35, 47, 78) then 150 else 100 end;
  if (tg_op = 'INSERT' or new.building_age is distinct from old.building_age)
     and new.building_age is not null and new.building_age > v_yas_siniri then
    raise exception 'Bu ilde bina yaşı en fazla % olabilir.', v_yas_siniri
      using errcode = 'check_violation', constraint = 'properties_building_age_max';
  end if;

  if new.property_type_code = 'land' then
    if new.net_area_m2 is not null or new.building_age is not null or new.construction_year is not null
       or new.floor is not null or new.floor_label is not null or new.building_total_floors is not null then
      raise exception 'Arsada bina bilgisi (net alan, bina yaşı, kat) girilmez.'
        using errcode = 'check_violation', constraint = 'properties_land_no_building';
    end if;
    if new.gross_area_m2 is null then
      raise exception 'Arsa alanı gerekli.' using errcode = 'check_violation', constraint = 'properties_land_area_required';
    end if;
    if not (v_a ? 'arsa_imar') or v_a->>'arsa_imar' not in
       ('konut', 'ticari', 'konut_ticari', 'sanayi', 'turizm', 'tarla', 'bag_bahce', 'zeytinlik', 'imarsiz') then
      raise exception 'Arsanın imar durumu gerekli.' using errcode = 'check_violation', constraint = 'properties_land_zoning';
    end if;
    if v_a ? 'arsa_emsal' and (jsonb_typeof(v_a->'arsa_emsal') <> 'number'
       or (v_a->>'arsa_emsal')::numeric not between 0.05 and 20) then
      raise exception 'Emsal 0,05 ile 20 arasında olmalı.' using errcode = 'check_violation', constraint = 'properties_land_far';
    end if;
    if v_a ? 'arsa_yola_cephe' and jsonb_typeof(v_a->'arsa_yola_cephe') <> 'boolean' then
      raise exception 'Yola cephe evet/hayır olmalı.' using errcode = 'check_violation', constraint = 'properties_land_road';
    end if;
    if v_a ? 'arsa_tapu' and v_a->>'arsa_tapu' not in ('mustakil', 'hisseli') then
      raise exception 'Tapu türü müstakil ya da hisseli olmalı.' using errcode = 'check_violation', constraint = 'properties_land_deed';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.trg_properties_guard() is
  'Konum kilidi (UPDATE) + alan alt sınırı + ile göre bina yaşı üst sınırı + arsa kuralları. trg_20 sonrası çalışır.';

-- Kalite tetikleyicisi: önceki sürüm (20261112033855) + arsada yalnızca sokak / arsa alanı / imar durumu değerlendirilir.
create or replace function public.trg_properties_quality()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_missing          text[] := '{}';
  v_flags            text[] := '{}';
  v_applicable       integer := 5;     -- değerlendirilen özellik sayısı
  v_floor_applicable boolean := true;
  v_current_year     integer := extract(year from current_date)::integer;
  v_arsa             boolean := new.property_type_code = 'land';
begin
  -- Türetme: yaş yoksa ama yapım yılı varsa yaşı hesapla (arsada yapım yılı olmaz; guard reddeder).
  if new.building_age is null and new.construction_year is not null then
    new.building_age := greatest(v_current_year - new.construction_year, 0);
  end if;

  if v_arsa then
    v_applicable := 3;
    if new.street_id     is null then v_missing := array_append(v_missing, 'street');        end if;
    if new.gross_area_m2 is null then v_missing := array_append(v_missing, 'gross_area_m2'); end if;
    if not (coalesce(new.attributes, '{}'::jsonb) ? 'arsa_imar') then v_missing := array_append(v_missing, 'arsa_imar'); end if;
    new.missing_fields := v_missing;
    new.completeness   := round(1 - cardinality(v_missing)::numeric / v_applicable, 3);
    new.quality_flags  := v_flags;  -- bina bayrakları arsada anlamsız
    return new;
  end if;

  -- Kat bu taşınmaz türü için anlamlı mı? (müstakil/villa'da değil)
  if new.property_type_code is not null then
    select pt.floor_applicable into v_floor_applicable
    from public.property_types pt where pt.code = new.property_type_code;
    v_floor_applicable := coalesce(v_floor_applicable, true);
  end if;

  -- Eksik özellikler
  if new.street_id     is null then v_missing := array_append(v_missing, 'street');        end if;
  if new.gross_area_m2 is null then v_missing := array_append(v_missing, 'gross_area_m2'); end if;
  if new.net_area_m2   is null then v_missing := array_append(v_missing, 'net_area_m2');   end if;
  if new.building_age  is null then v_missing := array_append(v_missing, 'building_age');  end if;
  if v_floor_applicable then
    if new.floor is null then v_missing := array_append(v_missing, 'floor'); end if;
  else
    v_applicable := v_applicable - 1;
  end if;

  new.missing_fields := v_missing;
  new.completeness   := round(1 - cardinality(v_missing)::numeric / v_applicable, 3);

  -- Yumuşak bayraklar (reddetmez, işaretler)
  if new.gross_area_m2 is not null and new.net_area_m2 is not null
     and new.net_area_m2 / new.gross_area_m2 < 0.5 then
    v_flags := array_append(v_flags, 'net_gross_ratio_low');
  end if;
  if new.gross_area_m2 is not null
     and (new.gross_area_m2 < 15 or new.gross_area_m2 > 1000) then
    v_flags := array_append(v_flags, 'gross_area_extreme');
  end if;
  if new.building_age is not null and new.building_age > 100 then
    v_flags := array_append(v_flags, 'building_age_extreme');
  end if;
  if new.construction_year is not null and new.construction_year > v_current_year + 5 then
    v_flags := array_append(v_flags, 'construction_year_future');
  end if;
  if new.floor is not null and new.building_total_floors is not null
     and new.floor > new.building_total_floors then
    v_flags := array_append(v_flags, 'floor_exceeds_total');
  end if;
  if new.latitude is not null and new.longitude is not null
     and not (new.latitude between 35.5 and 42.5 and new.longitude between 25.5 and 45.0) then
    v_flags := array_append(v_flags, 'coords_outside_turkey');
  end if;

  new.quality_flags := v_flags;
  return new;
end;
$$;
