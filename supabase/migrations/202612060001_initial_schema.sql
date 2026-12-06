-- BabyCare — Migração 0001: Esquema inicial do MVP (aditiva, UTC e isolamento multi-família)
-- Todos os timestamps são armazenados em UTC (TIMESTAMPTZ).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. Tipos enumerados (ENUMs)
-- ============================================================================
CREATE TYPE public.family_role AS ENUM ('admin', 'caregiver', 'viewer');
CREATE TYPE public.member_status AS ENUM ('active', 'revoked');
CREATE TYPE public.invitation_status AS ENUM ('pending', 'accepted', 'revoked', 'expired');
CREATE TYPE public.event_type AS ENUM (
  'sleep',
  'feeding',
  'diaper',
  'bath',
  'medication',
  'activity',
  'health_note'
);
CREATE TYPE public.event_status AS ENUM ('active', 'deleted');
CREATE TYPE public.sleep_type AS ENUM ('nap', 'night');
CREATE TYPE public.feeding_type AS ENUM (
  'breastfeeding',
  'bottle_formula',
  'bottle_breast_milk',
  'solid',
  'water'
);
CREATE TYPE public.feeding_unit AS ENUM ('ml', 'g', 'oz', 'portions');
CREATE TYPE public.feeding_acceptance AS ENUM ('good', 'partial', 'refused');
CREATE TYPE public.breast_side AS ENUM ('left', 'right', 'both');
CREATE TYPE public.diaper_kind AS ENUM ('wet', 'dirty', 'both', 'dry_change');

