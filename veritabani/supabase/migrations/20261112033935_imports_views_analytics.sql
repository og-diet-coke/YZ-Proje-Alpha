-- ============================================================================
-- 06 | Veri içe aktarma (staging), okuma görünümleri, analitik özet
--
--  * Ham veri önce staging'e (jsonb) yazılır; doğrulanıp properties/listings'e
--    taşınır. Hatalı satırlar kaybolmaz, error_message ile saklanır.
--  * Görünümler security_invoker: çağıranın RLS yetkileri geçerlidir.
--  * Materialized view, API'ye açık olmayan `analytics` şemasında tutulur.
-- ============================================================================

-- ---------------------------------------------------------- import_batches --
create table public.import_batches (
  id             uuid primary key default gen_random_uuid(),
  source_name    text not null,
  file_name      text,
  status         text not null default 'pending',
  row_count      integer,
  success_count  integer not null default 0,
  error_count    integer not null default 0,
  notes          text,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  finished_at    timestamptz,

  constraint import_batches_status_chk
    check (status in ('pending', 'processing', 'completed', 'failed')),
  constraint import_batches_counts_chk
    check (success_count >= 0 and error_count >= 0)
);
alter table public.import_batches enable row level security;

create trigger trg_30_import_batches_set_created_by
  before insert or update on public.import_batches
  for each row execute function public.trg_set_created_by();

-- ------------------------------------------------------ raw_listing_imports --
create table public.raw_listing_imports (
  id             bigint generated always as identity primary key,
  batch_id       uuid not null references public.import_batches (id) on delete cascade,
  row_number     integer not null,
  payload        jsonb   not null,              -- kaynaktan gelen ham satır
  status         text    not null default 'pending',
  error_message  text,
  listing_id     uuid references public.listings (id) on delete set null,
  created_at     timestamptz not null default now(),

  constraint raw_listing_imports_status_chk
    check (status in ('pending', 'imported', 'rejected', 'duplicate')),
  constraint raw_listing_imports_payload_chk
    check (jsonb_typeof(payload) = 'object'),
  constraint raw_listing_imports_row_key unique (batch_id, row_number)
);
alter table public.raw_listing_imports enable row level security;

create index raw_listing_imports_batch_status_idx
  on public.raw_listing_imports (batch_id, status);
create index raw_listing_imports_listing_idx
  on public.raw_listing_imports (listing_id) where listing_id is not null;

-- ------------------------------------------------------------- Görünümler ---
-- Düz (denormalize) ilan görünümü: web arayüzü ve Hesaplayıcı için tek kaynak.
create or replace view public.v_listing_features
with (security_invoker = true) as
select
  l.id                         as listing_id,
  l.property_id,
  l.listing_type,
  l.status,
  l.listed_at,
  l.closed_at,
  l.price,
  l.final_price,
  l.currency,
  p.province_id,
  pr.name                      as province_name,
  p.district_id,
  d.name                       as district_name,
  p.neighborhood_id,
  n.name                       as neighborhood_name,
  p.street_id,
  s.name                       as street_name,
  p.property_type_code,
  p.gross_area_m2,
  p.net_area_m2,
  p.building_age,
  p.floor,
  p.floor_label,
  p.building_total_floors,
  round(l.price / nullif(p.gross_area_m2, 0), 2)    as price_per_gross_m2,
  round(l.price / nullif(p.net_area_m2, 0), 2)      as price_per_net_m2,
  round(p.net_area_m2 / nullif(p.gross_area_m2, 0), 3) as net_gross_ratio,
  p.missing_fields,
  p.completeness,
  p.quality_flags              as property_quality_flags,
  l.quality_flags              as listing_quality_flags,
  l.excluded_from_training,
  l.exclusion_reason
from public.listings l
join public.properties p   on p.id  = l.property_id
join public.provinces pr   on pr.id = p.province_id
join public.districts d    on d.id  = p.district_id
join public.neighborhoods n on n.id = p.neighborhood_id
left join public.streets s on s.id  = p.street_id;

