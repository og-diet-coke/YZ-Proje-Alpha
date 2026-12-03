-- YEREL deneme verisi (uydurma). İlçe/mahalle kimlikleri synthetic.py ile aynı (1–8 / 1–48).
insert into public.districts (id, province_id, name) overriding system value
  select d, case when d <= 4 then 1 else 2 end, 'Deneme İlçe ' || d from generate_series(1, 8) d;
insert into public.neighborhoods (id, district_id, name) overriding system value
  select n, (n - 1) / 6 + 1, 'Deneme Mahalle ' || n from generate_series(1, 48) n;
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'sahip@ornek.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'baskasi@ornek.test');
insert into public.properties (id, neighborhood_id, district_id, province_id, property_type_code,
                               gross_area_m2, net_area_m2, building_age, floor, owner_id, created_by)
  values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 14, 3, 1, 'apartment', 120, 104, 8, 4,
          'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
-- Supabase'in varsayılan tablo yetkilerinin RLS denemesi için gereken kısmı
grant usage on schema public, auth to authenticated;
grant select on public.predictions, public.prediction_contributions, public.profiles to authenticated;
