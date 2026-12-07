-- BabyCare — Migração 0010: Habilitar Realtime para sincronização entre dispositivos
-- e função segura (SECURITY INVOKER) para exclusão lógica de fotos privadas.

-- 1. Adicionar tabelas essenciais à publicação supabase_realtime (de forma idempotente)
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['baby_events', 'sleep_sessions', 'event_photos', 'babies'] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END;
$$;

-- 2. Exclusão lógica de foto privada sob 100% de RLS
CREATE OR REPLACE FUNCTION public.soft_delete_event_photo(p_photo_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.event_photos
  SET deleted_at = now()
  WHERE id = p_photo_id
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated = 0 THEN
    RAISE EXCEPTION 'Foto não encontrada ou sem permissão para remover.' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_event_photo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.soft_delete_event_photo(uuid) TO authenticated;
