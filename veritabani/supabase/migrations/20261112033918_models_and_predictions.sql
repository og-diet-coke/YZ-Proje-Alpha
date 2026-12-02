-- ============================================================================
-- 05 | Model sürümleri, metrikler, tahmin geçmişi, özellik katkıları
--
-- İlkeler:
--  * Tekrarlanabilirlik: aktifleşmiş/emekli model sürümünün tanım alanları
--    DEĞİŞTİRİLEMEZ; değişiklik = yeni sürüm.
--  * Tahmin kaydı değişmezdir (append-only): girdi anlık görüntüsü (snapshot),
--    hangi alanların eksik/doldurulmuş olduğu, güven aralığı ve hangi model
--    sürümüyle üretildiği saklanır.
--  * Açıklanabilirlik: özellik katkıları sorgulanabilir ayrı tabloda tutulur.
--  * Tahmin yazımı yalnızca güvenilir sunucu (service_role) tarafından yapılır.
-- ============================================================================

-- ------------------------------------------------------- model_versions -----
create table public.model_versions (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,                       -- ör. linear_log_price
  version             text not null,                       -- semver: 1.0.0
  listing_type        public.listing_type  not null default 'sale',
  algorithm           text not null,                       -- linear_regression, ridge, huber ...
  target_transform    text not null,                       -- 'none' | 'log'
  status              public.model_status  not null default 'draft',
  is_default          boolean not null default false,

  -- Tekrarlanabilirlik bilgileri (Hesaplayıcı yazar)
  feature_spec        jsonb not null default '{}'::jsonb,  -- özellik listesi, kodlama, doldurma, ölçekleme
  hyperparameters     jsonb not null default '{}'::jsonb,
  training_filter     jsonb not null default '{}'::jsonb,  -- eğitimde kullanılan veri filtresi
  training_row_count  integer,
  training_data_hash  text,
  trained_at          timestamptz,
  artifact_path       text,                                -- Supabase Storage yolu (gerekirse)

  notes               text,
  activated_at        timestamptz,
  retired_at          timestamptz,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint model_versions_name_version_key unique (name, version),
  constraint model_versions_name_chk       check (name ~ '^[a-z][a-z0-9_]*$'),
  constraint model_versions_version_chk    check (version ~ '^[0-9]+\.[0-9]+\.[0-9]+([-+][0-9A-Za-z.-]+)?$'),
  constraint model_versions_algorithm_chk  check (algorithm ~ '^[a-z][a-z0-9_]*$'),
  constraint model_versions_transform_chk  check (target_transform in ('none', 'log')),
  constraint model_versions_json_objects_chk
    check (jsonb_typeof(feature_spec) = 'object'
       and jsonb_typeof(hyperparameters) = 'object'
       and jsonb_typeof(training_filter) = 'object'),
  constraint model_versions_row_count_chk  check (training_row_count is null or training_row_count > 0),
  constraint model_versions_default_active_chk check (not is_default or status = 'active')
);

comment on table public.model_versions is
  'Eğitilmiş model sürümleri. Taslak dışındaki sürümlerin tanım alanları değişmez.';
comment on column public.model_versions.feature_spec is
  'Model girdilerinin tanımı (properties sütun adları dahil). Şema değişirse yeni model sürümü gerekir.';

alter table public.model_versions enable row level security;

-- İlan türü başına yalnızca bir varsayılan (servis edilen) model.
create unique index model_versions_one_default_per_type_key
  on public.model_versions (listing_type) where is_default;
create index model_versions_status_idx on public.model_versions (status);

create or replace function public.trg_model_versions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' then
    if (new.name, new.version, new.listing_type, new.algorithm, new.target_transform,
        new.feature_spec, new.hyperparameters, new.training_filter,
        new.training_row_count, new.training_data_hash, new.trained_at, new.artifact_path)
       is distinct from
       (old.name, old.version, old.listing_type, old.algorithm, old.target_transform,
        old.feature_spec, old.hyperparameters, old.training_filter,
        old.training_row_count, old.training_data_hash, old.trained_at, old.artifact_path) then
      raise exception
        'Taslak dışındaki model sürümünün tanım alanları değiştirilemez; yeni sürüm oluşturun.'
        using errcode = '55000';
    end if;

    if new.status = 'draft' then
      raise exception 'Taslak dışına çıkan model sürümü tekrar taslağa alınamaz.'
        using errcode = '55000';
    end if;
  end if;

  if new.status = 'active' and old.status <> 'active' then
    new.activated_at := now();
    new.retired_at   := null;
  end if;
  if new.status = 'retired' and old.status <> 'retired' then
    new.retired_at := now();
    new.is_default := false;
  end if;
  return new;
