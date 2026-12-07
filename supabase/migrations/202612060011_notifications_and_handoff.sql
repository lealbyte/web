-- BabyCare — Migração 0011: Notificações automáticas aos pais/responsáveis,
-- horário de silêncio nas preferências, marcação em lote e Realtime para notificações.

-- 1. Campos aditivos de horário de silêncio em notification_preferences
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS quiet_hours_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quiet_start_hour smallint NOT NULL DEFAULT 22,
  ADD COLUMN IF NOT EXISTS quiet_end_hour smallint NOT NULL DEFAULT 7;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_notif_quiet_hours_range'
  ) THEN
    ALTER TABLE public.notification_preferences
      ADD CONSTRAINT chk_notif_quiet_hours_range
      CHECK (quiet_start_hour BETWEEN 0 AND 23 AND quiet_end_hour BETWEEN 0 AND 23);
  END IF;
END;
$$;

-- 2. Função de despacho automático de notificações respeitando permissões,
-- acesso por bebê, preferências de categoria, privacidade e horário de silêncio.
CREATE OR REPLACE FUNCTION public.dispatch_event_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_baby_name text;
  v_family_tz text;
  v_author_name text;
  v_author_rel text;
  v_author_label text;
  v_category_label text;
  v_event_time_local text;
  v_local_hour integer;
  v_is_wake_up boolean := false;
  v_rec record;
  v_in_quiet_hours boolean;
  v_title text;
  v_body text;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT (
      NEW.event_type = 'sleep'
      AND OLD.ended_at IS NULL
      AND NEW.ended_at IS NOT NULL
    ) THEN
      RETURN NEW;
    END IF;
    v_is_wake_up := true;
    v_actor_id := COALESCE(NEW.updated_by, auth.uid(), NEW.created_by);
  ELSE
    v_actor_id := NEW.created_by;
  END IF;

  SELECT COALESCE(NULLIF(trim(b.nickname), ''), b.name)
    INTO v_baby_name
  FROM public.babies b
  WHERE b.id = NEW.baby_id;

  SELECT COALESCE(NULLIF(trim(f.default_timezone), ''), 'America/Sao_Paulo')
    INTO v_family_tz
  FROM public.families f
  WHERE f.id = NEW.family_id;

  SELECT COALESCE(NULLIF(trim(p.full_name), ''), 'Responsável')
    INTO v_author_name
  FROM public.profiles p
  WHERE p.id = v_actor_id;

  SELECT NULLIF(trim(fm.relationship_label), '')
    INTO v_author_rel
  FROM public.family_members fm
  WHERE fm.family_id = NEW.family_id
    AND fm.user_id = v_actor_id
  LIMIT 1;

  v_author_label := CASE
    WHEN v_author_rel IS NOT NULL THEN v_author_rel || ' (' || v_author_name || ')'
    ELSE v_author_name
  END;

  v_category_label := CASE NEW.event_type
    WHEN 'sleep' THEN CASE WHEN v_is_wake_up THEN 'Acordou' ELSE 'Sono' END
    WHEN 'feeding' THEN 'Alimentação'
    WHEN 'diaper' THEN 'Fralda'
    WHEN 'bath' THEN 'Banho'
    WHEN 'medication' THEN 'Medicamento'
    WHEN 'activity' THEN 'Atividade'
    WHEN 'health_note' THEN 'Saúde / Observação'
    ELSE 'Rotina'
  END;

  v_event_time_local := to_char(
    (CASE WHEN v_is_wake_up THEN NEW.ended_at ELSE NEW.occurred_at END) AT TIME ZONE v_family_tz,
    'HH24:MI'
  );
  v_local_hour := EXTRACT(HOUR FROM (now() AT TIME ZONE v_family_tz))::integer;

  FOR v_rec IN
    SELECT
      fm.user_id,
      fm.role,
      fm.all_babies_access,
      fm.permissions,
      np.id AS pref_id,
      COALESCE(
        np.enabled_categories,
        ARRAY['sleep', 'feeding', 'diaper', 'bath', 'medication', 'activity', 'health_note']::public.event_type[]
      ) AS enabled_categories,
      COALESCE(np.hide_sensitive_preview, true) AS hide_sensitive_preview,
      COALESCE(np.quiet_hours_enabled, false) AS quiet_hours_enabled,
      COALESCE(np.quiet_start_hour, 22) AS quiet_start_hour,
      COALESCE(np.quiet_end_hour, 7) AS quiet_end_hour
    FROM public.family_members fm
    LEFT JOIN public.notification_preferences np
      ON np.family_id = fm.family_id
      AND np.user_id = fm.user_id
    WHERE fm.family_id = NEW.family_id
      AND fm.status = 'active'
      AND fm.user_id <> v_actor_id
      -- Pais/admins recebem por padrão; demais membros apenas se configurarem preferências
      AND (fm.role = 'admin' OR np.id IS NOT NULL)
      -- Verifica autorização de acesso ao bebê específico
      AND (
        fm.role = 'admin'
        OR fm.all_babies_access = true
        OR EXISTS (
          SELECT 1
          FROM public.member_baby_access mba
          WHERE mba.family_member_id = fm.id
            AND mba.baby_id = NEW.baby_id
            AND mba.family_id = NEW.family_id
        )
      )
      -- Respeita permissão de visualização de saúde e medicamentos
      AND (
        NEW.event_type NOT IN ('health_note', 'medication')
        OR fm.role = 'admin'
        OR COALESCE((fm.permissions ->> 'canViewHealthNotes')::boolean, false) = true
      )
  LOOP
    -- Categoria desativada pelo responsável
    IF NOT (NEW.event_type = ANY(v_rec.enabled_categories)) THEN
      CONTINUE;
    END IF;

    -- Horário de silêncio
    v_in_quiet_hours := false;
    IF v_rec.quiet_hours_enabled THEN
      IF v_rec.quiet_start_hour = v_rec.quiet_end_hour THEN
        v_in_quiet_hours := false;
      ELSIF v_rec.quiet_start_hour < v_rec.quiet_end_hour THEN
        v_in_quiet_hours := (v_local_hour >= v_rec.quiet_start_hour AND v_local_hour < v_rec.quiet_end_hour);
      ELSE
        v_in_quiet_hours := (v_local_hour >= v_rec.quiet_start_hour OR v_local_hour < v_rec.quiet_end_hour);
      END IF;
    END IF;

    IF v_in_quiet_hours THEN
      CONTINUE;
    END IF;

    -- Proteção de privacidade para eventos sensíveis (LGPD)
    IF v_rec.hide_sensitive_preview AND NEW.event_type IN ('health_note', 'medication') THEN
      v_title := 'Atualização privada · ' || COALESCE(v_baby_name, 'Bebê');
      v_body := v_author_label || ' registrou uma atualização de rotina às ' || v_event_time_local || '. Abra o BabyCare para ver.';
    ELSIF v_is_wake_up THEN
      v_title := COALESCE(v_baby_name, 'Bebê') || ' acordou';
      v_body := v_author_label || ' encerrou o sono às ' || v_event_time_local || '.';
    ELSIF NEW.event_type = 'sleep' AND NEW.ended_at IS NULL THEN
      v_title := COALESCE(v_baby_name, 'Bebê') || ' começou a dormir';
      v_body := v_author_label || ' iniciou o registro de sono às ' || v_event_time_local || '.';
    ELSE
      v_title := v_category_label || ' · ' || COALESCE(v_baby_name, 'Bebê');
      v_body := v_author_label || ' registrou ' || lower(v_category_label) || ' às ' || v_event_time_local || '.';
    END IF;

    INSERT INTO public.notifications (
      family_id,
      recipient_user_id,
      event_id,
      title,
      body
    ) VALUES (
      NEW.family_id,
      v_rec.user_id,
      NEW.id,
      v_title,
      v_body
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_baby_events_notify_insert ON public.baby_events;
CREATE TRIGGER trg_baby_events_notify_insert
  AFTER INSERT ON public.baby_events
  FOR EACH ROW
  EXECUTE FUNCTION public.dispatch_event_notifications();

DROP TRIGGER IF EXISTS trg_baby_events_notify_wakeup ON public.baby_events;
CREATE TRIGGER trg_baby_events_notify_wakeup
  AFTER UPDATE OF ended_at ON public.baby_events
  FOR EACH ROW
  WHEN (OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL AND NEW.event_type = 'sleep')
  EXECUTE FUNCTION public.dispatch_event_notifications();

-- 3. Marcar todas as notificações da família como lidas (SECURITY INVOKER sob RLS)
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read(p_family_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.notifications
  SET read_at = now()
  WHERE family_id = p_family_id
    AND recipient_user_id = auth.uid()
    AND read_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read(uuid) TO authenticated;

-- 4. Adicionar public.notifications à publicação supabase_realtime (idempotente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;
