-- BabyCare — Migração 0016: Módulo de Vacinação v2 (Calendários PNI/SBIm, Registro Guiado, Anexos e Lembretes)
-- 100% aditiva: preserva integralmente todas as vacinas já registradas em public.baby_vaccines.
-- Isolamento multi-família com chaves compostas, RLS forçada (24 tabelas privadas) e auditoria automática.

-- ============================================================================
-- 1. Preferência de calendário vacinal principal por criança em public.babies
-- ============================================================================
ALTER TABLE public.babies
  ADD COLUMN IF NOT EXISTS preferred_vaccine_schedule text NOT NULL DEFAULT 'pni' CHECK (
    preferred_vaccine_schedule IN ('pni', 'sbim')
  );

-- ============================================================================
-- 2. Expansão aditiva de public.baby_vaccines (preserva 100% dos registros existentes)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_vaccines_id_family'
      AND conrelid = 'public.baby_vaccines'::regclass
  ) THEN
    ALTER TABLE public.baby_vaccines
      ADD CONSTRAINT uq_vaccines_id_family UNIQUE (id, family_id);
  END IF;
END $$;

ALTER TABLE public.baby_vaccines
  ADD COLUMN IF NOT EXISTS vaccine_code text,
  ADD COLUMN IF NOT EXISTS dose_code text CHECK (
    dose_code IS NULL OR dose_code IN (
      'unique',
      'dose_0',
      'dose_1',
      'dose_2',
      'dose_3',
      'booster_1',
      'booster_2',
      'annual',
      'additional_other'
    )
  ),
  ADD COLUMN IF NOT EXISTS schedule_source text CHECK (
    schedule_source IS NULL OR schedule_source IN ('pni', 'sbim', 'other')
  ),
  ADD COLUMN IF NOT EXISTS schedule_version text,
  ADD COLUMN IF NOT EXISTS administered_time time,
  ADD COLUMN IF NOT EXISTS manufacturer text,
  ADD COLUMN IF NOT EXISTS location_type text CHECK (
    location_type IS NULL OR location_type IN (
      'ubs',
      'private_clinic',
      'hospital',
      'campaign',
      'other'
    )
  ),
  ADD COLUMN IF NOT EXISTS doctor_id uuid,
  ADD COLUMN IF NOT EXISTS professional_name text,
  ADD COLUMN IF NOT EXISTS administration_route text,
  ADD COLUMN IF NOT EXISTS anatomical_site text,
  ADD COLUMN IF NOT EXISTS adverse_reaction_notes text,
  ADD COLUMN IF NOT EXISTS record_origin text NOT NULL DEFAULT 'manual_family' CHECK (
    record_origin IN (
      'physical_card',
      'official_document',
      'family_report',
      'manual_family',
      'other'
    )
  ),
  ADD COLUMN IF NOT EXISTS is_historical_entry boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'family_reported' CHECK (
    verification_status IN (
      'family_reported',
      'receipt_attached',
      'professional_verified'
    )
  ),
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_reason text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_vaccines_doctor_family'
      AND conrelid = 'public.baby_vaccines'::regclass
  ) THEN
    ALTER TABLE public.baby_vaccines
      ADD CONSTRAINT fk_vaccines_doctor_family
      FOREIGN KEY (doctor_id, family_id) REFERENCES public.doctors(id, family_id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_vaccines_family_baby_code
  ON public.baby_vaccines (family_id, baby_id, vaccine_code)
  WHERE deleted_at IS NULL AND vaccine_code IS NOT NULL;

-- ============================================================================
-- 3. Múltiplos anexos/comprovantes privados por aplicação (public.baby_vaccine_attachments)
-- Mantém compatibilidade com baby_vaccines.receipt_storage_path já existente.
-- ============================================================================
CREATE TABLE public.baby_vaccine_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  baby_id uuid NOT NULL,
  vaccine_id uuid NOT NULL,
  storage_path text NOT NULL CHECK (char_length(btrim(storage_path)) BETWEEN 5 AND 500),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  attachment_kind text NOT NULL DEFAULT 'receipt' CHECK (
    attachment_kind IN ('receipt', 'card_photo', 'label', 'declaration', 'other')
  ),
  caption text,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_vaccine_attachments_baby_family
    FOREIGN KEY (baby_id, family_id) REFERENCES public.babies(id, family_id) ON DELETE CASCADE,
  CONSTRAINT fk_vaccine_attachments_vaccine_family
    FOREIGN KEY (vaccine_id, family_id) REFERENCES public.baby_vaccines(id, family_id) ON DELETE CASCADE
);