end;
$$;

create trigger trg_10_model_versions_guard
  before update on public.model_versions
  for each row execute function public.trg_model_versions_guard();
create trigger trg_30_model_versions_set_created_by
  before insert or update on public.model_versions
  for each row execute function public.trg_set_created_by();
create trigger trg_90_model_versions_set_updated_at
  before update on public.model_versions
  for each row execute function public.trg_set_updated_at();

-- --------------------------------------------------------- model_metrics ----
-- Metrikler jsonb yerine satır olarak: sürümler / bölgeler arası karşılaştırma
-- ve sorgu kolay olur. segment: 'all', 'province:34', 'district:1234' ...
create table public.model_metrics (
  id                bigint generated always as identity primary key,
  model_version_id  uuid not null references public.model_versions (id) on delete cascade,
  data_split        text not null,
  metric            text not null,                 -- mae, mape, rmse, r2 ...
  value             double precision not null,
  n_samples         integer,
  segment           text not null default 'all',
  created_at        timestamptz not null default now(),

  constraint model_metrics_split_chk   check (data_split in ('train', 'validation', 'test', 'cv', 'backtest')),
  constraint model_metrics_metric_chk  check (metric ~ '^[a-z][a-z0-9_]*$'),
  constraint model_metrics_samples_chk check (n_samples is null or n_samples > 0),
  constraint model_metrics_unique_key  unique (model_version_id, data_split, metric, segment)
);
alter table public.model_metrics enable row level security;

-- ----------------------------------------------------------- predictions ----
create table public.predictions (
  id                uuid primary key default gen_random_uuid(),
  model_version_id  uuid not null references public.model_versions (id) on delete restrict,

  -- Bağlam (kaynak silinirse tahmin kaydı kalır; girdi snapshot'ta saklıdır)
  property_id       uuid references public.properties (id) on delete set null,
  listing_id        uuid references public.listings (id)   on delete set null,
  requested_by      uuid references public.profiles (id)   on delete set null,
  channel           text not null default 'api',

  -- Tahmin anındaki girdi (konum kimlikleri + özellikler + doldurulmuş hâlleri)
  input_snapshot    jsonb  not null,
  missing_fields    text[] not null default '{}',          -- girdide eksik olanlar
  imputed_fields    text[] not null default '{}',          -- model tarafından doldurulanlar
  warnings          text[] not null default '{}',          -- ör. low_completeness, extrapolation

  -- Çıktı
  predicted_price   numeric(14,2) not null,
  price_lower       numeric(14,2),
  price_upper       numeric(14,2),
  confidence_level  numeric(4,3),                          -- ör. 0.950
  baseline_price    numeric(14,2),                         -- katkı hesabının başlangıç değeri
  currency          text not null default 'TRY',
  latency_ms        integer,
  created_at        timestamptz not null default now(),

  constraint predictions_channel_chk
    check (channel in ('advisor_ui', 'homeowner_ui', 'api', 'batch')),
  constraint predictions_snapshot_object_chk
    check (jsonb_typeof(input_snapshot) = 'object'),
  constraint predictions_price_chk
    check (predicted_price > 0 and predicted_price < 10000000000),
  constraint predictions_currency_chk
    check (currency = 'TRY'),
  constraint predictions_confidence_chk
    check (confidence_level is null or (confidence_level > 0 and confidence_level < 1)),
  constraint predictions_bounds_chk
    check ((price_lower is null or price_lower <= predicted_price)
       and (price_upper is null or price_upper >= predicted_price)
       and (price_lower is null or price_upper is null or price_lower <= price_upper)),
  constraint predictions_interval_needs_level_chk
    check ((price_lower is null and price_upper is null) or confidence_level is not null),
  constraint predictions_latency_chk
    check (latency_ms is null or latency_ms >= 0)
);

comment on table public.predictions is
  'Değişmez tahmin geçmişi. Yazım yalnızca service_role ile yapılır.';

alter table public.predictions enable row level security;

create index predictions_model_created_idx on public.predictions (model_version_id, created_at desc);
create index predictions_property_idx      on public.predictions (property_id)  where property_id  is not null;
create index predictions_listing_idx       on public.predictions (listing_id)   where listing_id   is not null;
create index predictions_requested_by_idx  on public.predictions (requested_by, created_at desc)
  where requested_by is not null;
create index predictions_created_brin      on public.predictions using brin (created_at);

-- Değişmezlik: çekirdek alanlar güncellenemez. property_id / listing_id /
-- requested_by yalnızca FK "on delete set null" eylemi için serbesttir.
create or replace function public.trg_predictions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.model_version_id, new.channel, new.input_snapshot,
      new.missing_fields, new.imputed_fields, new.warnings,
      new.predicted_price, new.price_lower, new.price_upper, new.confidence_level,
      new.baseline_price, new.currency, new.latency_ms, new.created_at)
     is distinct from
     (old.id, old.model_version_id, old.channel, old.input_snapshot,
      old.missing_fields, old.imputed_fields, old.warnings,
      old.predicted_price, old.price_lower, old.price_upper, old.confidence_level,
      old.baseline_price, old.currency, old.latency_ms, old.created_at) then
    raise exception 'Tahmin kayıtları değiştirilemez (append-only).'
      using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger trg_10_predictions_guard
  before update on public.predictions
  for each row execute function public.trg_predictions_guard();

