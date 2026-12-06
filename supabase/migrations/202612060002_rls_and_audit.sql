-- BabyCare — Migração 0002: RLS obrigatória em 100% das tabelas privadas e gatilhos de auditoria

-- ============================================================================
-- 1. Funções de autorização centralizadas (SECURITY DEFINER com search_path fixo)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_active_family_member(p_family_id uuid)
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
  );
$$;

CREATE OR REPLACE FUNCTION public.is_family_admin(p_family_id uuid)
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
      AND fm.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_family_permission(p_family_id uuid, p_perm text)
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
        OR COALESCE((fm.permissions ->> p_perm)::boolean, false) = true
      )
  );
$$;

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
    JOIN public.babies b
      ON b.id = p_baby_id
     AND b.family_id = p_family_id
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

-- ============================================================================
-- 2. Ativar e forçar RLS em todas as 17 tabelas privadas
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.families FORCE ROW LEVEL SECURITY;

ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members FORCE ROW LEVEL SECURITY;

ALTER TABLE public.babies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.babies FORCE ROW LEVEL SECURITY;

ALTER TABLE public.member_baby_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_baby_access FORCE ROW LEVEL SECURITY;

ALTER TABLE public.family_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.baby_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.baby_events FORCE ROW LEVEL SECURITY;

ALTER TABLE public.sleep_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sleep_sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.feeding_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feeding_details FORCE ROW LEVEL SECURITY;

ALTER TABLE public.diaper_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diaper_details FORCE ROW LEVEL SECURITY;

ALTER TABLE public.medication_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_details FORCE ROW LEVEL SECURITY;

ALTER TABLE public.health_note_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_note_details FORCE ROW LEVEL SECURITY;

ALTER TABLE public.event_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_photos FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences FORCE ROW LEVEL SECURITY;

ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_push_tokens FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.try_parse_uuid(p_text text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN p_text::uuid
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.shares_active_family_with(p_other_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.family_members fm_me
    JOIN public.family_members fm_other
      ON fm_me.family_id = fm_other.family_id
    WHERE fm_me.user_id = auth.uid()
      AND fm_me.status = 'active'
      AND fm_other.user_id = p_other_user_id
  );
$$;

-- Garante que o criador da família vire automaticamente administrador em family_members
CREATE OR REPLACE FUNCTION public.handle_new_family_creator()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.family_members (
    family_id,
    user_id,
    role,
    status,
    all_babies_access,
    permissions
  ) VALUES (
    NEW.id,
    NEW.created_by,
    'admin',
    'active',
    true,
    '{
      "canCreateEvents": true,
      "canEditOwnEvents": true,
      "canEditAnyEvent": true,
      "canUploadPhotos": true,
      "canViewHealthNotes": true,
      "canManageBabies": true
    }'::jsonb
  )
  ON CONFLICT (family_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_families_add_creator_admin ON public.families;
CREATE TRIGGER trg_families_add_creator_admin
  AFTER INSERT ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_family_creator();

-- ============================================================================
-- 3. Políticas RLS por tabela
-- ============================================================================

-- PROFILES: próprio usuário ou membros ativos que compartilham uma mesma família
CREATE POLICY profiles_select_self_or_coworker ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.shares_active_family_with(id)
  );

CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- FAMILIES (created_by permite retorno seguro de INSERT ... RETURNING antes do membro existir)
CREATE POLICY families_select_member ON public.families
  FOR SELECT USING (
    public.is_active_family_member(id)
    OR created_by = auth.uid()
  );

CREATE POLICY families_insert_authenticated ON public.families
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());

CREATE POLICY families_update_admin ON public.families
  FOR UPDATE USING (public.is_family_admin(id))
  WITH CHECK (public.is_family_admin(id));

-- FAMILY_MEMBERS
CREATE POLICY family_members_select_member ON public.family_members
  FOR SELECT USING (public.is_active_family_member(family_id));

CREATE POLICY family_members_insert_admin_or_creator ON public.family_members
  FOR INSERT WITH CHECK (
    public.is_family_admin(family_id)
    OR (
      user_id = auth.uid()
      AND role = 'admin'
      AND EXISTS (
        SELECT 1 FROM public.families f
        WHERE f.id = family_id AND f.created_by = auth.uid()
      )
    )
  );

CREATE POLICY family_members_update_admin ON public.family_members
  FOR UPDATE USING (public.is_family_admin(family_id))
  WITH CHECK (public.is_family_admin(family_id));

-- BABIES
CREATE POLICY babies_select_authorized ON public.babies
  FOR SELECT USING (public.can_access_baby(family_id, id));

CREATE POLICY babies_insert_manage ON public.babies
  FOR INSERT WITH CHECK (
    public.has_family_permission(family_id, 'canManageBabies')
    AND created_by = auth.uid()
  );

CREATE POLICY babies_update_manage ON public.babies
  FOR UPDATE USING (public.has_family_permission(family_id, 'canManageBabies'))
  WITH CHECK (public.has_family_permission(family_id, 'canManageBabies'));

-- MEMBER_BABY_ACCESS
CREATE POLICY mba_select_member ON public.member_baby_access
  FOR SELECT USING (public.is_active_family_member(family_id));

CREATE POLICY mba_write_admin ON public.member_baby_access
  FOR ALL USING (public.is_family_admin(family_id))
  WITH CHECK (public.is_family_admin(family_id));