CREATE INDEX idx_vaccine_attachments_family_vaccine
  ON public.baby_vaccine_attachments (family_id, vaccine_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_vaccine_attachments_updated_at
  BEFORE UPDATE ON public.baby_vaccine_attachments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_audit_baby_vaccine_attachments
  AFTER INSERT OR UPDATE ON public.baby_vaccine_attachments
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 4. Preferências de lembretes de vacinação por responsável e criança
-- ============================================================================
CREATE TABLE public.vaccination_reminder_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  baby_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notify_before_window boolean NOT NULL DEFAULT true,
  days_before_window smallint NOT NULL DEFAULT 7 CHECK (days_before_window BETWEEN 1 AND 30),
  notify_on_window_start boolean NOT NULL DEFAULT true,
  notify_overdue_review boolean NOT NULL DEFAULT true,
  periodic_summary_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_vacc_reminder_prefs_family_baby_user UNIQUE (family_id, baby_id, user_id),
  CONSTRAINT fk_vacc_reminder_prefs_baby_family
    FOREIGN KEY (baby_id, family_id) REFERENCES public.babies(id, family_id) ON DELETE CASCADE
);

CREATE INDEX idx_vacc_reminder_prefs_user
  ON public.vaccination_reminder_preferences (family_id, user_id);

CREATE TRIGGER trg_vacc_reminder_prefs_updated_at
  BEFORE UPDATE ON public.vaccination_reminder_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_audit_vaccination_reminder_preferences
  AFTER INSERT OR UPDATE ON public.vaccination_reminder_preferences
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ============================================================================
-- 5. RLS obrigatória e forçada nas 2 novas tabelas privadas
-- ============================================================================
ALTER TABLE public.baby_vaccine_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_vaccine_attachments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.vaccination_reminder_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vaccination_reminder_preferences FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.baby_vaccine_attachments FROM anon;
REVOKE ALL ON public.vaccination_reminder_preferences FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.baby_vaccine_attachments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vaccination_reminder_preferences TO authenticated;

-- Políticas: BABY_VACCINE_ATTACHMENTS (dados sensíveis de saúde: exigem can_access_baby + canViewHealthNotes/admin)
CREATE POLICY vaccine_attachments_select_authorized ON public.baby_vaccine_attachments
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  );

CREATE POLICY vaccine_attachments_insert_authorized ON public.baby_vaccine_attachments
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR (
        public.has_family_permission(family_id, 'canUploadPhotos')
        AND public.has_family_permission(family_id, 'canViewHealthNotes')
      )
    )
    AND uploaded_by = auth.uid()
  );

CREATE POLICY vaccine_attachments_update_authorized ON public.baby_vaccine_attachments
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR (
        public.has_family_permission(family_id, 'canViewHealthNotes')
        AND (
          public.has_family_permission(family_id, 'canEditAnyEvent')
          OR (
            uploaded_by = auth.uid()
            AND public.has_family_permission(family_id, 'canEditOwnEvents')
          )
        )
      )
    )
  )
  WITH CHECK (
    public.can_access_baby(family_id, baby_id)
  );

-- Políticas: VACCINATION_REMINDER_PREFERENCES (cada responsável gerencia suas preferências se autorizado à saúde do bebê)
CREATE POLICY vacc_reminder_prefs_select_own ON public.vaccination_reminder_preferences
  FOR SELECT USING (
    user_id = auth.uid()
    AND public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  );

CREATE POLICY vacc_reminder_prefs_insert_own ON public.vaccination_reminder_preferences
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    AND public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  );

CREATE POLICY vacc_reminder_prefs_update_own ON public.vaccination_reminder_preferences
  FOR UPDATE USING (
    user_id = auth.uid()
    AND public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.can_access_baby(family_id, baby_id)
  );

-- ============================================================================
-- 6. Realtime para sincronização entre responsáveis (idempotente)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'baby_vaccine_attachments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.baby_vaccine_attachments;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'vaccination_reminder_preferences'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.vaccination_reminder_preferences;
  END IF;
END $$;
