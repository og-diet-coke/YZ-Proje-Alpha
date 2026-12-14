-- ============================================================================
-- properties.title — kullanıcının taşınmazına verdiği isteğe bağlı ad
-- ----------------------------------------------------------------------------
-- İstek: web (kullanıcı geri bildirimi 2026-12-14) — "Daire · 100 m²" gibi kolay karışan
-- otomatik başlıklar yerine kullanıcı kendi adını verebilsin (ör. "Annemin evi").
--
-- Neden ayrı sütun (attributes jsonb değil): ad serbest metindir ve kişisel bilgi içerebilir;
-- attributes ileride modele özellik olarak taşınabilecek alanlar içindir → eğitim verisine
-- karışmasın. v_training_dataset ve Hesaplayıcı'nın taşınmaz okuması bu sütunu SEÇMEZ.
--
-- Yalnızca ekleme: NULL olabilen sütun + biçim kısıtı. Var olan satırlar değişmez.
-- Yetki: mevcut properties RLS politikaları (sahibi okur/günceller) aynen geçerli.
-- ============================================================================

alter table public.properties
  add column title text;

alter table public.properties
  add constraint properties_title_chk
  check (title is null or (btrim(title) <> '' and char_length(title) <= 80));

comment on column public.properties.title is
  'Kullanıcının verdiği isteğe bağlı ad (≤80 karakter). Kişisel bilgi içerebilir; model eğitimine girmez.';
