-- ============================================================================
-- 03 | Konum hiyerarşisi: il → ilçe → mahalle → sokak
--
-- Tasarım kararları:
--  * Her seviye ayrı tablo; üst seviye FK ile zorunlu (normalizasyon + bütünlük).
--  * name_normalized: tr_normalize(name) ile üretilen (generated) sütun; arama ve
--    tekrar önleme bunun üzerinden yapılır.
--  * official_code: resmi adres kodu (UAVT/AKS) için ayrılmış, NULL olabilir.
--    İleride resmi veriyle eşleştirme / toplu yükleme için kullanılır.
--  * (id, üst_id) UNIQUE kısıtları: alt tabloların BİLEŞİK FK ile hiyerarşi
--    tutarlılığını (ör. mahalle gerçekten o ilçeye ait mi) veri tabanı düzeyinde
--    garanti etmesini sağlar.
--  * Köy/belde ayrımı yok: 6360 sayılı Kanun sonrası bunlar mahalle statüsündedir.
-- ============================================================================

-- ---------------------------------------------------------------- provinces --
create table public.provinces (
  id               smallint generated always as identity primary key,
  plate_code       smallint not null,
  name             text     not null,
  name_normalized  text generated always as (public.tr_normalize(name)) stored,
  official_code    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint provinces_plate_code_key        unique (plate_code),
  constraint provinces_name_normalized_key   unique (name_normalized),
  constraint provinces_plate_code_range_chk  check (plate_code between 1 and 99),
  constraint provinces_name_not_blank_chk    check (btrim(name) <> '')
);
create unique index provinces_official_code_key
  on public.provinces (official_code) where official_code is not null;

-- ---------------------------------------------------------------- districts --
create table public.districts (
  id               integer generated always as identity primary key,
  province_id      smallint not null references public.provinces (id) on delete restrict,
  name             text     not null,
  name_normalized  text generated always as (public.tr_normalize(name)) stored,
  official_code    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint districts_id_province_key       unique (id, province_id),          -- bileşik FK hedefi
  constraint districts_province_name_key     unique (province_id, name_normalized),
  constraint districts_name_not_blank_chk    check (btrim(name) <> '')
);
create unique index districts_official_code_key
  on public.districts (official_code) where official_code is not null;

-- ------------------------------------------------------------ neighborhoods --
create table public.neighborhoods (
  id               integer generated always as identity primary key,
  district_id      integer not null references public.districts (id) on delete restrict,
  name             text    not null,
  name_normalized  text generated always as (public.tr_normalize(name)) stored,
  official_code    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint neighborhoods_id_district_key     unique (id, district_id),        -- bileşik FK hedefi
  constraint neighborhoods_district_name_key   unique (district_id, name_normalized),
  constraint neighborhoods_name_not_blank_chk  check (btrim(name) <> '')
);
create unique index neighborhoods_official_code_key
  on public.neighborhoods (official_code) where official_code is not null;
create index neighborhoods_name_trgm_idx
  on public.neighborhoods using gin (name_normalized extensions.gin_trgm_ops);

-- ------------------------------------------------------------------ streets --
-- Ad, türüyle birlikte tam yazılır ("Bahariye Caddesi"); ayrı tür sütunu YAGNI
-- gereği yok, gerekirse sonradan eklenir.
-- Aynı mahallede aynı adlı iki sokak resmi veride nadiren bulunabilir; bu durumda
-- streets_neighborhood_name_key gevşetilip official_code ile ayrıştırılabilir.
create table public.streets (
  id               integer generated always as identity primary key,
  neighborhood_id  integer not null references public.neighborhoods (id) on delete restrict,
  name             text    not null,
  name_normalized  text generated always as (public.tr_normalize(name)) stored,
  official_code    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint streets_id_neighborhood_key       unique (id, neighborhood_id),    -- bileşik FK hedefi
  constraint streets_neighborhood_name_key     unique (neighborhood_id, name_normalized),
  constraint streets_name_not_blank_chk        check (btrim(name) <> '')
);
create unique index streets_official_code_key
  on public.streets (official_code) where official_code is not null;
create index streets_name_trgm_idx
  on public.streets using gin (name_normalized extensions.gin_trgm_ops);

