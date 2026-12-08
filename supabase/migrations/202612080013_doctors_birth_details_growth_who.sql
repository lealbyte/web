-- BabyCare — Migração 0013: Médicos, Dados do Nascimento, Sexo de Referência WHO e Expansão de Consultas/Crescimento
-- 100% aditiva: preserva integralmente todas as tabelas e dados existentes.
-- Isolamento multi-família com chaves compostas (id, family_id), RLS forçada e auditoria automática.

-- ============================================================================
-- 1. Cadastro de Médicos por família (public.doctors)
-- Sem login para médicos. Contatos (telefone/e-mail) protegidos sob permissão de saúde/admin.
-- ============================================================================
CREATE TABLE public.doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  crm_number text NOT NULL CHECK (char_length(btrim(crm_number)) BETWEEN 2 AND 20),
  crm_state text NOT NULL CHECK (
    crm_state IN (
      'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
      'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
    )
  ),
  phone text,
  email text,
  specialty text,
  clinic_name text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_doctors_id_family UNIQUE (id, family_id)
);

CREATE INDEX idx_doctors_family_active
  ON public.doctors (family_id, is_active, full_name);

CREATE UNIQUE INDEX uq_doctors_active_crm_per_family
  ON public.doctors (family_id, crm_state, upper(btrim(crm_number)))
  WHERE is_active = true;

CREATE TRIGGER trg_doctors_updated_at
  BEFORE UPDATE ON public.doctors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_audit_doctors
  AFTER INSERT OR UPDATE ON public.doctors
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 2. Dados do Nascimento (public.baby_birth_details — 1:1 com public.babies)
-- Protegida por can_access_baby + canViewHealthNotes (não expõe dados do parto a babás sem acesso clínico).
-- ============================================================================
CREATE TABLE public.baby_birth_details (
  baby_id uuid PRIMARY KEY,
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  birth_time time,
  apgar_1_min smallint CHECK (apgar_1_min IS NULL OR apgar_1_min BETWEEN 0 AND 10),
  apgar_5_min smallint CHECK (apgar_5_min IS NULL OR apgar_5_min BETWEEN 0 AND 10),
  birth_weight_grams integer CHECK (
    birth_weight_grams IS NULL OR (birth_weight_grams > 0 AND birth_weight_grams <= 15000)
  ),
  birth_length_cm numeric(5, 2) CHECK (
    birth_length_cm IS NULL OR (birth_length_cm > 0 AND birth_length_cm <= 100)
  ),
  birth_head_circumference_cm numeric(4, 2) CHECK (
    birth_head_circumference_cm IS NULL OR (birth_head_circumference_cm > 0 AND birth_head_circumference_cm <= 60)
  ),
  delivery_type text CHECK (
    delivery_type IS NULL OR delivery_type IN (
      'vaginal_spontaneous',
      'vaginal_forceps',
      'vaginal_vacuum',
      'cesarean',
      'other',
      'not_informed'
    )
  ),
  hospital_discharge_date date,
  discharge_weight_grams integer CHECK (
    discharge_weight_grams IS NULL OR (discharge_weight_grams > 0 AND discharge_weight_grams <= 15000)
  ),
  is_premature boolean,
  gestational_age_weeks smallint CHECK (
    gestational_age_weeks IS NULL OR gestational_age_weeks BETWEEN 20 AND 44
  ),
  gestational_age_days smallint CHECK (
    gestational_age_days IS NULL OR gestational_age_days BETWEEN 0 AND 6
  ),
  notes text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_birth_details_baby_family
    FOREIGN KEY (baby_id, family_id) REFERENCES public.babies(id, family_id) ON DELETE CASCADE
);

CREATE INDEX idx_birth_details_family
  ON public.baby_birth_details (family_id);

-- Valida no servidor que a data de alta hospitalar não seja anterior à data de nascimento do bebê
CREATE OR REPLACE FUNCTION public.validate_birth_details_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_birth_date date;
BEGIN
  IF NEW.hospital_discharge_date IS NOT NULL THEN
    SELECT birth_date INTO v_birth_date
    FROM public.babies
    WHERE id = NEW.baby_id AND family_id = NEW.family_id;

    IF v_birth_date IS NOT NULL AND NEW.hospital_discharge_date < v_birth_date THEN
      RAISE EXCEPTION 'A data da alta hospitalar não pode ser anterior à data de nascimento do bebê.'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_birth_details_dates
  BEFORE INSERT OR UPDATE ON public.baby_birth_details
  FOR EACH ROW EXECUTE FUNCTION public.validate_birth_details_dates();

CREATE TRIGGER trg_birth_details_updated_at
  BEFORE UPDATE ON public.baby_birth_details
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atualiza write_audit_log() para suportar tabelas 1:1 cuja chave primária é baby_id (ex.: baby_birth_details)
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
    SELECT ARRAY(
      SELECT key
      FROM jsonb_each(to_jsonb(NEW)) n
      FULL OUTER JOIN jsonb_each(to_jsonb(OLD)) o USING (key)
      WHERE n.value IS DISTINCT FROM o.value
        AND key NOT IN ('updated_at', 'synced_at')
    ) INTO v_changed;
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

CREATE TRIGGER trg_audit_baby_birth_details
  AFTER INSERT OR UPDATE ON public.baby_birth_details
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 3. Expansões aditivas em tabelas existentes (babies, baby_appointments, baby_growth_measurements)
-- ============================================================================

