-- BabyCare — Migração 0009: Expansão aditiva de perfis, bebês e RPCs atômicas (SECURITY INVOKER)
-- para Alimentação, Fraldas, Banho, Medicamentos, Atividades e Saúde/Observações sob 100% de RLS.

-- ============================================================================
-- 1. Expansões aditivas de ENUMs e colunas opcionais (preservando dados existentes)
-- ============================================================================
ALTER TYPE public.feeding_type ADD VALUE IF NOT EXISTS 'baby_food';
ALTER TYPE public.feeding_type ADD VALUE IF NOT EXISTS 'fruit';
ALTER TYPE public.feeding_type ADD VALUE IF NOT EXISTS 'other';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text;

ALTER TABLE public.family_members
  ADD COLUMN IF NOT EXISTS relationship_label text;

ALTER TABLE public.babies
  ADD COLUMN IF NOT EXISTS sex text CHECK (sex IS NULL OR sex IN ('female', 'male', 'other', 'unspecified')),
  ADD COLUMN IF NOT EXISTS allergies text,
  ADD COLUMN IF NOT EXISTS health_notes text;

ALTER TABLE public.baby_events
  ADD COLUMN IF NOT EXISTS subtype text;

ALTER TABLE public.feeding_details
  ADD COLUMN IF NOT EXISTS food_description text;

ALTER TABLE public.health_note_details
  ADD COLUMN IF NOT EXISTS mood text CHECK (
    mood IS NULL OR mood IN ('tranquilo', 'alegre', 'sonolento', 'agitado', 'choroso', 'outro')
  );

-- Garantir consistência RLS: eventos de saúde E medicamentos respeitam canViewHealthNotes
DROP POLICY IF EXISTS events_select_authorized ON public.baby_events;
CREATE POLICY events_select_authorized ON public.baby_events
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      event_type NOT IN ('health_note', 'medication')
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  );