-- ----------------------------------------------------- RLS + updated_at -----
alter table public.provinces      enable row level security;
alter table public.districts      enable row level security;
alter table public.neighborhoods  enable row level security;
alter table public.streets        enable row level security;

create trigger trg_90_provinces_set_updated_at     before update on public.provinces
  for each row execute function public.trg_set_updated_at();
create trigger trg_90_districts_set_updated_at     before update on public.districts
  for each row execute function public.trg_set_updated_at();
create trigger trg_90_neighborhoods_set_updated_at before update on public.neighborhoods
  for each row execute function public.trg_set_updated_at();
create trigger trg_90_streets_set_updated_at       before update on public.streets
  for each row execute function public.trg_set_updated_at();

-- ------------------------------------------------- Arayüz için düz görünüm ---
-- Mahalle seçici / typeahead: "Caferağa Mah., Kadıköy / İstanbul"
create or replace view public.v_neighborhoods_full
with (security_invoker = true) as
select
  n.id            as neighborhood_id,
  n.name          as neighborhood_name,
  n.name_normalized as neighborhood_name_normalized,
  d.id            as district_id,
  d.name          as district_name,
  p.id            as province_id,
  p.name          as province_name,
  p.plate_code,
  n.name || ', ' || d.name || ' / ' || p.name as display_name
from public.neighborhoods n
join public.districts d on d.id = n.district_id
join public.provinces p on p.id = d.province_id;

-- ------------------------------------------------ Referans verisi: 81 il -----
-- Kararlı ve kamuya açık veri olduğu için migration içinde yüklenir (idempotent).
-- İlçe/mahalle/sokak verisi büyüktür: resmi kaynaktan (UAVT/AKS) staging
-- tablosu üzerinden toplu yüklenmelidir (bkz. 06_imports_views_analytics).
insert into public.provinces (plate_code, name) values
  (1,'Adana'),(2,'Adıyaman'),(3,'Afyonkarahisar'),(4,'Ağrı'),(5,'Amasya'),
  (6,'Ankara'),(7,'Antalya'),(8,'Artvin'),(9,'Aydın'),(10,'Balıkesir'),
  (11,'Bilecik'),(12,'Bingöl'),(13,'Bitlis'),(14,'Bolu'),(15,'Burdur'),
  (16,'Bursa'),(17,'Çanakkale'),(18,'Çankırı'),(19,'Çorum'),(20,'Denizli'),
  (21,'Diyarbakır'),(22,'Edirne'),(23,'Elazığ'),(24,'Erzincan'),(25,'Erzurum'),
  (26,'Eskişehir'),(27,'Gaziantep'),(28,'Giresun'),(29,'Gümüşhane'),(30,'Hakkâri'),
  (31,'Hatay'),(32,'Isparta'),(33,'Mersin'),(34,'İstanbul'),(35,'İzmir'),
  (36,'Kars'),(37,'Kastamonu'),(38,'Kayseri'),(39,'Kırklareli'),(40,'Kırşehir'),
  (41,'Kocaeli'),(42,'Konya'),(43,'Kütahya'),(44,'Malatya'),(45,'Manisa'),
  (46,'Kahramanmaraş'),(47,'Mardin'),(48,'Muğla'),(49,'Muş'),(50,'Nevşehir'),
  (51,'Niğde'),(52,'Ordu'),(53,'Rize'),(54,'Sakarya'),(55,'Samsun'),
  (56,'Siirt'),(57,'Sinop'),(58,'Sivas'),(59,'Tekirdağ'),(60,'Tokat'),
  (61,'Trabzon'),(62,'Tunceli'),(63,'Şanlıurfa'),(64,'Uşak'),(65,'Van'),
  (66,'Yozgat'),(67,'Zonguldak'),(68,'Aksaray'),(69,'Bayburt'),(70,'Karaman'),
  (71,'Kırıkkale'),(72,'Batman'),(73,'Şırnak'),(74,'Bartın'),(75,'Ardahan'),
  (76,'Iğdır'),(77,'Yalova'),(78,'Karabük'),(79,'Kilis'),(80,'Osmaniye'),
  (81,'Düzce')
on conflict (plate_code) do nothing;
