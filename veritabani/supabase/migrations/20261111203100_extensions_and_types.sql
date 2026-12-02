-- ============================================================================
-- 01 | Eklentiler, ortak tipler ve yardımcı fonksiyonlar
-- Rol: Veri tabanı geliştiricisi
--
-- Not: Tüm fonksiyonlarda `set search_path = ''` kullanılır (Supabase güvenlik
-- önerisi); bu yüzden gövdelerde nesneler şema adıyla (public.*, auth.*) anılır.
-- ============================================================================

create schema if not exists extensions;

-- Mahalle / sokak adlarında bulanık (typeahead) arama için trigram indeksi.
create extension if not exists pg_trgm with schema extensions;

-- ----------------------------------------------------------------------------
-- Enum tipleri
-- Küçük ve kararlı kümeler için enum; değişme ihtimali yüksek kümeler için
-- referans tablosu kullanılır (bkz. property_types).
-- Yeni değer eklemek: ALTER TYPE ... ADD VALUE (geri alınamaz, dikkatli kullan).
-- ----------------------------------------------------------------------------
create type public.app_role       as enum ('homeowner', 'advisor', 'admin');
create type public.listing_type   as enum ('sale', 'rent');
create type public.listing_status as enum (
  'draft',      -- taslak
  'active',     -- yayında
  'reserved',   -- opsiyonlu / rezerve
  'completed',  -- satıldı / kiralandı
  'withdrawn',  -- yayından çekildi
  'expired'     -- süresi doldu
);
create type public.model_status   as enum ('draft', 'staging', 'active', 'retired');

-- ----------------------------------------------------------------------------
-- tr_normalize(): Türkçe karakterleri ASCII'ye indirger, küçük harfe çevirir,
-- boşlukları sadeleştirir. "İSTANBUL", "Istanbul" ve "istanbul" aynı anahtara
-- düşer. name_normalized (üretilmiş sütun) ve arama sorguları bunu kullanır.
--
-- IMMUTABLE olduğu için indekslenebilir / generated column'da kullanılabilir.
-- UYARI: Fonksiyonun davranışı değişirse generated sütunlar otomatik yeniden
-- hesaplanmaz; tabloyu yeniden yazan bir migration gerekir.
-- ----------------------------------------------------------------------------
create or replace function public.tr_normalize(p_text text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      lower(
        translate(
          p_text,
          -- Kaynak: Türkçe harfler + birleşik (decomposed) aksan işaretleri
          'İIıŞşĞğÜüÖöÇçÂâÎîÛû' || chr(775) || chr(807) || chr(774) || chr(776) || chr(770),
          -- Hedef: ASCII karşılıkları (aksan işaretleri hedefte olmadığı için silinir)
          'iiissgguuooccaaiiuu'
        )
      ),
      '\s+', ' ', 'g'
    )
  );
$$;

comment on function public.tr_normalize(text) is
  'Türkçe metni arama/eşleştirme için normalleştirir (İ/I/ı→i, ş→s, ğ→g, ü→u, ö→o, ç→c, â/î/û→a/i/u).';

-- ----------------------------------------------------------------------------
-- Ortak tetikleyici fonksiyonları
-- ----------------------------------------------------------------------------
create or replace function public.trg_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- created_by denetim alanı:
--  * INSERT: oturum açmış kullanıcı varsa istemcinin gönderdiği değer yok sayılır.
--  * UPDATE: değer değiştirilemez (yalnızca FK "on delete set null" ile NULL olabilir).
create or replace function public.trg_set_created_by()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if v_uid is not null then
      new.created_by := v_uid;
    end if;
  elsif new.created_by is not null then
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;
