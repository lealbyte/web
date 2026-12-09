-- BabyCare — Migração 0017: Edição atômica de registros existentes, proteção contra concorrência,
-- preservação imutável do autor original, histórico de revisões e endurecimento de RLS.
-- 100% aditiva: preserva integralmente todos os registros existentes em produção e desenvolvimento.

-- ============================================================================
-- 1. Rastreio explícito do editor (updated_by) nas tabelas de Saúde
-- ============================================================================
ALTER TABLE public.baby_appointments
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

ALTER TABLE public.baby_vaccines
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

ALTER TABLE public.baby_growth_measurements
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

-- ============================================================================
-- 2. Proteção imutável de autoria original, criação, família e bebê em UPDATE
-- ============================================================================
CREATE OR REPLACE FUNCTION public.protect_immutable_record_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.family_id IS DISTINCT FROM OLD.family_id
     OR NEW.baby_id IS DISTINCT FROM OLD.baby_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key THEN
    RAISE EXCEPTION 'Não é permitido alterar família, bebê, autor original ou data de criação de um registro existente.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_baby_events_protect_immutable ON public.baby_events;
CREATE TRIGGER trg_baby_events_protect_immutable
  BEFORE UPDATE ON public.baby_events
  FOR EACH ROW EXECUTE FUNCTION public.protect_immutable_record_fields();

DROP TRIGGER IF EXISTS trg_baby_appointments_protect_immutable ON public.baby_appointments;
CREATE TRIGGER trg_baby_appointments_protect_immutable
  BEFORE UPDATE ON public.baby_appointments
  FOR EACH ROW EXECUTE FUNCTION public.protect_immutable_record_fields();

DROP TRIGGER IF EXISTS trg_baby_vaccines_protect_immutable ON public.baby_vaccines;
CREATE TRIGGER trg_baby_vaccines_protect_immutable
  BEFORE UPDATE ON public.baby_vaccines
  FOR EACH ROW EXECUTE FUNCTION public.protect_immutable_record_fields();

DROP TRIGGER IF EXISTS trg_baby_growth_protect_immutable ON public.baby_growth_measurements;
CREATE TRIGGER trg_baby_growth_protect_immutable
  BEFORE UPDATE ON public.baby_growth_measurements
  FOR EACH ROW EXECUTE FUNCTION public.protect_immutable_record_fields();

