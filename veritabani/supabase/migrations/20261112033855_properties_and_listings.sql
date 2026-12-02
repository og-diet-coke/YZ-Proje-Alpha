-- ============================================================================
-- 04 | Taşınmazlar (properties), ilanlar (listings), fiyat geçmişi
--
-- Normalizasyon kararı:
--   properties = fiziksel taşınmazın ÖZELLİKLERİ (konum, alan, yaş, kat)
--   listings   = piyasadaki FİYAT OLAYI (fiyat, tarih, durum)
--   → Aynı daire birden çok kez ilana çıkabilir; ev sahibinin fiyatı henüz
--     olmayan taşınmazı için tahmin üretilebilir (predictions.property_id).
--   Düz (denormalize) okuma için v_listing_features görünümü kullanılır.
--
-- Eksik veri temsili:
--   * NULL = "bilinmiyor". Asla 0 / -1 / 999 gibi sentinel değer yazılmaz.
--   * "Uygulanamaz" ayrıdır: property_types.floor_applicable = false ise
--     (müstakil ev, villa) kat boş olması eksik sayılmaz.
--   * missing_fields / completeness: tetikleyici ile otomatik tutulur.
--   * quality_flags (properties): tetikleyicinin hesapladığı YUMUŞAK uyarılar;
--     kayıt reddedilmez, işaretlenir.
--   * Kesin imkânsız değerler (negatif alan, net > brüt) CHECK ile REDDEDİLİR.
-- ============================================================================

-- ------------------------------------------------------- property_types -----
create table public.property_types (
  code              text primary key,
  name_tr           text     not null,
  floor_applicable  boolean  not null default true,
  sort_order        smallint not null default 100,
  is_active         boolean  not null default true,

  constraint property_types_code_format_chk check (code ~ '^[a-z][a-z0-9_]*$')
);
alter table public.property_types enable row level security;

insert into public.property_types (code, name_tr, floor_applicable, sort_order) values
  ('apartment',      'Daire',       true,  10),
  ('residence',      'Rezidans',    true,  20),
  ('duplex',         'Dubleks',     true,  30),
  ('studio',         'Stüdyo',      true,  40),
  ('detached_house', 'Müstakil Ev', false, 50),
  ('villa',          'Villa',       false, 60),
  ('other',          'Diğer',       true,  900)
on conflict (code) do nothing;

