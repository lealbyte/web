-- BabyCare — Migração 0012 (Pós-MVP / Fase H): Agenda/Consultas, Vacinas e Crescimento
-- 100% aditiva: preserva integralmente todas as tabelas e dados existentes.
-- Todos os timestamps são armazenados em UTC (TIMESTAMPTZ) e isolados por família + bebê com RLS forçada.

-- ============================================================================
-- 1. Tela 20 — Agenda / Consultas (public.baby_appointments)
-- ============================================================================
CREATE TABLE public.baby_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  baby_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  scheduled_at timestamptz NOT NULL,
  location text,
  professional_name text,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'canceled')),
  reminder_enabled boolean NOT NULL DEFAULT false,
  notes text,
  idempotency_key uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_appointments_baby_family
    FOREIGN KEY (baby_id, family_id) REFERENCES public.babies(id, family_id) ON DELETE CASCADE
);

CREATE INDEX idx_appointments_family_baby_scheduled
  ON public.baby_appointments (family_id, baby_id, scheduled_at DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_appointments_idempotency
  ON public.baby_appointments (family_id, baby_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.baby_appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_audit_baby_appointments
  AFTER INSERT OR UPDATE ON public.baby_appointments
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 2. Tela 21 — Vacinas (public.baby_vaccines)
-- Registro estritamente manual/informativo (não recomenda calendário nem doses).
-- Comprovante opcional usa o bucket privado baby-private-media.
-- ============================================================================
CREATE TABLE public.baby_vaccines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  baby_id uuid NOT NULL,
  vaccine_name text NOT NULL CHECK (char_length(btrim(vaccine_name)) BETWEEN 1 AND 120),
  administered_on date NOT NULL,
  dose_label text,
  clinic_or_location text,
  lot_number text,
  receipt_storage_path text,
  notes text,
  idempotency_key uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_vaccines_baby_family
    FOREIGN KEY (baby_id, family_id) REFERENCES public.babies(id, family_id) ON DELETE CASCADE
);

CREATE INDEX idx_vaccines_family_baby_date
  ON public.baby_vaccines (family_id, baby_id, administered_on DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_vaccines_idempotency
  ON public.baby_vaccines (family_id, baby_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TRIGGER trg_vaccines_updated_at
  BEFORE UPDATE ON public.baby_vaccines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_audit_baby_vaccines
  AFTER INSERT OR UPDATE ON public.baby_vaccines
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 3. Tela 22 — Crescimento (public.baby_growth_measurements)
-- Registro histórico de medidas (sem classificação clínica ou diagnóstico).
-- ============================================================================
CREATE TABLE public.baby_growth_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  baby_id uuid NOT NULL,
  measured_on date NOT NULL,
  weight_kg numeric(5, 3) CHECK (weight_kg IS NULL OR (weight_kg > 0 AND weight_kg <= 60)),
  height_cm numeric(5, 2) CHECK (height_cm IS NULL OR (height_cm > 0 AND height_cm <= 200)),
  head_circumference_cm numeric(4, 2) CHECK (head_circumference_cm IS NULL OR (head_circumference_cm > 0 AND head_circumference_cm <= 80)),
  notes text,
  idempotency_key uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_growth_baby_family
    FOREIGN KEY (baby_id, family_id) REFERENCES public.babies(id, family_id) ON DELETE CASCADE,
  CONSTRAINT chk_growth_at_least_one_metric
    CHECK (
      weight_kg IS NOT NULL
      OR height_cm IS NOT NULL
      OR head_circumference_cm IS NOT NULL
    )
);

CREATE INDEX idx_growth_family_baby_date
  ON public.baby_growth_measurements (family_id, baby_id, measured_on DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_growth_idempotency
  ON public.baby_growth_measurements (family_id, baby_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TRIGGER trg_growth_updated_at
  BEFORE UPDATE ON public.baby_growth_measurements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_audit_baby_growth_measurements
  AFTER INSERT OR UPDATE ON public.baby_growth_measurements
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 4. RLS obrigatória e forçada nas 3 novas tabelas
-- ============================================================================
ALTER TABLE public.baby_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_appointments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.baby_vaccines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_vaccines FORCE ROW LEVEL SECURITY;

ALTER TABLE public.baby_growth_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_growth_measurements FORCE ROW LEVEL SECURITY;

-- Permissões mínimas: bloqueio total para anon; acesso filtrado por RLS para authenticated
REVOKE ALL ON public.baby_appointments FROM anon;
REVOKE ALL ON public.baby_vaccines FROM anon;
REVOKE ALL ON public.baby_growth_measurements FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.baby_appointments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.baby_vaccines TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.baby_growth_measurements TO authenticated;

-- Políticas: BABY_APPOINTMENTS (membros autorizados para o bebê visualizam a agenda)
CREATE POLICY appointments_select_authorized ON public.baby_appointments
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
  );

CREATE POLICY appointments_insert_authorized ON public.baby_appointments
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
    AND created_by = auth.uid()
  );

CREATE POLICY appointments_update_authorized ON public.baby_appointments
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canEditAnyEvent')
      OR (
        created_by = auth.uid()
        AND public.has_family_permission(family_id, 'canEditOwnEvents')
      )
    )
  )
  WITH CHECK (
    public.can_access_baby(family_id, baby_id)
  );

-- Políticas: BABY_VACCINES (dados sensíveis de saúde: exigem canViewHealthNotes)
CREATE POLICY vaccines_select_authorized ON public.baby_vaccines
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
  );

CREATE POLICY vaccines_insert_authorized ON public.baby_vaccines
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
    AND created_by = auth.uid()
  );

CREATE POLICY vaccines_update_authorized ON public.baby_vaccines
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canEditAnyEvent')
      OR (
        created_by = auth.uid()
        AND public.has_family_permission(family_id, 'canEditOwnEvents')
      )
    )
  )
  WITH CHECK (
    public.can_access_baby(family_id, baby_id)
  );

-- Políticas: BABY_GROWTH_MEASUREMENTS (dados sensíveis: exigem canViewHealthNotes)
CREATE POLICY growth_select_authorized ON public.baby_growth_measurements
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
  );

CREATE POLICY growth_insert_authorized ON public.baby_growth_measurements
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
    AND created_by = auth.uid()
  );

CREATE POLICY growth_update_authorized ON public.baby_growth_measurements
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canEditAnyEvent')
      OR (
        created_by = auth.uid()
        AND public.has_family_permission(family_id, 'canEditOwnEvents')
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
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'baby_appointments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.baby_appointments;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'baby_vaccines'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.baby_vaccines;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'baby_growth_measurements'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.baby_growth_measurements;
  END IF;
END $$;