-- ------------------------------------------------- prediction_contributions --
-- Tahminin hangi özelliklere dayandığı. contribution: modelin hedef uzayında
-- (log-fiyat modelinde log birimi); contribution_try: TRY'ye çevrilmiş karşılığı.
create table public.prediction_contributions (
  id                 bigint generated always as identity primary key,
  prediction_id      uuid not null references public.predictions (id) on delete cascade,
  feature_name       text not null,
  feature_value_text text,
  feature_value_num  numeric,
  is_imputed         boolean not null default false,
  contribution       numeric not null,
  contribution_try   numeric(14,2),

  constraint prediction_contributions_feature_chk check (btrim(feature_name) <> ''),
  constraint prediction_contributions_unique_key  unique (prediction_id, feature_name)
);
alter table public.prediction_contributions enable row level security;

-- ------------------------------------------------- Model aktifleştirme -------
-- SECURITY INVOKER: yetki RLS ile belirlenir (yalnızca yönetici güncelleyebilir).
-- Aynı ilan türündeki mevcut varsayılan model 'retired' olur (kayıt silinmez);
-- geri alma (rollback) = eski sürümü bu fonksiyonla yeniden aktifleştirmek.
create or replace function public.activate_model_version(p_model_version_id uuid)
returns public.model_versions
language plpgsql
set search_path = ''
as $$
declare
  v_model public.model_versions;
begin
  select * into v_model
  from public.model_versions
  where id = p_model_version_id
  for update;

  if not found then
    raise exception 'Model sürümü bulunamadı veya bu işlem için yetkiniz yok: %', p_model_version_id
      using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.model_metrics mm
    where mm.model_version_id = v_model.id
      and mm.data_split in ('validation', 'test', 'cv', 'backtest')
  ) then
    raise exception 'Aktifleştirmeden önce en az bir doğrulama/test metriği kaydedilmelidir.'
      using errcode = '55000';
  end if;

  update public.model_versions
     set status = 'retired'
   where listing_type = v_model.listing_type
     and is_default
     and id <> v_model.id;

  update public.model_versions
     set status = 'active', is_default = true
   where id = v_model.id
  returning * into v_model;

  return v_model;
end;
$$;

revoke all on function public.activate_model_version(uuid) from public, anon;
grant execute on function public.activate_model_version(uuid) to authenticated, service_role;
