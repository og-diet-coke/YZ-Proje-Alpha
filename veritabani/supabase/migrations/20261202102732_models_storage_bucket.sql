-- ============================================================================
-- 10 | Model dosyaları için özel Storage kovası (Hesaplayıcı isteği)
--
-- * Özel kova (public = false); yalnızca JSON, en çok 5 MB (model dosyası ~10 KB düzeyinde).
-- * storage.objects üzerinde RLS açıktır ve BU kova için politika TANIMLANMAZ:
--   anon/authenticated ne okuyabilir ne yazabilir; yalnızca service_role (RLS'i atlar) erişir.
-- * Sıra: model JSON'u yüklenir -> artifact_path taslak model_versions kaydına yazılır
--   (taslak dışında değişmez) -> metrikler -> activate_model_version().
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('models', 'models', false, 5242880, array['application/json'])
on conflict (id) do nothing;