-- 3.1 Campo explícito de sexo de referência para curvas WHO (Menina / Menino)
-- Separado de babies.sex para nunca misturar ou usar fallback silencioso.
ALTER TABLE public.babies
  ADD COLUMN IF NOT EXISTS who_reference_sex text CHECK (
    who_reference_sex IS NULL OR who_reference_sex IN ('female', 'male')
  );

-- 3.2 Vínculo opcional de médico em consultas/agendamentos (mantendo professional_name)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_appointments_id_family'
      AND conrelid = 'public.baby_appointments'::regclass
  ) THEN
    ALTER TABLE public.baby_appointments
      ADD CONSTRAINT uq_appointments_id_family UNIQUE (id, family_id);
  END IF;
END $$;

ALTER TABLE public.baby_appointments
  ADD COLUMN IF NOT EXISTS doctor_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_appointments_doctor_family'
      AND conrelid = 'public.baby_appointments'::regclass
  ) THEN
    ALTER TABLE public.baby_appointments
      ADD CONSTRAINT fk_appointments_doctor_family
      FOREIGN KEY (doctor_id, family_id) REFERENCES public.doctors(id, family_id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_appointments_family_doctor
  ON public.baby_appointments (family_id, doctor_id)
  WHERE doctor_id IS NOT NULL AND deleted_at IS NULL;

-- 3.3 Vínculo opcional com consulta/médico, hora e técnica (deitado vs em pé) em crescimento
ALTER TABLE public.baby_growth_measurements
  ADD COLUMN IF NOT EXISTS measured_time time,
  ADD COLUMN IF NOT EXISTS height_measurement_method text CHECK (
    height_measurement_method IS NULL
    OR height_measurement_method IN ('recumbent_length', 'standing_height')
  ),
  ADD COLUMN IF NOT EXISTS appointment_id uuid,
  ADD COLUMN IF NOT EXISTS doctor_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_growth_appointment_family'
      AND conrelid = 'public.baby_growth_measurements'::regclass
  ) THEN
    ALTER TABLE public.baby_growth_measurements
      ADD CONSTRAINT fk_growth_appointment_family
      FOREIGN KEY (appointment_id, family_id) REFERENCES public.baby_appointments(id, family_id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_growth_doctor_family'
      AND conrelid = 'public.baby_growth_measurements'::regclass
  ) THEN
    ALTER TABLE public.baby_growth_measurements
      ADD CONSTRAINT fk_growth_doctor_family
      FOREIGN KEY (doctor_id, family_id) REFERENCES public.doctors(id, family_id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_growth_family_appointment
  ON public.baby_growth_measurements (family_id, appointment_id)
  WHERE appointment_id IS NOT NULL AND deleted_at IS NULL;

-- ============================================================================
-- 4. RLS obrigatória e forçada nas 2 novas tabelas (doctors e baby_birth_details)
-- ============================================================================
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors FORCE ROW LEVEL SECURITY;

ALTER TABLE public.baby_birth_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_birth_details FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.doctors FROM anon;
REVOKE ALL ON public.baby_birth_details FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.doctors TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.baby_birth_details TO authenticated;

-- Políticas: DOCTORS (contatos médicos protegidos sob permissão de saúde ou admin)
CREATE POLICY doctors_select_authorized ON public.doctors
  FOR SELECT USING (
    public.is_family_admin(family_id)
    OR public.has_family_permission(family_id, 'canViewHealthNotes')
  );

CREATE POLICY doctors_insert_authorized ON public.doctors
  FOR INSERT WITH CHECK (
    (
      public.is_family_admin(family_id)
      OR (
        public.has_family_permission(family_id, 'canCreateEvents')
        AND public.has_family_permission(family_id, 'canViewHealthNotes')
      )
    )
    AND created_by = auth.uid()
  );

CREATE POLICY doctors_update_authorized ON public.doctors
  FOR UPDATE USING (
    public.is_family_admin(family_id)
    OR (
      public.has_family_permission(family_id, 'canViewHealthNotes')
      AND (
        public.has_family_permission(family_id, 'canEditAnyEvent')
        OR (
          created_by = auth.uid()
          AND public.has_family_permission(family_id, 'canEditOwnEvents')
        )
      )
    )
  )
  WITH CHECK (
    public.is_family_admin(family_id)
    OR public.has_family_permission(family_id, 'canViewHealthNotes')
  );

-- Políticas: BABY_BIRTH_DETAILS (dados sensíveis do nascimento: exigem acesso ao bebê + permissão de saúde/admin)
CREATE POLICY birth_details_select_authorized ON public.baby_birth_details
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  );

CREATE POLICY birth_details_insert_authorized ON public.baby_birth_details
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR (
        public.has_family_permission(family_id, 'canManageBabies')
        AND public.has_family_permission(family_id, 'canViewHealthNotes')
      )
    )
    AND created_by = auth.uid()
  );

CREATE POLICY birth_details_update_authorized ON public.baby_birth_details
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR (
        public.has_family_permission(family_id, 'canManageBabies')
        AND public.has_family_permission(family_id, 'canViewHealthNotes')
      )
    )
  )
  WITH CHECK (
    public.can_access_baby(family_id, baby_id)
  );

-- ============================================================================
-- 5. Realtime para sincronização entre responsáveis (idempotente)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'doctors'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.doctors;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'baby_birth_details'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.baby_birth_details;
  END IF;
END $$;