-- ============================================================================
-- 2. RPC atômica: Alimentação (SECURITY INVOKER -> 100% RLS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_feeding_event(
  p_family_id uuid,
  p_baby_id uuid,
  p_occurred_at timestamptz,
  p_feeding_type public.feeding_type,
  p_amount numeric DEFAULT NULL,
  p_unit public.feeding_unit DEFAULT NULL,
  p_breast_side public.breast_side DEFAULT NULL,
  p_left_duration_sec integer DEFAULT NULL,
  p_right_duration_sec integer DEFAULT NULL,
  p_acceptance public.feeding_acceptance DEFAULT NULL,
  p_food_description text DEFAULT NULL,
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

  IF p_amount IS NOT NULL AND p_unit IS NULL THEN
    RAISE EXCEPTION 'Informe a unidade da quantidade de alimentação.' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_existing_id
  FROM public.baby_events
  WHERE family_id = p_family_id AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.baby_events (
    family_id, baby_id, event_type, occurred_at, created_by, notes, idempotency_key
  ) VALUES (
    p_family_id, p_baby_id, 'feeding', p_occurred_at, auth.uid(),
    NULLIF(trim(COALESCE(p_notes, '')), ''), p_idempotency_key
  )
  RETURNING id INTO v_event_id;

  INSERT INTO public.feeding_details (
    event_id, family_id, baby_id, feeding_type, amount, unit,
    breast_side, left_duration_sec, right_duration_sec, acceptance, food_description
  ) VALUES (
    v_event_id, p_family_id, p_baby_id, p_feeding_type, p_amount, p_unit,
    p_breast_side, p_left_duration_sec, p_right_duration_sec, p_acceptance,
    NULLIF(trim(COALESCE(p_food_description, '')), '')
  );

  RETURN v_event_id;
END;
$$;

-- ============================================================================
-- 3. RPC atômica: Fralda (SECURITY INVOKER -> 100% RLS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_diaper_event(
  p_family_id uuid,
  p_baby_id uuid,
  p_occurred_at timestamptz,
  p_diaper_kind public.diaper_kind,
  p_consistency text DEFAULT NULL,
  p_color text DEFAULT NULL,
  p_rash_observed boolean DEFAULT false,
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

  SELECT id INTO v_existing_id
  FROM public.baby_events
  WHERE family_id = p_family_id AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.baby_events (
    family_id, baby_id, event_type, occurred_at, created_by, notes, idempotency_key
  ) VALUES (
    p_family_id, p_baby_id, 'diaper', p_occurred_at, auth.uid(),
    NULLIF(trim(COALESCE(p_notes, '')), ''), p_idempotency_key
  )
  RETURNING id INTO v_event_id;

  INSERT INTO public.diaper_details (
    event_id, family_id, baby_id, diaper_kind, consistency, color, rash_observed
  ) VALUES (
    v_event_id, p_family_id, p_baby_id, p_diaper_kind,
    NULLIF(trim(COALESCE(p_consistency, '')), ''),
    NULLIF(trim(COALESCE(p_color, '')), ''),
    COALESCE(p_rash_observed, false)
  );

  RETURN v_event_id;
END;
$$;

-- ============================================================================
-- 4. RPC atômica: Medicamento (apenas registro dos responsáveis, sem prescrição)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_medication_event(
  p_family_id uuid,
  p_baby_id uuid,
  p_occurred_at timestamptz,
  p_medication_name text,
  p_dose_value numeric DEFAULT NULL,
  p_dose_unit text DEFAULT NULL,
  p_scheduled_at timestamptz DEFAULT NULL,
  p_administered_at timestamptz DEFAULT NULL,
  p_guidance_note text DEFAULT NULL,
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

  IF char_length(trim(COALESCE(p_medication_name, ''))) < 1 THEN
    RAISE EXCEPTION 'Informe o nome do medicamento.' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_existing_id
  FROM public.baby_events
  WHERE family_id = p_family_id AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.baby_events (
    family_id, baby_id, event_type, occurred_at, created_by, notes, idempotency_key
  ) VALUES (
    p_family_id, p_baby_id, 'medication', p_occurred_at, auth.uid(),
    NULLIF(trim(COALESCE(p_notes, '')), ''), p_idempotency_key
  )
  RETURNING id INTO v_event_id;

  INSERT INTO public.medication_details (
    event_id, family_id, baby_id, medication_name, dose_value, dose_unit,
    scheduled_at, administered_at, administered_by, guidance_note
  ) VALUES (
    v_event_id, p_family_id, p_baby_id, trim(p_medication_name), p_dose_value,
    NULLIF(trim(COALESCE(p_dose_unit, '')), ''),
    p_scheduled_at, COALESCE(p_administered_at, p_occurred_at), auth.uid(),
    NULLIF(trim(COALESCE(p_guidance_note, '')), '')
  );

  RETURN v_event_id;
END;
$$;

-- ============================================================================
-- 5. RPC atômica: Saúde / Observação (sem diagnóstico médico)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_health_note_event(
  p_family_id uuid,
  p_baby_id uuid,
  p_occurred_at timestamptz,
  p_temperature_celsius numeric DEFAULT NULL,
  p_symptoms text[] DEFAULT '{}'::text[],
  p_mood text DEFAULT NULL,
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

  SELECT id INTO v_existing_id
  FROM public.baby_events
  WHERE family_id = p_family_id AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.baby_events (
    family_id, baby_id, event_type, occurred_at, created_by, notes, idempotency_key
  ) VALUES (
    p_family_id, p_baby_id, 'health_note', p_occurred_at, auth.uid(),
    NULLIF(trim(COALESCE(p_notes, '')), ''), p_idempotency_key
  )
  RETURNING id INTO v_event_id;

  INSERT INTO public.health_note_details (
    event_id, family_id, baby_id, temperature_celsius, symptoms, mood
  ) VALUES (
    v_event_id, p_family_id, p_baby_id, p_temperature_celsius,
    COALESCE(p_symptoms, '{}'::text[]),
    NULLIF(trim(COALESCE(p_mood, '')), '')
  );

  RETURN v_event_id;
END;
$$;

-- ============================================================================
-- 6. RPC atômica: Banho e Atividades / Passeios
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_simple_event(
  p_family_id uuid,
  p_baby_id uuid,
  p_event_type public.event_type,
  p_occurred_at timestamptz,
  p_subtype text DEFAULT NULL,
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

  IF p_event_type NOT IN ('bath', 'activity') THEN
    RAISE EXCEPTION 'Tipo de evento simples inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_existing_id
  FROM public.baby_events
  WHERE family_id = p_family_id AND idempotency_key = p_idempotency_key
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.baby_events (
    family_id, baby_id, event_type, occurred_at, created_by, subtype, notes, idempotency_key
  ) VALUES (
    p_family_id, p_baby_id, p_event_type, p_occurred_at, auth.uid(),
    NULLIF(trim(COALESCE(p_subtype, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    p_idempotency_key
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$$;

-- Permissões explícitas de execução
REVOKE ALL ON FUNCTION public.record_feeding_event(uuid, uuid, timestamptz, public.feeding_type, numeric, public.feeding_unit, public.breast_side, integer, integer, public.feeding_acceptance, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_feeding_event(uuid, uuid, timestamptz, public.feeding_type, numeric, public.feeding_unit, public.breast_side, integer, integer, public.feeding_acceptance, text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.record_diaper_event(uuid, uuid, timestamptz, public.diaper_kind, text, text, boolean, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_diaper_event(uuid, uuid, timestamptz, public.diaper_kind, text, text, boolean, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.record_medication_event(uuid, uuid, timestamptz, text, numeric, text, timestamptz, timestamptz, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_medication_event(uuid, uuid, timestamptz, text, numeric, text, timestamptz, timestamptz, text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.record_health_note_event(uuid, uuid, timestamptz, numeric, text[], text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_health_note_event(uuid, uuid, timestamptz, numeric, text[], text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.record_simple_event(uuid, uuid, public.event_type, timestamptz, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_simple_event(uuid, uuid, public.event_type, timestamptz, text, text, uuid) TO authenticated;
