-- ============================================================================
-- properties: konum kilidi, gerçekçi alan/yaş sınırları, isteğe bağlı sokak adı
-- ----------------------------------------------------------------------------
-- İstek: kullanıcı + test eden arkadaşların geri bildirimi (2026-12-16):
--   * 1 m²'lik daire ve 250 yaşında bina girilebildi → gerçekçi alt/üst sınır.
--   * Kayıtlı taşınmazın il/ilçe/mahallesi değiştirilebildi → adres değişirse artık başka bir
--     taşınmazdır (eski öneriler eski adrese aittir) → konum kayıttan sonra DEĞİŞMEZ.
--   * Sokak bilgisi istendi (modele girmese de) → serbest metin sütun.
--
-- Sınırlar (Web tasinmaz-sema.ts ve Hesaplayıcı ile aynı; değiştirirken üçünü birlikte değiştir):
--   brüt alan ≥ 25 m², net alan ≥ 20 m²  (varsayıldı: imar mevzuatı konutta en az oda + mutfak/pişirme
--     yeri + banyo + WC ister; piyasadaki en küçük stüdyolar ~25 m² brüt — kullanıcı önerisi "en az 25-30")
--   bina yaşı ≤ 100; tarihi konut stoku olan illerde ≤ 150  (varsayıldı)
--     34 İstanbul, 35 İzmir, 16 Bursa, 22 Edirne, 47 Mardin, 78 Karabük (Safranbolu), 7 Antalya (Kaleiçi)
--
-- Var olan satırlar: sınırlar yalnızca EKLEMEDE ya da ilgili değer DEĞİŞTİĞİNDE denetlenir →
-- bugün sınır dışında kalan kayıtlar (2 adet) silinmez; sahibi düzenlerken düzeltmek zorunda kalır.
-- Eski sert CHECK'ler (properties_*_chk) olduğu gibi kalır (fiziksel imkânsızlık sınırı).
-- ============================================================================

alter table public.properties
  add column street_name text;

alter table public.properties
  add constraint properties_street_name_chk
  check (street_name is null or (btrim(street_name) <> '' and char_length(street_name) <= 100));

comment on column public.properties.street_name is
  'Kullanıcının yazdığı sokak/cadde adı (isteğe bağlı, ≤100). Adresin parçası → kişisel veri sayılabilir; model eğitimine ve Hesaplayıcı girdisine girmez. Resmî sokak eşlemesi ileride street_id ile.';

create or replace function public.trg_properties_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_yas_siniri smallint;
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

  return new;
end;
$$;

comment on function public.trg_properties_guard() is
  'Konum kilidi (UPDATE) + alan alt sınırı + ile göre bina yaşı üst sınırı. trg_20 (yaşı yapım yılından türetir) sonrası çalışır.';

-- 25: trg_10 (konumu mahalleden türetir) ve trg_20 (yaşı türetir) SONRA çalışsın.
create trigger trg_25_properties_guard
  before insert or update on public.properties
  for each row execute function public.trg_properties_guard();
