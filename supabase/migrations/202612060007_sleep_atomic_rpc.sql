-- BabyCare — Migração 0007: Funções atômicas (SECURITY INVOKER) para registro,
-- encerramento e exclusão lógica de sono sob 100% de proteção RLS.
-- Usar SECURITY INVOKER garante que todas as políticas RLS das tabelas continuem ativas.

-- ============================================================================
-- 1. Registrar sono (ao vivo ou retroativo) com transação atômica e idempotência
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_sleep_event(
  p_family_id uuid,
  p_baby_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz DEFAULT NULL,
  p_sleep_type public.sleep_type DEFAULT 'nap',
  p_location text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_idempotency_key uuid DEFAULT gen_random_uuid()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_existing_id uuid;
  v_event_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  IF p_ended_at IS NOT NULL AND p_ended_at < p_started_at THEN
    RAISE EXCEPTION 'O horário de término do sono não pode ser anterior ao início.' USING ERRCODE = '22023';
  END IF;

  -- Idempotência: se a mesma chave já foi sincronizada nesta família, retorna o mesmo evento
  SELECT id INTO v_existing_id
  FROM public.baby_events
  WHERE family_id = p_family_id
    AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.baby_events (
    family_id,
    baby_id,
    event_type,
    occurred_at,
    ended_at,
    created_by,
    notes,
    idempotency_key
  ) VALUES (
    p_family_id,
    p_baby_id,
    'sleep',
    p_started_at,
    p_ended_at,
    auth.uid(),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    p_idempotency_key
  )
  RETURNING id INTO v_event_id;

  INSERT INTO public.sleep_sessions (
    event_id,
    family_id,
    baby_id,
    started_at,
    ended_at,
    sleep_type,
    location,
    is_active
  ) VALUES (
    v_event_id,
    p_family_id,
    p_baby_id,
    p_started_at,
    p_ended_at,
    COALESCE(p_sleep_type, 'nap'),
    NULLIF(trim(COALESCE(p_location, '')), ''),
    true
  );

  RETURN v_event_id;
END;
$$;

-- ============================================================================
-- 2. Encerrar sono em andamento de forma atômica
-- ============================================================================
CREATE OR REPLACE FUNCTION public.finish_sleep_event(
  p_event_id uuid,
  p_ended_at timestamptz DEFAULT now(),
  p_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_started_at timestamptz;
  v_updated integer;
BEGIN
  SELECT started_at INTO v_started_at
  FROM public.sleep_sessions
  WHERE event_id = p_event_id
    AND is_active = true
    AND ended_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sono em andamento não encontrado ou sem permissão.' USING ERRCODE = 'P0002';
  END IF;

  IF p_ended_at < v_started_at THEN
    RAISE EXCEPTION 'O horário de término do sono não pode ser anterior ao início.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.baby_events
  SET
    ended_at = p_ended_at,
    notes = CASE
      WHEN p_notes IS NOT NULL THEN NULLIF(trim(p_notes), '')
      ELSE notes
    END,
    updated_by = auth.uid()
  WHERE id = p_event_id
    AND status = 'active';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated = 0 THEN
    RAISE EXCEPTION 'Sem permissão para encerrar este registro de sono.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.sleep_sessions
  SET ended_at = p_ended_at
  WHERE event_id = p_event_id;
END;
$$;

-- ============================================================================
-- 3. Exclusão lógica atômica (mantém auditoria e libera sono em aberto se aplicável)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.soft_delete_baby_event(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.baby_events
  SET
    status = 'deleted',
    deleted_at = now(),
    deleted_by = auth.uid(),
    updated_by = auth.uid()
  WHERE id = p_event_id
    AND status = 'active';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated = 0 THEN
    RAISE EXCEPTION 'Registro não encontrado ou sem permissão para excluir.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.sleep_sessions
  SET is_active = false
  WHERE event_id = p_event_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_sleep_event(uuid, uuid, timestamptz, timestamptz, public.sleep_type, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_sleep_event(uuid, uuid, timestamptz, timestamptz, public.sleep_type, text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.finish_sleep_event(uuid, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finish_sleep_event(uuid, timestamptz, text) TO authenticated;

REVOKE ALL ON FUNCTION public.soft_delete_baby_event(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.soft_delete_baby_event(uuid) TO authenticated;
