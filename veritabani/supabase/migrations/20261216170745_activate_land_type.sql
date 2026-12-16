-- Arsa türünü kullanıcılara aç.
-- 20261216170109_land_property_type.sql türü kapalı (is_active=false) eklemişti;
-- web'in arsa formu (commit 4364a13) Vercel'de yayına çıktıktan sonra açıldı.
-- Not: web tür listesini sunucu örneği başına en fazla 1 saat önbellekte tutar.
update public.property_types set is_active = true where code = 'land';