-- ------------------------------------------------------------ properties ----
create table public.properties (
  id                     uuid primary key default gen_random_uuid(),

  -- Konum: province_id / district_id tetikleyiciyle neighborhood_id'den türetilir.
  -- Yalnızca street_id verilirse neighborhood_id de sokaktan türetilir.
  province_id            smallint not null,
  district_id            integer  not null,
  neighborhood_id        integer  not null,
  street_id              integer,
  address_detail         text,                 -- kapı/daire no vb. (kişisel veri olabilir)
  latitude               numeric(9,6),
  longitude              numeric(9,6),

  property_type_code     text references public.property_types (code),

  -- Model girdileri (NULL = bilinmiyor)
  gross_area_m2          numeric(8,2),         -- brüt alan (m²)
  net_area_m2            numeric(8,2),         -- net alan (m²)
  building_age           smallint,             -- bina yaşı (yıl)
  construction_year      smallint,             -- verilirse ve yaş yoksa yaş türetilir
  floor                  smallint,             -- <0 bodrum, 0 zemin, >0 normal kat
  floor_label            text,                 -- "Bahçe Katı", "Çatı Katı", "Yüksek Giriş" vb.
  building_total_floors  smallint,

  -- İleride sütuna terfi ettirilebilecek serbest özellikler (oda sayısı, ısıtma...)
  attributes             jsonb not null default '{}'::jsonb,

  -- Sistem tarafından tutulan veri kalitesi alanları (tetikleyici)
  missing_fields         text[]       not null default '{}',
  completeness           numeric(4,3) not null default 0,
  quality_flags          text[]       not null default '{}',

  owner_id               uuid references public.profiles (id) on delete set null,
  created_by             uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  -- Hiyerarşi tutarlılığı (bileşik FK): mahalle o ilçeye, sokak o mahalleye ait olmalı.
  -- street_id NULL iken son FK denetlenmez (MATCH SIMPLE) — istenen davranış.
  constraint properties_district_fk
    foreign key (district_id, province_id)
    references public.districts (id, province_id),
  constraint properties_neighborhood_fk
    foreign key (neighborhood_id, district_id)
    references public.neighborhoods (id, district_id),
  constraint properties_street_fk
    foreign key (street_id, neighborhood_id)
    references public.streets (id, neighborhood_id),

  -- Sert kısıtlar: fiziksel olarak imkânsız değerleri reddeder.
  constraint properties_gross_area_chk
    check (gross_area_m2 is null or (gross_area_m2 > 0 and gross_area_m2 < 100000)),
  constraint properties_net_area_chk
    check (net_area_m2 is null or (net_area_m2 > 0 and net_area_m2 < 100000)),
  constraint properties_net_le_gross_chk
    check (net_area_m2 is null or gross_area_m2 is null or net_area_m2 <= gross_area_m2),
  constraint properties_building_age_chk
    check (building_age is null or building_age between 0 and 250),
  constraint properties_construction_year_chk
    check (construction_year is null or construction_year between 1800 and 2100),
  constraint properties_floor_chk
    check (floor is null or floor between -10 and 150),
  constraint properties_total_floors_chk
    check (building_total_floors is null or building_total_floors between 1 and 150),
  constraint properties_latitude_chk
    check (latitude is null or latitude between -90 and 90),
  constraint properties_longitude_chk
    check (longitude is null or longitude between -180 and 180),
  constraint properties_latlon_pair_chk
    check ((latitude is null) = (longitude is null)),
  constraint properties_attributes_object_chk
    check (jsonb_typeof(attributes) = 'object'),
  constraint properties_completeness_chk
    check (completeness between 0 and 1)
);

comment on table public.properties is
  'Taşınmazın özellikleri. NULL = bilinmiyor; sentinel değer kullanılmaz.';
comment on column public.properties.floor is
  'Negatif: bodrum, 0: zemin, pozitif: normal kat. Sayısal olmayan ifadeler floor_label''da.';
comment on column public.properties.missing_fields is
  'Sistem tarafından hesaplanır: street, gross_area_m2, net_area_m2, building_age, floor.';
comment on column public.properties.quality_flags is
  'Yalnızca tetikleyici yazar (her yazımda sıfırdan hesaplanır). Boru hattı bayrakları listings.quality_flags''a yazılmalı.';

alter table public.properties enable row level security;

-- İndeksler ------------------------------------------------------------------
create index properties_geo_idx          on public.properties (province_id, district_id, neighborhood_id);
create index properties_district_idx     on public.properties (district_id);       -- FK / ilçe sorguları
create index properties_neighborhood_idx on public.properties (neighborhood_id);   -- FK / mahalle sorguları
create index properties_street_idx       on public.properties (street_id)  where street_id is not null;
create index properties_owner_idx        on public.properties (owner_id)   where owner_id is not null;
create index properties_created_by_idx   on public.properties (created_by) where created_by is not null;
create index properties_type_idx         on public.properties (property_type_code) where property_type_code is not null;
-- attributes üzerinde sorgu başlayınca eklenecek:
--   create index properties_attributes_gin_idx on public.properties using gin (attributes jsonb_path_ops);

-- Tetikleyici 1: konum hiyerarşisini çöz -------------------------------------
create or replace function public.trg_properties_resolve_location()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_neighborhood_id integer;
  v_district_id     integer;
  v_province_id     smallint;
