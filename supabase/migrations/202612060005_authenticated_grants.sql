-- BabyCare — Migração 0005: Permissões mínimas de tabela (GRANT) para `authenticated`
-- com bloqueio total de tabelas privadas para `anon` (defesa em profundidade somada à RLS).

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Defesa em profundidade: usuários não autenticados (`anon`) não acessam nenhuma tabela privada
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- Permissões mínimas para usuários autenticados (cada linha continua protegida por RLS)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.families TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_baby_access TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.babies TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.baby_events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sleep_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.feeding_details TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.diaper_details TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.medication_details TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.health_note_details TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.event_photos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_push_tokens TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;

-- Auditoria imutável: somente leitura para admins (via RLS); jamais INSERT/UPDATE/DELETE direto
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

-- Helper SECURITY DEFINER para checar revogação sem depender de subconsulta direta em RLS
CREATE OR REPLACE FUNCTION public.is_revoked_family_member(p_family_id uuid)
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
      AND fm.status = 'revoked'
  );
$$;

DROP POLICY IF EXISTS families_select_member ON public.families;
CREATE POLICY families_select_member ON public.families
  FOR SELECT USING (
    public.is_active_family_member(id)
    OR (
      created_by = auth.uid()
      AND NOT public.is_revoked_family_member(id)
    )
  );
