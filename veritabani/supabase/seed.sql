-- ============================================================================
-- supabase/seed.sql | YALNIZCA GELİŞTİRME / TEST (supabase db reset ile yüklenir)
-- Aşağıdaki fiyatlar ve alanlar UYDURMA örnek veridir; gerçek piyasa verisi
-- değildir ve eğitim/üretim ortamına taşınmamalıdır.
-- ============================================================================

-- Örnek konumlar (gerçek yer adları, örnek hiyerarşi)
insert into public.districts (province_id, name)
select p.id, v.name
from public.provinces p
join (values (34, 'Kadıköy'), (6, 'Çankaya')) as v(plate, name) on v.plate = p.plate_code
on conflict (province_id, name_normalized) do nothing;

insert into public.neighborhoods (district_id, name)
select d.id, v.name
from public.districts d
join (values ('kadikoy', 'Caferağa Mahallesi'), ('kadikoy', 'Fenerbahçe Mahallesi'),
             ('cankaya', 'Kızılay Mahallesi')) as v(district_key, name)
  on v.district_key = d.name_normalized
on conflict (district_id, name_normalized) do nothing;

insert into public.streets (neighborhood_id, name)
select n.id, v.name
from public.neighborhoods n
join (values ('caferaga mahallesi', 'Moda Caddesi'), ('caferaga mahallesi', 'Bahariye Caddesi'))
  as v(neighborhood_key, name) on v.neighborhood_key = n.name_normalized
on conflict (neighborhood_id, name_normalized) do nothing;

-- Taşınmazlar: sokak/yaş/kat eksik olan kayıtlar eksik veri temsilini gösterir.
-- Konum yalnızca street_id veya neighborhood_id ile verilir; il/ilçe türetilir.
with nb as (select id, name_normalized from public.neighborhoods),
     st as (select id, name_normalized from public.streets)
insert into public.properties
  (neighborhood_id, street_id, property_type_code, gross_area_m2, net_area_m2,
   building_age, floor, building_total_floors)
values
  ((select id from nb where name_normalized = 'caferaga mahallesi'),
   (select id from st where name_normalized = 'moda caddesi'),
   'apartment', 120.00, 100.00, 12, 3, 6),
  ((select id from nb where name_normalized = 'caferaga mahallesi'),
   null, 'apartment', 95.00, 80.00, null, 1, 5),                 -- sokak, yaş eksik
  ((select id from nb where name_normalized = 'fenerbahce mahallesi'),
   null, 'villa', 320.00, 280.00, 8, null, 3),                   -- villa: kat "uygulanamaz"
  ((select id from nb where name_normalized = 'kizilay mahallesi'),
   null, 'apartment', 140.00, 60.00, 25, 7, 6);                  -- net/brüt düşük + kat>toplam → bayrak

-- İlanlar (fiyatlar örnek). Eşleştirme brüt alan üzerinden yapılır.
insert into public.listings (property_id, listing_type, status, price, source)
select p.id, 'sale', 'active', v.price, 'manual'
from public.properties p
join (values (120.00, 14500000.00), (95.00, 9800000.00),
             (320.00, 52000000.00), (140.00, 7200000.00)) as v(gross, price)
  on v.gross = p.gross_area_m2;

-- Örnek model sürümü (taslak) + doğrulama metriği
insert into public.model_versions
  (name, version, algorithm, target_transform, feature_spec, hyperparameters, notes)
values
  ('linear_log_price', '0.1.0', 'linear_regression', 'log',
   '{"features": ["gross_area_m2", "net_area_m2", "building_age", "floor"],
     "location_encoding": "neighborhood_target_mean"}'::jsonb,
   '{}'::jsonb,
   'ÖRNEK taslak kayıt')
on conflict (name, version) do nothing;

insert into public.model_metrics (model_version_id, data_split, metric, value, n_samples)
select mv.id, 'validation', m.metric, m.value, 4
from public.model_versions mv
cross join (values ('mae', 1200000.0::double precision), ('r2', 0.80::double precision)) as m(metric, value)
where mv.name = 'linear_log_price' and mv.version = '0.1.0'
on conflict (model_version_id, data_split, metric, segment) do nothing;