-- FAMILY_INVITATIONS (somente admins da família gerenciam diretamente; aceite ocorre via Edge Function/RPC)
CREATE POLICY invitations_admin_all ON public.family_invitations
  FOR ALL USING (public.is_family_admin(family_id))
  WITH CHECK (public.is_family_admin(family_id));

-- BABY_EVENTS
CREATE POLICY events_select_authorized ON public.baby_events
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      event_type <> 'health_note'
      OR public.has_family_permission(family_id, 'canViewHealthNotes')
    )
  );

CREATE POLICY events_insert_authorized ON public.baby_events
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
    AND created_by = auth.uid()
  );

CREATE POLICY events_update_authorized ON public.baby_events
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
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
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR (
        created_by = auth.uid()
        AND public.has_family_permission(family_id, 'canEditOwnEvents')
      )
    )
  );

-- TABELAS SATÉLITES DE EVENTOS (herdam autorização de família + bebê + permissão)
CREATE POLICY sleep_select ON public.sleep_sessions
  FOR SELECT USING (public.can_access_baby(family_id, baby_id));
CREATE POLICY sleep_insert ON public.sleep_sessions
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
  );
CREATE POLICY sleep_update ON public.sleep_sessions
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR public.has_family_permission(family_id, 'canEditOwnEvents')
    )
  )
  WITH CHECK (public.can_access_baby(family_id, baby_id));

CREATE POLICY feeding_select ON public.feeding_details
  FOR SELECT USING (public.can_access_baby(family_id, baby_id));
CREATE POLICY feeding_insert ON public.feeding_details
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
  );
CREATE POLICY feeding_update ON public.feeding_details
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR public.has_family_permission(family_id, 'canEditOwnEvents')
    )
  )
  WITH CHECK (public.can_access_baby(family_id, baby_id));

CREATE POLICY diaper_select ON public.diaper_details
  FOR SELECT USING (public.can_access_baby(family_id, baby_id));
CREATE POLICY diaper_insert ON public.diaper_details
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
  );
CREATE POLICY diaper_update ON public.diaper_details
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR public.has_family_permission(family_id, 'canEditOwnEvents')
    )
  )
  WITH CHECK (public.can_access_baby(family_id, baby_id));

CREATE POLICY medication_select ON public.medication_details
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
  );
CREATE POLICY medication_insert ON public.medication_details
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
  );
CREATE POLICY medication_update ON public.medication_details
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR public.has_family_permission(family_id, 'canEditOwnEvents')
    )
  )
  WITH CHECK (public.can_access_baby(family_id, baby_id));

CREATE POLICY health_select ON public.health_note_details
  FOR SELECT USING (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canViewHealthNotes')
  );
CREATE POLICY health_insert ON public.health_note_details
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canCreateEvents')
  );
CREATE POLICY health_update ON public.health_note_details
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.has_family_permission(family_id, 'canEditAnyEvent')
      OR public.has_family_permission(family_id, 'canEditOwnEvents')
    )
  )
  WITH CHECK (public.can_access_baby(family_id, baby_id));

-- EVENT_PHOTOS
CREATE POLICY photos_select_authorized ON public.event_photos
  FOR SELECT USING (public.can_access_baby(family_id, baby_id));

CREATE POLICY photos_insert_authorized ON public.event_photos
  FOR INSERT WITH CHECK (
    public.can_access_baby(family_id, baby_id)
    AND public.has_family_permission(family_id, 'canUploadPhotos')
    AND uploaded_by = auth.uid()
  );

CREATE POLICY photos_update_soft_delete ON public.event_photos
  FOR UPDATE USING (
    public.can_access_baby(family_id, baby_id)
    AND (
      public.is_family_admin(family_id)
      OR uploaded_by = auth.uid()
    )
  )
  WITH CHECK (public.can_access_baby(family_id, baby_id));

-- NOTIFICATION_PREFERENCES
CREATE POLICY notif_prefs_self ON public.notification_preferences
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_active_family_member(family_id)
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_active_family_member(family_id)
  );

-- DEVICE_PUSH_TOKENS
CREATE POLICY push_tokens_self ON public.device_push_tokens
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- NOTIFICATIONS
CREATE POLICY notifications_select_recipient ON public.notifications
  FOR SELECT USING (
    recipient_user_id = auth.uid()
    AND public.is_active_family_member(family_id)
  );

CREATE POLICY notifications_update_read ON public.notifications
  FOR UPDATE USING (
    recipient_user_id = auth.uid()
    AND public.is_active_family_member(family_id)
  )
  WITH CHECK (recipient_user_id = auth.uid());

-- AUDIT_LOGS: somente leitura para admins da família; gravação exclusiva por gatilho SECURITY DEFINER
CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT USING (public.is_family_admin(family_id));

-- ============================================================================
-- 4. Gatilhos de auditoria automática (sem armazenar conteúdo clínico excessivo)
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
BEGIN
  v_entity_id := (to_jsonb(NEW) ->> 'id')::uuid;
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

CREATE TRIGGER trg_audit_families
  AFTER INSERT OR UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER trg_audit_family_members
  AFTER INSERT OR UPDATE ON public.family_members
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER trg_audit_babies
  AFTER INSERT OR UPDATE ON public.babies
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER trg_audit_baby_events
  AFTER INSERT OR UPDATE ON public.baby_events
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER trg_audit_event_photos
  AFTER INSERT OR UPDATE ON public.event_photos
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