-- Eğitim veri kümesi: dışlananlar ve TRY dışı kayıtlar hariç.
-- target_kind: 'final' (gerçekleşen bedel) veya 'asking' (ilan fiyatı).
-- Eksik değerler NULL kalır; doldurma Hesaplayıcı tarafında yapılır.
create or replace view public.v_training_dataset
with (security_invoker = true) as
select
  f.*,
  coalesce(f.final_price, f.price) as target_price,
  case when f.final_price is not null then 'final' else 'asking' end as target_kind
from public.v_listing_features f
where not f.excluded_from_training
  and f.status in ('active', 'completed')
  and f.currency = 'TRY';

-- Model izleme: tahmin ile gerçekleşen/ilan fiyatı karşılaştırması.
create or replace view public.v_prediction_accuracy
with (security_invoker = true) as
select
  x.prediction_id,
  x.model_version_id,
  x.model_name,
  x.model_version,
  x.listing_id,
  x.created_at,
  x.predicted_price,
  x.actual_price,
  x.actual_kind,
  x.predicted_price - x.actual_price                                  as error,
  abs(x.predicted_price - x.actual_price) / nullif(x.actual_price, 0) as abs_pct_error,
  (x.actual_price between x.price_lower and x.price_upper)            as within_interval
from (
  select
    pr.id                              as prediction_id,
    pr.model_version_id,
    mv.name                            as model_name,
    mv.version                         as model_version,
    pr.listing_id,
    pr.created_at,
    pr.predicted_price,
    pr.price_lower,
    pr.price_upper,
    coalesce(l.final_price, l.price)   as actual_price,
    case when l.final_price is not null then 'final' else 'asking' end as actual_kind
  from public.predictions pr
  join public.model_versions mv on mv.id = pr.model_version_id
  join public.listings l        on l.id  = pr.listing_id
) x;

-- ------------------------------------------------ analytics (API'ye kapalı) --
create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;
grant usage on schema analytics to service_role;

-- Mahalle bazlı m² fiyat özeti: konum kodlaması, eksik değer doldurma ve
-- "bölge ortalaması" karşılaştırmaları için. Sorgu başına agregasyon yerine
-- önceden hesaplanır (ölçeklenebilirlik).
create materialized view analytics.neighborhood_price_stats as
select
  p.province_id,
  p.district_id,
  p.neighborhood_id,
  l.listing_type,
  count(*)                                                                      as listing_count,
  percentile_cont(0.25) within group (order by coalesce(l.final_price, l.price) / p.gross_area_m2) as p25_price_per_gross_m2,
  percentile_cont(0.50) within group (order by coalesce(l.final_price, l.price) / p.gross_area_m2) as median_price_per_gross_m2,
  percentile_cont(0.75) within group (order by coalesce(l.final_price, l.price) / p.gross_area_m2) as p75_price_per_gross_m2,
  avg(coalesce(l.final_price, l.price) / p.gross_area_m2)                       as mean_price_per_gross_m2,
  max(l.listed_at)                                                              as last_listed_at,
  now()                                                                         as refreshed_at
from public.listings l
join public.properties p on p.id = l.property_id
where not l.excluded_from_training
  and l.currency = 'TRY'
  and l.status in ('active', 'completed')
  and p.gross_area_m2 > 0
group by p.province_id, p.district_id, p.neighborhood_id, l.listing_type;

-- CONCURRENTLY yenilemek için tekil indeks şart.
create unique index neighborhood_price_stats_key
  on analytics.neighborhood_price_stats (neighborhood_id, listing_type);
create index neighborhood_price_stats_district_idx
  on analytics.neighborhood_price_stats (district_id, listing_type);

grant select on analytics.neighborhood_price_stats to service_role;

create or replace function analytics.refresh_neighborhood_price_stats()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  refresh materialized view concurrently analytics.neighborhood_price_stats;
end;
$$;

revoke all on function analytics.refresh_neighborhood_price_stats() from public, anon, authenticated;
grant execute on function analytics.refresh_neighborhood_price_stats() to service_role;

-- Zamanlama (pg_cron Supabase panelinden etkinleştirildikten sonra):
--   select cron.schedule(
--     'refresh-neighborhood-price-stats', '15 3 * * *',
--     $$select analytics.refresh_neighborhood_price_stats()$$
--   );
