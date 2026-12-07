-- BabyCare — Migração 0008: Corrigir can_access_baby para suportar INSERT INTO babies ... RETURNING
-- sem violar snapshot STABLE, mantendo validação estrita de família/bebê nas FKs compostas e no Storage.

CREATE OR REPLACE FUNCTION public.can_access_baby(p_family_id uuid, p_baby_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.family_members fm
    WHERE fm.family_id = p_family_id
      AND fm.user_id = auth.uid()
      AND fm.status = 'active'
      AND (
        fm.role = 'admin'
        OR fm.all_babies_access = true
        OR EXISTS (
          SELECT 1
          FROM public.member_baby_access mba
          WHERE mba.family_member_id = fm.id
            AND mba.baby_id = p_baby_id
            AND mba.family_id = p_family_id
        )
      )
  );
$$;

-- Helper dedicado para Storage (onde não existe FK composta com babies)
CREATE OR REPLACE FUNCTION public.baby_exists_in_family(p_family_id uuid, p_baby_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.babies b
    WHERE b.id = p_baby_id
      AND b.family_id = p_family_id
  );
$$;

DROP POLICY IF EXISTS storage_baby_media_select ON storage.objects;
CREATE POLICY storage_baby_media_select ON storage.objects
  FOR SELECT USING (
    bucket_id = 'baby-private-media'
    AND (storage.foldername(name))[1] = 'families'
    AND (storage.foldername(name))[3] = 'babies'
    AND public.baby_exists_in_family(
      public.try_parse_uuid((storage.foldername(name))[2]),
      public.try_parse_uuid((storage.foldername(name))[4])
    )
    AND public.can_access_baby(
      public.try_parse_uuid((storage.foldername(name))[2]),
      public.try_parse_uuid((storage.foldername(name))[4])
    )
  );

DROP POLICY IF EXISTS storage_baby_media_insert ON storage.objects;
CREATE POLICY storage_baby_media_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'baby-private-media'
    AND (storage.foldername(name))[1] = 'families'
    AND (storage.foldername(name))[3] = 'babies'
    AND public.baby_exists_in_family(
      public.try_parse_uuid((storage.foldername(name))[2]),
      public.try_parse_uuid((storage.foldername(name))[4])
    )
    AND public.can_access_baby(
      public.try_parse_uuid((storage.foldername(name))[2]),
      public.try_parse_uuid((storage.foldername(name))[4])
    )
    AND public.has_family_permission(
      public.try_parse_uuid((storage.foldername(name))[2]),
      'canUploadPhotos'
    )
  );