-- ============================================================================
-- 3. Endurecimento de RLS nas tabelas de eventos e detalhes por autoria + saúde
-- ============================================================================
CREATE OR REPLACE FUNCTION public.can_edit_baby_event_row(
  p_event_id uuid,
  p_family_id uuid,
  p_baby_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.baby_events be
    WHERE be.id = p_event_id
      AND be.family_id = p_family_id
      AND be.baby_id = p_baby_id
      AND public.can_access_baby(be.family_id, be.baby_id)
      AND (
        be.event_type NOT IN ('health_note', 'medication')
        OR public.has_family_permission(be.family_id, 'canViewHealthNotes')
      )
      AND (
        public.has_family_permission(be.family_id, 'canEditAnyEvent')
        OR (
          be.created_by = auth.uid()
          AND public.has_family_permission(be.family_id, 'canEditOwnEvents')
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_edit_baby_event_row(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_edit_baby_event_row(uuid, uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS events_update_authorized ON public.baby_events;
CREATE POLICY events_update_authorized ON public.baby_events
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      event_type NOT IN ('health_note', 'medication')
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR (
        created_by = auth.uid()
        AND public.has_family_permission(family_id, 'canEditOwnEvents')
      )
    )
  )
  WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND (
      event_type NOT IN ('health_note', 'medication')
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR (
        created_by = auth.uid()
        AND public.has_family_permission(family_id, 'canEditOwnEvents')
      )
    )
  );

DROP POLICY IF EXISTS sleep_update ON public.sleep_sessions;
CREATE POLICY sleep_update ON public.sleep_sessions
  FOR UPDATE USING (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  )
  WITH CHECK (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  );

DROP POLICY IF EXISTS feeding_update ON public.feeding_details;
CREATE POLICY feeding_update ON public.feeding_details
  FOR UPDATE USING (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  )
  WITH CHECK (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  );

DROP POLICY IF EXISTS diaper_update ON public.diaper_details;
CREATE POLICY diaper_update ON public.diaper_details
  FOR UPDATE USING (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  )
  WITH CHECK (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  );

DROP POLICY IF EXISTS medication_update ON public.medication_details;
CREATE POLICY medication_update ON public.medication_details
  FOR UPDATE USING (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  )
  WITH CHECK (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  );

DROP POLICY IF EXISTS health_update ON public.health_note_details;
CREATE POLICY health_update ON public.health_note_details
  FOR UPDATE USING (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  )
  WITH CHECK (
    public.can_edit_baby_event_row(event_id, family_id, baby_id)
  );

-- ============================================================================
-- 4. Tabela imutável de histórico de alterações por registro (antes/depois)
-- ============================================================================
CREATE TABLE public.baby_event_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  revision_number integer NOT NULL CHECK (revision_number >= 1),
  edited_by uuid NOT NULL REFERENCES public.profiles(id),
  edited_at timestamptz NOT NULL DEFAULT now(),
  changed_fields text[] NOT NULL DEFAULT '{}'::text[],
  before_snapshot jsonb NOT NULL,
  after_snapshot jsonb NOT NULL,
  CONSTRAINT uq_event_revisions_event_number UNIQUE (event_id, revision_number),
  CONSTRAINT fk_event_revisions_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_baby_event_revisions_event
  ON public.baby_event_revisions (family_id, baby_id, event_id, revision_number DESC);

ALTER TABLE public.baby_event_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_event_revisions FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.baby_event_revisions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.baby_event_revisions FROM authenticated;
GRANT SELECT ON public.baby_event_revisions TO authenticated;

CREATE POLICY event_revisions_select_authorized ON public.baby_event_revisions
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND EXISTS (
      SELECT 1
      FROM public.baby_events be
      WHERE be.id = event_id
        AND be.family_id = baby_event_revisions.family_id
        AND be.baby_id = baby_event_revisions.baby_id
        AND (
          (
            be.event_type NOT IN ('health_note', 'medication')
            AND COALESCE(before_snapshot ->> 'event_type', '') NOT IN ('health_note', 'medication')
            AND COALESCE(after_snapshot ->> 'event_type', '') NOT IN ('health_note', 'medication')
          )
          OR public.has_family_permission(family_id, 'canViewHealthNotes')
        )
    )
  );

-- ============================================================================
-- 5. Auditoria enriquecida: registra também campos de detalhe alterados pela RPC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_family_id uuid;
  v_entity_id uuid;
  v_action text;
  v_changed text[] := '{}'::text[];
  v_custom_changed text;
BEGIN
  v_entity_id := COALESCE(
    (to_jsonb(NEW) ->> 'id')::uuid,
    (to_jsonb(NEW) ->> 'baby_id')::uuid
  );
  IF TG_TABLE_NAME = 'families' THEN
    v_family_id := v_entity_id;
  ELSE
    v_family_id := (to_jsonb(NEW) ->> 'family_id')::uuid;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_action := 'create';
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := 'update';
    IF TG_TABLE_NAME = 'baby_events' THEN
      v_custom_changed := NULLIF(current_setting('babycare.event_changed_fields', true), '');
      IF v_custom_changed IS NOT NULL THEN
        v_changed := string_to_array(v_custom_changed, ',');
      END IF;
    END IF;
    IF COALESCE(array_length(v_changed, 1), 0) = 0 THEN
      SELECT ARRAY(
        SELECT key
        FROM jsonb_each(to_jsonb(NEW)) n
        FULL OUTER JOIN jsonb_each(to_jsonb(OLD)) o USING (key)
        WHERE n.value IS DISTINCT FROM o.value
          AND key NOT IN ('updated_at', 'synced_at')
      ) INTO v_changed;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (
    family_id,
    actor_user_id,
    entity_type,
    entity_id,
    action,
    changed_fields
  ) VALUES (
    v_family_id,
    auth.uid(),
    TG_TABLE_NAME,
    v_entity_id,
    v_action,
    COALESCE(v_changed, '{}'::text[])
  );

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 6. RPC atômica de edição de evento + detalhes + concorrência + revisão
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_baby_event(
  p_event_id uuid,
  p_expected_updated_at timestamptz,
  p_event_type public.event_type,
  p_occurred_at timestamptz,
  p_ended_at timestamptz DEFAULT NULL,
  p_subtype text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_ev public.baby_events%ROWTYPE;
  v_details jsonb := COALESCE(p_details, '{}'::jsonb);
  v_last_editor_name text;

  -- Estado anterior (lido conforme categoria atual)
  v_old_sleep public.sleep_sessions%ROWTYPE;
  v_old_sleep_found boolean := false;
  v_old_feeding public.feeding_details%ROWTYPE;
  v_old_feeding_found boolean := false;
  v_old_diaper public.diaper_details%ROWTYPE;
  v_old_diaper_found boolean := false;
  v_old_medication public.medication_details%ROWTYPE;
  v_old_medication_found boolean := false;
  v_old_health public.health_note_details%ROWTYPE;
  v_old_health_found boolean := false;

  -- Campos normalizados de destino
  v_new_ended_at timestamptz;
  v_new_subtype text;
  v_new_notes text;

  -- Sono
  v_new_sleep_type public.sleep_type;
  v_new_sleep_location text;

  -- Alimentação
  v_feeding_type_raw text;
  v_new_feeding_type public.feeding_type;
  v_new_amount numeric(8,2);
  v_feeding_unit_raw text;
  v_new_unit public.feeding_unit;
  v_breast_side_raw text;
  v_new_breast_side public.breast_side;
  v_new_left_sec integer;
  v_new_right_sec integer;
  v_acceptance_raw text;
  v_new_acceptance public.feeding_acceptance;
  v_new_food_description text;

  -- Fralda
  v_diaper_kind_raw text;
  v_new_diaper_kind public.diaper_kind;
  v_new_consistency text;
  v_new_color text;
  v_new_rash boolean;

  -- Medicamento
  v_new_med_name text;
  v_new_dose_value numeric(10,3);
  v_new_dose_unit text;
  v_scheduled_raw text;
  v_new_scheduled_at timestamptz;
  v_administered_raw text;
  v_new_administered_at timestamptz;
  v_new_guidance_note text;
  v_keep_administered_by uuid;

  -- Saúde / Observação
  v_new_temp numeric(4,1);
  v_new_symptoms text[] := '{}'::text[];
  v_new_mood text;

  -- Comparação e auditoria
  v_before_snapshot jsonb;
  v_after_snapshot jsonb;
  v_changed_fields text[] := '{}'::text[];
  v_old_effective_ended timestamptz;
  v_new_updated_at timestamptz;
  v_next_rev integer;
  v_category_changed boolean := false;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_ev
  FROM public.baby_events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND OR v_ev.status <> 'active' THEN
    RAISE EXCEPTION 'Registro não encontrado ou já excluído.' USING ERRCODE = 'P0002';
  END IF;

  -- Validação completa de acesso e permissões no backend
  IF NOT public.can_access_baby(v_ev.family_id, v_ev.baby_id) THEN
    RAISE EXCEPTION 'Você não tem permissão para acessar registros deste bebê.' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    public.has_family_permission(v_ev.family_id, 'canEditAnyEvent')
    OR (
      v_ev.created_by = v_actor_id
      AND public.has_family_permission(v_ev.family_id, 'canEditOwnEvents')
    )
  ) THEN
    RAISE EXCEPTION 'Você não tem permissão para editar este registro.' USING ERRCODE = '42501';
  END IF;

  IF (
    v_ev.event_type IN ('health_note', 'medication')
    OR p_event_type IN ('health_note', 'medication')
  ) AND NOT public.has_family_permission(v_ev.family_id, 'canViewHealthNotes') THEN
    RAISE EXCEPTION 'Você não tem permissão para visualizar ou editar registros de saúde e medicamentos.'
      USING ERRCODE = '42501';
  END IF;

  -- Lock otimista: evita sobrescrever edição realizada por outro membro
  IF p_expected_updated_at IS NULL OR v_ev.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    SELECT COALESCE(NULLIF(trim(p.full_name), ''), 'outro responsável')
      INTO v_last_editor_name
    FROM public.profiles p
    WHERE p.id = COALESCE(v_ev.updated_by, v_ev.created_by);

    RAISE EXCEPTION 'CONCURRENT_EDIT_CONFLICT: Este registro foi alterado por % em outra sessão. Recarregue para revisar antes de salvar.',
      COALESCE(v_last_editor_name, 'outro responsável')
      USING ERRCODE = '40001';
  END IF;

  IF p_occurred_at IS NULL THEN
    RAISE EXCEPTION 'Informe a data e horário da ocorrência.' USING ERRCODE = '22023';
  END IF;

  -- Ler detalhes atuais conforme categoria atual para compor before_snapshot
  IF v_ev.event_type = 'sleep' THEN
    SELECT * INTO v_old_sleep FROM public.sleep_sessions WHERE event_id = p_event_id;
    v_old_sleep_found := FOUND;
  ELSIF v_ev.event_type = 'feeding' THEN
    SELECT * INTO v_old_feeding FROM public.feeding_details WHERE event_id = p_event_id;
    v_old_feeding_found := FOUND;
  ELSIF v_ev.event_type = 'diaper' THEN
    SELECT * INTO v_old_diaper FROM public.diaper_details WHERE event_id = p_event_id;
    v_old_diaper_found := FOUND;
  ELSIF v_ev.event_type = 'medication' THEN
    SELECT * INTO v_old_medication FROM public.medication_details WHERE event_id = p_event_id;
    v_old_medication_found := FOUND;
  ELSIF v_ev.event_type = 'health_note' THEN
    SELECT * INTO v_old_health FROM public.health_note_details WHERE event_id = p_event_id;
    v_old_health_found := FOUND;
  END IF;

  v_old_effective_ended := CASE
    WHEN v_ev.event_type = 'sleep' AND v_old_sleep_found THEN v_old_sleep.ended_at
    ELSE v_ev.ended_at
  END;

  v_before_snapshot := jsonb_build_object(
    'event_type', v_ev.event_type::text,
    'occurred_at', v_ev.occurred_at,
    'ended_at', v_old_effective_ended,
    'subtype', v_ev.subtype,
    'notes', v_ev.notes
  );

  IF v_ev.event_type = 'sleep' AND v_old_sleep_found THEN
    v_before_snapshot := v_before_snapshot || jsonb_build_object(
      'sleep', jsonb_build_object(
        'sleep_type', v_old_sleep.sleep_type::text,
        'location', v_old_sleep.location
      )
    );
  ELSIF v_ev.event_type = 'feeding' AND v_old_feeding_found THEN
    v_before_snapshot := v_before_snapshot || jsonb_build_object(
      'feeding', jsonb_build_object(
        'feeding_type', v_old_feeding.feeding_type::text,
        'amount', v_old_feeding.amount,
        'unit', v_old_feeding.unit::text,
        'breast_side', v_old_feeding.breast_side::text,
        'left_duration_sec', v_old_feeding.left_duration_sec,
        'right_duration_sec', v_old_feeding.right_duration_sec,
        'acceptance', v_old_feeding.acceptance::text,
        'food_description', v_old_feeding.food_description
      )
    );
  ELSIF v_ev.event_type = 'diaper' AND v_old_diaper_found THEN
    v_before_snapshot := v_before_snapshot || jsonb_build_object(
      'diaper', jsonb_build_object(
        'diaper_kind', v_old_diaper.diaper_kind::text,
        'consistency', v_old_diaper.consistency,
        'color', v_old_diaper.color,
        'rash_observed', v_old_diaper.rash_observed
      )
    );
  ELSIF v_ev.event_type = 'medication' AND v_old_medication_found THEN
    v_before_snapshot := v_before_snapshot || jsonb_build_object(
      'medication', jsonb_build_object(
        'medication_name', v_old_medication.medication_name,
        'dose_value', v_old_medication.dose_value,
        'dose_unit', v_old_medication.dose_unit,
        'scheduled_at', v_old_medication.scheduled_at,
        'administered_at', v_old_medication.administered_at,
        'guidance_note', v_old_medication.guidance_note
      )
    );
  ELSIF v_ev.event_type = 'health_note' AND v_old_health_found THEN
    v_before_snapshot := v_before_snapshot || jsonb_build_object(
      'health', jsonb_build_object(
        'temperature_celsius', v_old_health.temperature_celsius,
        'symptoms', COALESCE(to_jsonb(v_old_health.symptoms), '[]'::jsonb),
        'mood', v_old_health.mood
      )
    );
  END IF;

  -- Normalização e validação dos novos valores
  v_category_changed := (p_event_type IS DISTINCT FROM v_ev.event_type);
  v_new_notes := NULLIF(trim(COALESCE(p_notes, '')), '');
  IF char_length(COALESCE(v_new_notes, '')) > 500 THEN
    RAISE EXCEPTION 'Observações limitadas a 500 caracteres.' USING ERRCODE = '22023';
  END IF;

  v_new_ended_at := CASE WHEN p_event_type = 'sleep' THEN p_ended_at ELSE NULL END;
  v_new_subtype := CASE
    WHEN p_event_type IN ('bath', 'activity') THEN NULLIF(trim(COALESCE(p_subtype, '')), '')
    ELSE NULL
  END;
  IF char_length(COALESCE(v_new_subtype, '')) > 60 THEN
    RAISE EXCEPTION 'Tipo limitado a 60 caracteres.' USING ERRCODE = '22023';
  END IF;

  IF p_event_type = 'sleep' THEN
    IF v_new_ended_at IS NOT NULL AND v_new_ended_at < p_occurred_at THEN
      RAISE EXCEPTION 'O horário de término do sono não pode ser anterior ao início.' USING ERRCODE = '22023';
    END IF;

    IF v_new_ended_at IS NULL THEN
      IF EXISTS (
        SELECT 1
        FROM public.sleep_sessions ss
        JOIN public.baby_events be_other ON be_other.id = ss.event_id
        WHERE ss.baby_id = v_ev.baby_id
          AND ss.event_id <> p_event_id
          AND ss.ended_at IS NULL
          AND ss.is_active = true
          AND be_other.status = 'active'
      ) THEN
        RAISE EXCEPTION 'Este bebê já possui um sono em andamento. Encerre o sono atual antes de iniciar ou deixar outro em aberto.'
          USING ERRCODE = '23505';
      END IF;
    END IF;

    v_new_sleep_type := COALESCE(
      NULLIF(trim(COALESCE(v_details ->> 'sleep_type', '')), '')::public.sleep_type,
      'nap'::public.sleep_type
    );
    v_new_sleep_location := NULLIF(trim(COALESCE(v_details ->> 'location', '')), '');
    IF char_length(COALESCE(v_new_sleep_location, '')) > 80 THEN
      RAISE EXCEPTION 'Local do sono limitado a 80 caracteres.' USING ERRCODE = '22023';
    END IF;

  ELSIF p_event_type = 'feeding' THEN
    v_feeding_type_raw := NULLIF(trim(COALESCE(v_details ->> 'feeding_type', '')), '');
    IF v_feeding_type_raw IS NULL THEN
      RAISE EXCEPTION 'Informe o tipo da alimentação.' USING ERRCODE = '22023';
    END IF;
    v_new_feeding_type := v_feeding_type_raw::public.feeding_type;

    v_new_amount := CASE
      WHEN NULLIF(trim(COALESCE(v_details ->> 'amount', '')), '') IS NOT NULL
      THEN ROUND((v_details ->> 'amount')::numeric, 2)
      ELSE NULL
    END;
    IF v_new_amount IS NOT NULL AND (v_new_amount < 0 OR v_new_amount > 5000) THEN
      RAISE EXCEPTION 'Quantidade de alimentação fora do limite aceito (0 a 5000).' USING ERRCODE = '22023';
    END IF;

    v_feeding_unit_raw := NULLIF(trim(COALESCE(v_details ->> 'unit', '')), '');
    IF v_new_amount IS NOT NULL AND v_feeding_unit_raw IS NULL THEN
      RAISE EXCEPTION 'Informe a unidade da quantidade de alimentação.' USING ERRCODE = '22023';
    END IF;
    v_new_unit := CASE
      WHEN v_new_amount IS NOT NULL AND v_feeding_unit_raw IS NOT NULL
      THEN v_feeding_unit_raw::public.feeding_unit
      ELSE NULL
    END;

    IF v_new_feeding_type = 'breastfeeding' THEN
      v_breast_side_raw := NULLIF(trim(COALESCE(v_details ->> 'breast_side', '')), '');
      v_new_breast_side := CASE
        WHEN v_breast_side_raw IS NOT NULL THEN v_breast_side_raw::public.breast_side
        ELSE NULL
      END;
      v_new_left_sec := CASE
        WHEN NULLIF(trim(COALESCE(v_details ->> 'left_duration_sec', '')), '') IS NOT NULL
        THEN (v_details ->> 'left_duration_sec')::integer
        ELSE NULL
      END;
      v_new_right_sec := CASE
        WHEN NULLIF(trim(COALESCE(v_details ->> 'right_duration_sec', '')), '') IS NOT NULL
        THEN (v_details ->> 'right_duration_sec')::integer
        ELSE NULL
      END;
      IF (v_new_left_sec IS NOT NULL AND (v_new_left_sec < 0 OR v_new_left_sec > 14400))
         OR (v_new_right_sec IS NOT NULL AND (v_new_right_sec < 0 OR v_new_right_sec > 14400)) THEN
        RAISE EXCEPTION 'Duração da mamada fora do limite aceito.' USING ERRCODE = '22023';
      END IF;
    ELSE
      v_new_breast_side := NULL;
      v_new_left_sec := NULL;
      v_new_right_sec := NULL;
    END IF;

    v_acceptance_raw := NULLIF(trim(COALESCE(v_details ->> 'acceptance', '')), '');
    v_new_acceptance := CASE
      WHEN v_acceptance_raw IS NOT NULL THEN v_acceptance_raw::public.feeding_acceptance
      ELSE NULL
    END;
    v_new_food_description := NULLIF(trim(COALESCE(v_details ->> 'food_description', '')), '');
    IF char_length(COALESCE(v_new_food_description, '')) > 160 THEN
      RAISE EXCEPTION 'Descrição do alimento limitada a 160 caracteres.' USING ERRCODE = '22023';
    END IF;

  ELSIF p_event_type = 'diaper' THEN
    v_diaper_kind_raw := NULLIF(trim(COALESCE(v_details ->> 'diaper_kind', '')), '');
    IF v_diaper_kind_raw IS NULL THEN
      RAISE EXCEPTION 'Informe o tipo da troca de fralda.' USING ERRCODE = '22023';
    END IF;
    v_new_diaper_kind := v_diaper_kind_raw::public.diaper_kind;
    v_new_consistency := CASE
      WHEN v_new_diaper_kind IN ('dirty', 'both')
      THEN NULLIF(trim(COALESCE(v_details ->> 'consistency', '')), '')
      ELSE NULL
    END;
    v_new_color := NULLIF(trim(COALESCE(v_details ->> 'color', '')), '');
    v_new_rash := COALESCE((v_details ->> 'rash_observed')::boolean, false);

  ELSIF p_event_type = 'medication' THEN
    v_new_med_name := NULLIF(trim(COALESCE(v_details ->> 'medication_name', '')), '');
    IF v_new_med_name IS NULL OR char_length(v_new_med_name) > 120 THEN
      RAISE EXCEPTION 'Informe o nome do medicamento (1 a 120 caracteres).' USING ERRCODE = '22023';
    END IF;
    v_new_dose_value := CASE
      WHEN NULLIF(trim(COALESCE(v_details ->> 'dose_value', '')), '') IS NOT NULL
      THEN ROUND((v_details ->> 'dose_value')::numeric, 3)
      ELSE NULL
    END;
    IF v_new_dose_value IS NOT NULL AND (v_new_dose_value <= 0 OR v_new_dose_value > 10000) THEN
      RAISE EXCEPTION 'A dose do medicamento deve ser maior que zero e até 10.000.' USING ERRCODE = '22023';
    END IF;
    v_new_dose_unit := NULLIF(trim(COALESCE(v_details ->> 'dose_unit', '')), '');
    v_scheduled_raw := NULLIF(trim(COALESCE(v_details ->> 'scheduled_at', '')), '');
    v_new_scheduled_at := CASE WHEN v_scheduled_raw IS NOT NULL THEN v_scheduled_raw::timestamptz ELSE NULL END;
    v_administered_raw := NULLIF(trim(COALESCE(v_details ->> 'administered_at', '')), '');
    v_new_administered_at := COALESCE(
      CASE WHEN v_administered_raw IS NOT NULL THEN v_administered_raw::timestamptz ELSE NULL END,
      p_occurred_at
    );
    v_new_guidance_note := NULLIF(trim(COALESCE(v_details ->> 'guidance_note', '')), '');
    IF char_length(COALESCE(v_new_guidance_note, '')) > 300 THEN
      RAISE EXCEPTION 'Orientação limitada a 300 caracteres.' USING ERRCODE = '22023';
    END IF;
    v_keep_administered_by := COALESCE(
      CASE WHEN v_old_medication_found THEN v_old_medication.administered_by ELSE NULL END,
      v_ev.created_by
    );

  ELSIF p_event_type = 'health_note' THEN
    v_new_temp := CASE
      WHEN NULLIF(trim(COALESCE(v_details ->> 'temperature_celsius', '')), '') IS NOT NULL
      THEN ROUND((v_details ->> 'temperature_celsius')::numeric, 1)
      ELSE NULL
    END;
    IF v_new_temp IS NOT NULL AND (v_new_temp < 30.0 OR v_new_temp > 45.0) THEN
      RAISE EXCEPTION 'Temperatura fora do intervalo esperado (30,0 °C a 45,0 °C).' USING ERRCODE = '22023';
    END IF;

    IF jsonb_typeof(v_details -> 'symptoms') = 'array' THEN
      SELECT COALESCE(array_agg(s) FILTER (WHERE s <> ''), '{}'::text[])
        INTO v_new_symptoms
      FROM (
        SELECT trim(val) AS s
        FROM jsonb_array_elements_text(v_details -> 'symptoms') AS t(val)
      ) sub;
    ELSE
      v_new_symptoms := '{}'::text[];
    END IF;

    v_new_mood := NULLIF(trim(COALESCE(v_details ->> 'mood', '')), '');
    IF v_new_mood IS NOT NULL AND v_new_mood NOT IN ('tranquilo', 'alegre', 'sonolento', 'agitado', 'choroso', 'outro') THEN
      RAISE EXCEPTION 'Humor informado inválido.' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- Compor after_snapshot
  v_after_snapshot := jsonb_build_object(
    'event_type', p_event_type::text,
    'occurred_at', p_occurred_at,
    'ended_at', v_new_ended_at,
    'subtype', v_new_subtype,
    'notes', v_new_notes
  );

  IF p_event_type = 'sleep' THEN
    v_after_snapshot := v_after_snapshot || jsonb_build_object(
      'sleep', jsonb_build_object(
        'sleep_type', v_new_sleep_type::text,
        'location', v_new_sleep_location
      )
    );
  ELSIF p_event_type = 'feeding' THEN
    v_after_snapshot := v_after_snapshot || jsonb_build_object(
      'feeding', jsonb_build_object(
        'feeding_type', v_new_feeding_type::text,
        'amount', v_new_amount,
        'unit', v_new_unit::text,
        'breast_side', v_new_breast_side::text,
        'left_duration_sec', v_new_left_sec,
        'right_duration_sec', v_new_right_sec,
        'acceptance', v_new_acceptance::text,
        'food_description', v_new_food_description
      )
    );
  ELSIF p_event_type = 'diaper' THEN
    v_after_snapshot := v_after_snapshot || jsonb_build_object(
      'diaper', jsonb_build_object(
        'diaper_kind', v_new_diaper_kind::text,
        'consistency', v_new_consistency,
        'color', v_new_color,
        'rash_observed', v_new_rash
      )
    );
  ELSIF p_event_type = 'medication' THEN
    v_after_snapshot := v_after_snapshot || jsonb_build_object(
      'medication', jsonb_build_object(
        'medication_name', v_new_med_name,
        'dose_value', v_new_dose_value,
        'dose_unit', v_new_dose_unit,
        'scheduled_at', v_new_scheduled_at,
        'administered_at', v_new_administered_at,
        'guidance_note', v_new_guidance_note
      )
    );
  ELSIF p_event_type = 'health_note' THEN
    v_after_snapshot := v_after_snapshot || jsonb_build_object(
      'health', jsonb_build_object(
        'temperature_celsius', v_new_temp,
        'symptoms', COALESCE(to_jsonb(v_new_symptoms), '[]'::jsonb),
        'mood', v_new_mood
      )
    );
  END IF;

  -- Detecção tipada campo a campo do que mudou
  IF v_category_changed THEN
    v_changed_fields := array_append(v_changed_fields, 'event_type');
  END IF;
  IF p_occurred_at IS DISTINCT FROM v_ev.occurred_at THEN
    v_changed_fields := array_append(v_changed_fields, 'occurred_at');
  END IF;
  IF v_new_ended_at IS DISTINCT FROM v_old_effective_ended THEN
    v_changed_fields := array_append(v_changed_fields, 'ended_at');
  END IF;
  IF v_new_subtype IS DISTINCT FROM v_ev.subtype THEN
    v_changed_fields := array_append(v_changed_fields, 'subtype');
  END IF;
  IF v_new_notes IS DISTINCT FROM v_ev.notes THEN
    v_changed_fields := array_append(v_changed_fields, 'notes');
  END IF;

  IF p_event_type = 'sleep' THEN
    IF v_category_changed OR NOT v_old_sleep_found OR v_new_sleep_type IS DISTINCT FROM v_old_sleep.sleep_type THEN
      v_changed_fields := array_append(v_changed_fields, 'sleep.sleep_type');
    END IF;
    IF v_category_changed OR NOT v_old_sleep_found THEN
      IF v_new_sleep_location IS NOT NULL THEN
        v_changed_fields := array_append(v_changed_fields, 'sleep.location');
      END IF;
    ELSIF v_new_sleep_location IS DISTINCT FROM v_old_sleep.location THEN
      v_changed_fields := array_append(v_changed_fields, 'sleep.location');
    END IF;

  ELSIF p_event_type = 'feeding' THEN
    IF v_category_changed OR NOT v_old_feeding_found OR v_new_feeding_type IS DISTINCT FROM v_old_feeding.feeding_type THEN
      v_changed_fields := array_append(v_changed_fields, 'feeding.feeding_type');
    END IF;
    IF (v_category_changed OR NOT v_old_feeding_found) THEN
      IF v_new_amount IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.amount'); END IF;
      IF v_new_unit IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.unit'); END IF;
      IF v_new_breast_side IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.breast_side'); END IF;
      IF v_new_left_sec IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.left_duration_sec'); END IF;
      IF v_new_right_sec IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.right_duration_sec'); END IF;
      IF v_new_acceptance IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.acceptance'); END IF;
      IF v_new_food_description IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'feeding.food_description'); END IF;
    ELSE
      IF v_new_amount IS DISTINCT FROM v_old_feeding.amount THEN v_changed_fields := array_append(v_changed_fields, 'feeding.amount'); END IF;
      IF v_new_unit IS DISTINCT FROM v_old_feeding.unit THEN v_changed_fields := array_append(v_changed_fields, 'feeding.unit'); END IF;
      IF v_new_breast_side IS DISTINCT FROM v_old_feeding.breast_side THEN v_changed_fields := array_append(v_changed_fields, 'feeding.breast_side'); END IF;
      IF v_new_left_sec IS DISTINCT FROM v_old_feeding.left_duration_sec THEN v_changed_fields := array_append(v_changed_fields, 'feeding.left_duration_sec'); END IF;
      IF v_new_right_sec IS DISTINCT FROM v_old_feeding.right_duration_sec THEN v_changed_fields := array_append(v_changed_fields, 'feeding.right_duration_sec'); END IF;
      IF v_new_acceptance IS DISTINCT FROM v_old_feeding.acceptance THEN v_changed_fields := array_append(v_changed_fields, 'feeding.acceptance'); END IF;
      IF v_new_food_description IS DISTINCT FROM v_old_feeding.food_description THEN v_changed_fields := array_append(v_changed_fields, 'feeding.food_description'); END IF;
    END IF;

  ELSIF p_event_type = 'diaper' THEN
    IF v_category_changed OR NOT v_old_diaper_found OR v_new_diaper_kind IS DISTINCT FROM v_old_diaper.diaper_kind THEN
      v_changed_fields := array_append(v_changed_fields, 'diaper.diaper_kind');
    END IF;
    IF (v_category_changed OR NOT v_old_diaper_found) THEN
      IF v_new_consistency IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'diaper.consistency'); END IF;
      IF v_new_color IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'diaper.color'); END IF;
      IF v_new_rash IS DISTINCT FROM false THEN v_changed_fields := array_append(v_changed_fields, 'diaper.rash_observed'); END IF;
    ELSE
      IF v_new_consistency IS DISTINCT FROM v_old_diaper.consistency THEN v_changed_fields := array_append(v_changed_fields, 'diaper.consistency'); END IF;
      IF v_new_color IS DISTINCT FROM v_old_diaper.color THEN v_changed_fields := array_append(v_changed_fields, 'diaper.color'); END IF;
      IF v_new_rash IS DISTINCT FROM v_old_diaper.rash_observed THEN v_changed_fields := array_append(v_changed_fields, 'diaper.rash_observed'); END IF;
    END IF;

  ELSIF p_event_type = 'medication' THEN
    IF v_category_changed OR NOT v_old_medication_found OR v_new_med_name IS DISTINCT FROM v_old_medication.medication_name THEN
      v_changed_fields := array_append(v_changed_fields, 'medication.medication_name');
    END IF;
    IF (v_category_changed OR NOT v_old_medication_found) THEN
      IF v_new_dose_value IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'medication.dose_value'); END IF;
      IF v_new_dose_unit IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'medication.dose_unit'); END IF;
      IF v_new_scheduled_at IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'medication.scheduled_at'); END IF;
      IF v_new_administered_at IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'medication.administered_at'); END IF;
      IF v_new_guidance_note IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'medication.guidance_note'); END IF;
    ELSE
      IF v_new_dose_value IS DISTINCT FROM v_old_medication.dose_value THEN v_changed_fields := array_append(v_changed_fields, 'medication.dose_value'); END IF;
      IF v_new_dose_unit IS DISTINCT FROM v_old_medication.dose_unit THEN v_changed_fields := array_append(v_changed_fields, 'medication.dose_unit'); END IF;
      IF v_new_scheduled_at IS DISTINCT FROM v_old_medication.scheduled_at THEN v_changed_fields := array_append(v_changed_fields, 'medication.scheduled_at'); END IF;
      IF v_new_administered_at IS DISTINCT FROM v_old_medication.administered_at THEN v_changed_fields := array_append(v_changed_fields, 'medication.administered_at'); END IF;
      IF v_new_guidance_note IS DISTINCT FROM v_old_medication.guidance_note THEN v_changed_fields := array_append(v_changed_fields, 'medication.guidance_note'); END IF;
    END IF;

  ELSIF p_event_type = 'health_note' THEN
    IF (v_category_changed OR NOT v_old_health_found) THEN
      IF v_new_temp IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'health.temperature_celsius'); END IF;
      IF COALESCE(array_length(v_new_symptoms, 1), 0) > 0 THEN v_changed_fields := array_append(v_changed_fields, 'health.symptoms'); END IF;
      IF v_new_mood IS NOT NULL THEN v_changed_fields := array_append(v_changed_fields, 'health.mood'); END IF;
    ELSE
      IF v_new_temp IS DISTINCT FROM v_old_health.temperature_celsius THEN v_changed_fields := array_append(v_changed_fields, 'health.temperature_celsius'); END IF;
      IF v_new_symptoms IS DISTINCT FROM v_old_health.symptoms THEN v_changed_fields := array_append(v_changed_fields, 'health.symptoms'); END IF;
      IF v_new_mood IS DISTINCT FROM v_old_health.mood THEN v_changed_fields := array_append(v_changed_fields, 'health.mood'); END IF;
    END IF;
  END IF;

  -- Nenhuma alteração real: retorna sem criar revisão nem atualizar updated_at
  IF COALESCE(array_length(v_changed_fields, 1), 0) = 0 THEN
    RETURN jsonb_build_object(
      'event_id', p_event_id,
      'updated_at', v_ev.updated_at,
      'updated_by', v_ev.updated_by,
      'revision_number', NULL,
      'changed_fields', '[]'::jsonb,
      'no_changes', true
    );
  END IF;

  -- Comunicar ao trigger trg_audit_baby_events quais campos (inclusive satélite) foram alterados
  PERFORM set_config(
    'babycare.event_changed_fields',
    array_to_string(v_changed_fields, ','),
    true
  );

  -- Se houve mudança de categoria, limpar tabela satélite anterior atomicamente
  IF v_category_changed THEN
    IF v_ev.event_type = 'sleep' THEN
      DELETE FROM public.sleep_sessions WHERE event_id = p_event_id;
    ELSIF v_ev.event_type = 'feeding' THEN
      DELETE FROM public.feeding_details WHERE event_id = p_event_id;
    ELSIF v_ev.event_type = 'diaper' THEN
      DELETE FROM public.diaper_details WHERE event_id = p_event_id;
    ELSIF v_ev.event_type = 'medication' THEN
      DELETE FROM public.medication_details WHERE event_id = p_event_id;
    ELSIF v_ev.event_type = 'health_note' THEN
      DELETE FROM public.health_note_details WHERE event_id = p_event_id;
    END IF;
  END IF;

  -- Atualizar registro principal preservando id, family_id, baby_id, created_by e created_at
  UPDATE public.baby_events
  SET
    event_type = p_event_type,
    occurred_at = p_occurred_at,
    ended_at = v_new_ended_at,
    subtype = v_new_subtype,
    notes = v_new_notes,
    updated_by = v_actor_id
  WHERE id = p_event_id
  RETURNING updated_at INTO v_new_updated_at;

  PERFORM set_config('babycare.event_changed_fields', '', true);

  -- Upsert atômico da tabela satélite da nova categoria
  IF p_event_type = 'sleep' THEN
    INSERT INTO public.sleep_sessions (
      event_id, family_id, baby_id, started_at, ended_at, sleep_type, location, is_active
    ) VALUES (
      p_event_id, v_ev.family_id, v_ev.baby_id, p_occurred_at, v_new_ended_at,
      v_new_sleep_type, v_new_sleep_location, true
    )
    ON CONFLICT (event_id) DO UPDATE SET
      started_at = EXCLUDED.started_at,
      ended_at = EXCLUDED.ended_at,
      sleep_type = EXCLUDED.sleep_type,
      location = EXCLUDED.location,
      is_active = true;

  ELSIF p_event_type = 'feeding' THEN
    INSERT INTO public.feeding_details (
      event_id, family_id, baby_id, feeding_type, amount, unit,
      breast_side, left_duration_sec, right_duration_sec, acceptance, food_description
    ) VALUES (
      p_event_id, v_ev.family_id, v_ev.baby_id, v_new_feeding_type, v_new_amount, v_new_unit,
      v_new_breast_side, v_new_left_sec, v_new_right_sec, v_new_acceptance, v_new_food_description
    )
    ON CONFLICT (event_id) DO UPDATE SET
      feeding_type = EXCLUDED.feeding_type,
      amount = EXCLUDED.amount,
      unit = EXCLUDED.unit,
      breast_side = EXCLUDED.breast_side,
      left_duration_sec = EXCLUDED.left_duration_sec,
      right_duration_sec = EXCLUDED.right_duration_sec,
      acceptance = EXCLUDED.acceptance,
      food_description = EXCLUDED.food_description;

  ELSIF p_event_type = 'diaper' THEN
    INSERT INTO public.diaper_details (
      event_id, family_id, baby_id, diaper_kind, consistency, color, rash_observed
    ) VALUES (
      p_event_id, v_ev.family_id, v_ev.baby_id, v_new_diaper_kind,
      v_new_consistency, v_new_color, v_new_rash
    )
    ON CONFLICT (event_id) DO UPDATE SET
      diaper_kind = EXCLUDED.diaper_kind,
      consistency = EXCLUDED.consistency,
      color = EXCLUDED.color,
      rash_observed = EXCLUDED.rash_observed;

  ELSIF p_event_type = 'medication' THEN
    INSERT INTO public.medication_details (
      event_id, family_id, baby_id, medication_name, dose_value, dose_unit,
      scheduled_at, administered_at, administered_by, guidance_note
    ) VALUES (
      p_event_id, v_ev.family_id, v_ev.baby_id, v_new_med_name, v_new_dose_value,
      v_new_dose_unit, v_new_scheduled_at, v_new_administered_at,
      v_keep_administered_by, v_new_guidance_note
    )
    ON CONFLICT (event_id) DO UPDATE SET
      medication_name = EXCLUDED.medication_name,
      dose_value = EXCLUDED.dose_value,
      dose_unit = EXCLUDED.dose_unit,
      scheduled_at = EXCLUDED.scheduled_at,
      administered_at = EXCLUDED.administered_at,
      guidance_note = EXCLUDED.guidance_note;

  ELSIF p_event_type = 'health_note' THEN
    INSERT INTO public.health_note_details (
      event_id, family_id, baby_id, temperature_celsius, symptoms, mood
    ) VALUES (
      p_event_id, v_ev.family_id, v_ev.baby_id, v_new_temp, v_new_symptoms, v_new_mood
    )
    ON CONFLICT (event_id) DO UPDATE SET
      temperature_celsius = EXCLUDED.temperature_celsius,
      symptoms = EXCLUDED.symptoms,
      mood = EXCLUDED.mood;
  END IF;

  -- Gravar revisão imutável com antes/depois
  SELECT COALESCE(MAX(revision_number), 0) + 1
    INTO v_next_rev
  FROM public.baby_event_revisions
  WHERE event_id = p_event_id;

  INSERT INTO public.baby_event_revisions (
    event_id,
    family_id,
    baby_id,
    revision_number,
    edited_by,
    edited_at,
    changed_fields,
    before_snapshot,
    after_snapshot
  ) VALUES (
    p_event_id,
    v_ev.family_id,
    v_ev.baby_id,
    v_next_rev,
    v_actor_id,
    v_new_updated_at,
    v_changed_fields,
    v_before_snapshot,
    v_after_snapshot
  );

  RETURN jsonb_build_object(
    'event_id', p_event_id,
    'updated_at', v_new_updated_at,
    'updated_by', v_actor_id,
    'revision_number', v_next_rev,
    'changed_fields', to_jsonb(v_changed_fields),
    'no_changes', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_baby_event(uuid, timestamptz, public.event_type, timestamptz, timestamptz, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_baby_event(uuid, timestamptz, public.event_type, timestamptz, timestamptz, text, text, jsonb) TO authenticated;