begin
  -- Yalnızca ilgili alanlar değiştiyse çalış (gereksiz sorguyu önle).
  if tg_op = 'UPDATE'
     and new.neighborhood_id is not distinct from old.neighborhood_id
     and new.street_id       is not distinct from old.street_id then
    return new;
  end if;

  -- Yalnızca sokak verildiyse mahalleyi sokaktan türet (toplu içe aktarma kolaylığı).
  if new.neighborhood_id is null and new.street_id is not null then
    select s.neighborhood_id into v_neighborhood_id
    from public.streets s where s.id = new.street_id;
    if not found then
      raise exception 'street_id % bulunamadı.', new.street_id
        using errcode = '23503';
    end if;
    new.neighborhood_id := v_neighborhood_id;
  end if;

  if new.neighborhood_id is null then
    raise exception 'neighborhood_id (veya street_id) zorunludur.'
      using errcode = '23502';
  end if;

  -- İlçe ve il her zaman mahalleden türetilir (istemci değeri yok sayılır).
  select n.district_id, d.province_id
    into v_district_id, v_province_id
  from public.neighborhoods n
  join public.districts d on d.id = n.district_id
  where n.id = new.neighborhood_id;

  if not found then
    raise exception 'neighborhood_id % bulunamadı.', new.neighborhood_id
      using errcode = '23503';
  end if;

  new.district_id := v_district_id;
  new.province_id := v_province_id;
  return new;
end;
$$;

-- Tetikleyici 2: eksik veri + yumuşak kalite bayrakları ----------------------
-- Eşikler (0.5, 15, 1000, 100 ...) burada sabittir; değiştirmek için
-- CREATE OR REPLACE FUNCTION içeren yeni bir migration yazılır.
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
begin
  -- Türetme: yaş yoksa ama yapım yılı varsa yaşı hesapla.
  if new.building_age is null and new.construction_year is not null then
    new.building_age := greatest(v_current_year - new.construction_year, 0);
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

create trigger trg_10_properties_resolve_location
  before insert or update on public.properties
  for each row execute function public.trg_properties_resolve_location();
create trigger trg_20_properties_quality
  before insert or update on public.properties
  for each row execute function public.trg_properties_quality();
create trigger trg_30_properties_set_created_by
  before insert or update on public.properties
  for each row execute function public.trg_set_created_by();
create trigger trg_90_properties_set_updated_at
  before update on public.properties
  for each row execute function public.trg_set_updated_at();

-- --------------------------------------------------------------- listings ---
create table public.listings (
  id                      uuid primary key default gen_random_uuid(),
  property_id             uuid not null references public.properties (id) on delete cascade,

  listing_type            public.listing_type   not null default 'sale',
  status                  public.listing_status not null default 'active',

  price                   numeric(14,2) not null,   -- ilan (istenen) fiyatı
  currency                text          not null default 'TRY',
  final_price             numeric(14,2),            -- gerçekleşen bedel (yalnızca 'completed')

  listed_at               timestamptz not null default now(),
  closed_at               timestamptz,              -- tetikleyici yönetir

  source                  text not null default 'manual',
  source_name             text,                     -- ör. kaynak sistem adı
  external_id             text,                     -- kaynaktaki ilan numarası (tekilleştirme)
  advisor_id              uuid references public.profiles (id) on delete set null,

  -- Model boru hattı alanları (Hesaplayıcı yazar)
  excluded_from_training  boolean not null default false,
  exclusion_reason        text,
  quality_flags           text[]  not null default '{}',   -- ör. price_outlier_iqr

  notes                   text,
  created_by              uuid references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint listings_price_chk
    check (price > 0 and price < 10000000000),
  constraint listings_final_price_chk
    check (final_price is null or (final_price > 0 and final_price < 10000000000)),
  constraint listings_final_price_status_chk
    check (final_price is null or status = 'completed'),
  -- Şimdilik yalnızca TRY. Çoklu para birimi için: bu kısıt kaldırılır, fx_rates
  -- tablosu eklenir ve v_training_dataset TRY'ye çevirecek şekilde güncellenir.
  constraint listings_currency_chk
    check (currency = 'TRY'),
  constraint listings_closed_after_listed_chk
    check (closed_at is null or closed_at >= listed_at),
  constraint listings_source_chk
    check (source in ('manual', 'import', 'scrape', 'api')),
  constraint listings_external_id_needs_source_chk
    check (external_id is null or source_name is not null),
  constraint listings_exclusion_reason_chk
    check (excluded_from_training or exclusion_reason is null)
);