-- ============================================================================
-- 2. Função utilitária para updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. Perfis de usuário (espelho seguro de auth.users)
-- ============================================================================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  preferred_timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 4. Famílias e participantes
-- ============================================================================
CREATE TABLE public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  default_timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_families_updated_at
  BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role public.family_role NOT NULL DEFAULT 'caregiver',
  status public.member_status NOT NULL DEFAULT 'active',
  all_babies_access boolean NOT NULL DEFAULT true,
  permissions jsonb NOT NULL DEFAULT '{
    "canCreateEvents": true,
    "canEditOwnEvents": true,
    "canEditAnyEvent": false,
    "canUploadPhotos": true,
    "canViewHealthNotes": true,
    "canManageBabies": false
  }'::jsonb,
  joined_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_family_members_family_user UNIQUE (family_id, user_id),
  CONSTRAINT uq_family_members_id_family UNIQUE (id, family_id),
  CONSTRAINT chk_revoked_metadata CHECK (
    (status = 'active' AND revoked_at IS NULL)
    OR (status = 'revoked' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX idx_family_members_user_active
  ON public.family_members (user_id, family_id)
  WHERE status = 'active';

CREATE TRIGGER trg_family_members_updated_at
  BEFORE UPDATE ON public.family_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. Bebês e acesso granular por bebê
-- ============================================================================
CREATE TABLE public.babies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  nickname text,
  birth_date date,
  avatar_storage_path text,
  notes text,
  archived_at timestamptz,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_babies_id_family UNIQUE (id, family_id)
);

CREATE INDEX idx_babies_family_active
  ON public.babies (family_id)
  WHERE archived_at IS NULL;

CREATE TRIGGER trg_babies_updated_at
  BEFORE UPDATE ON public.babies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.member_baby_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  family_member_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  granted_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_member_baby_access UNIQUE (family_member_id, baby_id),
  CONSTRAINT fk_mba_member_same_family
    FOREIGN KEY (family_member_id, family_id)
    REFERENCES public.family_members(id, family_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_mba_baby_same_family
    FOREIGN KEY (baby_id, family_id)
    REFERENCES public.babies(id, family_id)
    ON DELETE CASCADE
);

-- ============================================================================
-- 6. Convites de família (token salvo apenas como hash)
-- ============================================================================
CREATE TABLE public.family_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE RESTRICT,
  invited_email text NOT NULL,
  role public.family_role NOT NULL DEFAULT 'caregiver',
  all_babies_access boolean NOT NULL DEFAULT true,
  baby_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  token_hash text NOT NULL UNIQUE,
  status public.invitation_status NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  invited_by uuid NOT NULL REFERENCES public.profiles(id),
  accepted_by uuid REFERENCES public.profiles(id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_family_invitations_family_status
  ON public.family_invitations (family_id, status);

-- ============================================================================
-- 7. Eventos centrais e tabelas especializadas
-- ============================================================================
CREATE TABLE public.baby_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  event_type public.event_type NOT NULL,
  occurred_at timestamptz NOT NULL,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  updated_by uuid REFERENCES public.profiles(id),
  notes text,
  status public.event_status NOT NULL DEFAULT 'active',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id),
  idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  CONSTRAINT uq_baby_events_id_baby_family UNIQUE (id, baby_id, family_id),
  CONSTRAINT uq_baby_events_idempotency UNIQUE (family_id, idempotency_key),
  CONSTRAINT fk_baby_events_baby_same_family
    FOREIGN KEY (baby_id, family_id)
    REFERENCES public.babies(id, family_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_baby_events_end_after_start
    CHECK (ended_at IS NULL OR ended_at >= occurred_at),
  CONSTRAINT chk_baby_events_soft_delete
    CHECK (
      (status = 'active' AND deleted_at IS NULL)
      OR (status = 'deleted' AND deleted_at IS NOT NULL)
    )
);

CREATE INDEX idx_baby_events_timeline
  ON public.baby_events (family_id, baby_id, occurred_at DESC)
  WHERE status = 'active';

CREATE TRIGGER trg_baby_events_updated_at
  BEFORE UPDATE ON public.baby_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.sleep_sessions (
  event_id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  sleep_type public.sleep_type NOT NULL DEFAULT 'nap',
  location text,
  is_active boolean NOT NULL DEFAULT true,
  duration_seconds integer GENERATED ALWAYS AS (
    CASE
      WHEN ended_at IS NULL THEN NULL
      ELSE FLOOR(EXTRACT(EPOCH FROM (ended_at - started_at)))::integer
    END
  ) STORED,
  CONSTRAINT fk_sleep_event_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_sleep_non_negative
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);

-- Regra de negócio crítica: impedir dois sonos em andamento para o mesmo bebê
CREATE UNIQUE INDEX uq_one_active_sleep_per_baby
  ON public.sleep_sessions (baby_id)
  WHERE ended_at IS NULL AND is_active = true;

CREATE TABLE public.feeding_details (
  event_id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  feeding_type public.feeding_type NOT NULL,
  amount numeric(8,2) CHECK (amount IS NULL OR amount >= 0),
  unit public.feeding_unit,
  breast_side public.breast_side,
  left_duration_sec integer CHECK (left_duration_sec IS NULL OR left_duration_sec >= 0),
  right_duration_sec integer CHECK (right_duration_sec IS NULL OR right_duration_sec >= 0),
  acceptance public.feeding_acceptance,
  CONSTRAINT fk_feeding_event_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_feeding_amount_requires_unit
    CHECK (amount IS NULL OR unit IS NOT NULL)
);

CREATE TABLE public.diaper_details (
  event_id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  diaper_kind public.diaper_kind NOT NULL,
  consistency text,
  color text,
  rash_observed boolean NOT NULL DEFAULT false,
  CONSTRAINT fk_diaper_event_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE CASCADE
);

CREATE TABLE public.medication_details (
  event_id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  medication_name text NOT NULL CHECK (char_length(trim(medication_name)) >= 1),
  dose_value numeric(10,3) CHECK (dose_value IS NULL OR dose_value > 0),
  dose_unit text,
  scheduled_at timestamptz,
  administered_at timestamptz,
  administered_by uuid REFERENCES public.profiles(id),
  guidance_note text,
  CONSTRAINT fk_medication_event_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE CASCADE
);

CREATE TABLE public.health_note_details (
  event_id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  temperature_celsius numeric(4,1) CHECK (
    temperature_celsius IS NULL
    OR (temperature_celsius >= 30.0 AND temperature_celsius <= 45.0)
  ),
  symptoms text[] NOT NULL DEFAULT '{}'::text[],
  CONSTRAINT fk_health_event_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE CASCADE
);

-- ============================================================================
-- 8. Fotos privadas (apenas metadados; binários em Storage privado)
-- ============================================================================
CREATE TABLE public.event_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL,
  family_id uuid NOT NULL,
  baby_id uuid NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'baby-private-media' CHECK (storage_bucket = 'baby-private-media'),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  exif_stripped boolean NOT NULL DEFAULT true,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT fk_photo_event_same_scope
    FOREIGN KEY (event_id, baby_id, family_id)
    REFERENCES public.baby_events(id, baby_id, family_id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_event_photos_event
  ON public.event_photos (event_id)
  WHERE deleted_at IS NULL;

-- ============================================================================
-- 9. Notificações e preferências dos pais
-- ============================================================================
CREATE TABLE public.notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enabled_categories public.event_type[] NOT NULL DEFAULT ARRAY[
    'sleep',
    'feeding',
    'diaper',
    'bath',
    'medication',
    'activity',
    'health_note'
  ]::public.event_type[],
  daily_summary_enabled boolean NOT NULL DEFAULT true,
  daily_summary_hour smallint NOT NULL DEFAULT 20 CHECK (daily_summary_hour BETWEEN 0 AND 23),
  hide_sensitive_preview boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_notif_prefs_family_user UNIQUE (family_id, user_id)
);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.device_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  push_token text NOT NULL UNIQUE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.baby_events(id) ON DELETE SET NULL,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_recipient_unread
  ON public.notifications (recipient_user_id, created_at DESC)
  WHERE read_at IS NULL;

-- ============================================================================
-- 10. Trilha de auditoria imutável
-- ============================================================================
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES public.profiles(id),
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  changed_fields text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_family_created
  ON public.audit_logs (family_id, created_at DESC);
