-- BabyCare — Migração 0003: Bucket privado para fotos de crianças e políticas de Storage
-- Regra LGPD: nunca usar bucket público nem URLs públicas permanentes.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'baby-private-media',
  'baby-private-media',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Convenção obrigatória de caminho:
-- families/<family_id>/babies/<baby_id>/...
CREATE POLICY storage_baby_media_select ON storage.objects
  FOR SELECT USING (
    bucket_id = 'baby-private-media'
    AND (storage.foldername(name))[1] = 'families'
    AND (storage.foldername(name))[3] = 'babies'
    AND public.can_access_baby(
      ((storage.foldername(name))[2])::uuid,
      ((storage.foldername(name))[4])::uuid
    )
  );

CREATE POLICY storage_baby_media_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'baby-private-media'
    AND (storage.foldername(name))[1] = 'families'
    AND (storage.foldername(name))[3] = 'babies'
    AND public.can_access_baby(
      ((storage.foldername(name))[2])::uuid,
      ((storage.foldername(name))[4])::uuid
    )
    AND public.has_family_permission(
      ((storage.foldername(name))[2])::uuid,
      'canUploadPhotos'
    )
  );

CREATE POLICY storage_baby_media_delete_admin ON storage.objects
  FOR DELETE USING (
    bucket_id = 'baby-private-media'
    AND (storage.foldername(name))[1] = 'families'
    AND public.is_family_admin(((storage.foldername(name))[2])::uuid)
  );