comment on table public.listings is
  'Piyasadaki fiyat olayı. Özellikler properties tablosundadır.';
comment on column public.listings.final_price is
  'Gerçekleşen satış/kira bedeli; model hedefi olarak ilan fiyatından daha güvenilirdir.';

alter table public.listings enable row level security;

-- İndeksler
create index listings_property_idx on public.listings (property_id);
create index listings_active_idx
  on public.listings (listing_type, listed_at desc) where status = 'active';
create index listings_type_status_listed_idx
  on public.listings (listing_type, status, listed_at desc);
create index listings_training_idx
  on public.listings (listing_type, listed_at) where not excluded_from_training;
create index listings_advisor_idx    on public.listings (advisor_id)  where advisor_id  is not null;
create index listings_created_by_idx on public.listings (created_by)  where created_by  is not null;
create index listings_created_brin   on public.listings using brin (created_at);
-- Kaynaktan gelen aynı ilanın tekrar eklenmesini engeller.
create unique index listings_source_external_key
  on public.listings (source_name, external_id) where external_id is not null;
-- Bir taşınmazın aynı türde aynı anda yalnızca bir açık ilanı olabilir.
create unique index listings_one_open_per_property_key
  on public.listings (property_id, listing_type)
  where status in ('draft', 'active', 'reserved');

-- Tetikleyici: yaşam döngüsü (closed_at) -------------------------------------
create or replace function public.trg_listings_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('completed', 'withdrawn', 'expired') then
    new.closed_at := coalesce(new.closed_at, now());
  else
    new.closed_at := null;
  end if;
  return new;
end;
$$;

create trigger trg_10_listings_lifecycle
  before insert or update on public.listings
  for each row execute function public.trg_listings_lifecycle();
create trigger trg_30_listings_set_created_by
  before insert or update on public.listings
  for each row execute function public.trg_set_created_by();
create trigger trg_90_listings_set_updated_at
  before update on public.listings
  for each row execute function public.trg_set_updated_at();

-- ---------------------------------------------------- listing_price_history --
-- Ekleme-yalnız (append-only) günlük. Kayıtları yalnızca tetikleyici üretir.
create table public.listing_price_history (
  id              bigint generated always as identity primary key,
  listing_id      uuid not null references public.listings (id) on delete cascade,
  price           numeric(14,2) not null,
  previous_price  numeric(14,2),            -- ilk kayıtta NULL
  currency        text not null default 'TRY',
  changed_at      timestamptz not null default now(),
  changed_by      uuid references public.profiles (id) on delete set null,

  constraint listing_price_history_price_chk check (price > 0)
);
alter table public.listing_price_history enable row level security;

create index listing_price_history_listing_idx
  on public.listing_price_history (listing_id, changed_at desc);
create index listing_price_history_changed_brin
  on public.listing_price_history using brin (changed_at);

-- SECURITY DEFINER: istemcinin tabloya doğrudan yazma yetkisi olmasa da günlük tutulur.
create or replace function public.trg_listings_log_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.listing_price_history
      (listing_id, price, previous_price, currency, changed_at, changed_by)
    values
      (new.id, new.price, null, new.currency, new.listed_at, auth.uid());
  else
    insert into public.listing_price_history
      (listing_id, price, previous_price, currency, changed_at, changed_by)
    values
      (new.id, new.price, old.price, new.currency, now(), auth.uid());
  end if;
  return null;
end;
$$;

revoke all on function public.trg_listings_log_price() from public, anon, authenticated;

create trigger trg_50_listings_log_price_ins
  after insert on public.listings
  for each row execute function public.trg_listings_log_price();
create trigger trg_50_listings_log_price_upd
  after update of price on public.listings
  for each row when (old.price is distinct from new.price)
  execute function public.trg_listings_log_price();
