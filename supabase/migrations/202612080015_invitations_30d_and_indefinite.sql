-- BabyCare — Migração 0015: Validade de convites de até 30 dias (720h) e Indefinido (expires_at NULL)
-- 100% não-destrutiva: preserva todos os convites existentes.
-- Convites indefinidos continuam sendo de uso único, vinculados estritamente ao e-mail convidado e revogáveis a qualquer momento.

-- 1. Permite expires_at NULL para convites sem prazo de expiração (Indefinido)
ALTER TABLE public.family_invitations
  ALTER COLUMN expires_at DROP NOT NULL;

-- 2. Atualiza create_family_invitation para aceitar 1..720 horas (até 30 dias) ou NULL (Indefinido)
CREATE OR REPLACE FUNCTION public.create_family_invitation(
  p_family_id uuid,
  p_invited_email text,
  p_role public.family_role DEFAULT 'caregiver',
  p_all_babies_access boolean DEFAULT true,
  p_baby_ids uuid[] DEFAULT '{}'::uuid[],
  p_permissions jsonb DEFAULT NULL,
  p_expires_in_hours integer DEFAULT 72
)
RETURNS TABLE (
  invitation_id uuid,
  raw_token text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email text;
  v_raw_token text;
  v_token_hash text;
  v_expires_at timestamptz;
  v_inv_id uuid;
  v_perms jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_family_admin(p_family_id) THEN
    RAISE EXCEPTION 'Apenas administradores da família podem criar convites.' USING ERRCODE = '42501';
  END IF;

  v_email := lower(trim(COALESCE(p_invited_email, '')));
  IF v_email = '' OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Informe um e-mail válido para o convite.' USING ERRCODE = '22023';
  END IF;

  IF p_expires_in_hours IS NOT NULL AND (p_expires_in_hours < 1 OR p_expires_in_hours > 720) THEN
    RAISE EXCEPTION 'A validade do convite deve ficar entre 1 e 720 horas (30 dias) ou ser indefinida.' USING ERRCODE = '22023';
  END IF;

  -- Revoga eventuais convites pendentes anteriores para o mesmo e-mail na mesma família
  UPDATE public.family_invitations
  SET status = 'revoked', revoked_at = now()
  WHERE family_id = p_family_id
    AND lower(invited_email) = v_email
    AND status = 'pending';

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');
  v_expires_at := CASE
    WHEN p_expires_in_hours IS NULL THEN NULL
    ELSE now() + make_interval(hours => p_expires_in_hours)
  END;
  v_perms := COALESCE(p_permissions, public.default_permissions_for_role(p_role));

  INSERT INTO public.family_invitations (
    family_id,
    invited_email,
    role,
    all_babies_access,
    baby_ids,
    permissions,
    token_hash,
    status,
    expires_at,
    invited_by
  ) VALUES (
    p_family_id,
    v_email,
    p_role,
    CASE WHEN p_role = 'admin' THEN true ELSE COALESCE(p_all_babies_access, true) END,
    COALESCE(p_baby_ids, '{}'::uuid[]),
    v_perms,
    v_token_hash,
    'pending',
    v_expires_at,
    auth.uid()
  )
  RETURNING id INTO v_inv_id;

  INSERT INTO public.audit_logs (
    family_id,
    actor_user_id,
    entity_type,
    entity_id,
    action,
    changed_fields
  ) VALUES (
    p_family_id,
    auth.uid(),
    'family_invitations',
    v_inv_id,
    'invite_created',
    ARRAY['role', 'expires_at']
  );

  RETURN QUERY SELECT v_inv_id, v_raw_token, v_expires_at;
END;
$$;

-- 3. Atualiza preview_family_invitation para tratar expires_at NULL como não expirado (is_expired = false)
CREATE OR REPLACE FUNCTION public.preview_family_invitation(p_raw_token text)
RETURNS TABLE (
  invitation_id uuid,
  family_name text,
  role public.family_role,
  invited_email_masked text,
  expires_at timestamptz,
  status public.invitation_status,
  is_expired boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
BEGIN
  IF p_raw_token IS NULL OR char_length(trim(p_raw_token)) < 32 THEN
    RETURN;
  END IF;

  v_hash := encode(digest(trim(p_raw_token), 'sha256'), 'hex');

  RETURN QUERY
  SELECT
    fi.id,
    f.name,
    fi.role,
    CASE
      WHEN position('@' IN fi.invited_email) > 2 THEN
        left(fi.invited_email, 2) || '***' || substring(fi.invited_email FROM position('@' IN fi.invited_email))
      ELSE
        '***' || substring(fi.invited_email FROM position('@' IN fi.invited_email))
    END,
    fi.expires_at,
    fi.status,
    (fi.expires_at IS NOT NULL AND fi.expires_at <= now())
  FROM public.family_invitations fi
  JOIN public.families f ON f.id = fi.family_id
  WHERE fi.token_hash = v_hash
  LIMIT 1;
END;
$$;

-- 4. Atualiza accept_family_invitation preservando ON CONFLICT ON CONSTRAINT uq_family_members_family_user
CREATE OR REPLACE FUNCTION public.accept_family_invitation(p_raw_token text)
RETURNS TABLE (
  family_id uuid,
  family_name text,
  role public.family_role
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
#variable_conflict use_column
DECLARE
  v_user_id uuid;
  v_user_email text;
  v_hash text;
  v_inv public.family_invitations%ROWTYPE;
  v_family_name text;
  v_member_id uuid;
  v_baby_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Faça login com sua conta antes de aceitar o convite.' USING ERRCODE = '42501';
  END IF;

  SELECT lower(u.email) INTO v_user_email
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF v_user_email IS NULL THEN
    RAISE EXCEPTION 'Não foi possível validar o e-mail da conta autenticada.' USING ERRCODE = '42501';
  END IF;

  v_hash := encode(digest(trim(COALESCE(p_raw_token, '')), 'sha256'), 'hex');

  SELECT * INTO v_inv
  FROM public.family_invitations fi
  WHERE fi.token_hash = v_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Convite não encontrado ou inválido.' USING ERRCODE = 'P0002';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Este convite já foi utilizado ou revogado.' USING ERRCODE = '22023';
  END IF;

  IF v_inv.expires_at IS NOT NULL AND v_inv.expires_at <= now() THEN
    UPDATE public.family_invitations
    SET status = 'expired'
    WHERE id = v_inv.id;
    RAISE EXCEPTION 'Este convite expirou. Peça um novo convite ao responsável da família.' USING ERRCODE = '22023';
  END IF;

  IF lower(v_inv.invited_email) <> v_user_email THEN
    RAISE EXCEPTION 'Este convite foi emitido para outro endereço de e-mail. Entre com o e-mail convidado.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.profiles (id)
  VALUES (v_user_id)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.family_members (
    family_id,
    user_id,
    role,
    status,
    all_babies_access,
    permissions,
    joined_at,
    revoked_at,
    revoked_by
  ) VALUES (
    v_inv.family_id,
    v_user_id,
    v_inv.role,
    'active',
    v_inv.all_babies_access,
    v_inv.permissions,
    now(),
    NULL,
    NULL
  )
  ON CONFLICT ON CONSTRAINT uq_family_members_family_user DO UPDATE
  SET
    role = EXCLUDED.role,
    status = 'active',
    all_babies_access = EXCLUDED.all_babies_access,
    permissions = EXCLUDED.permissions,
    revoked_at = NULL,
    revoked_by = NULL,
    updated_at = now()
  RETURNING id INTO v_member_id;

  DELETE FROM public.member_baby_access
  WHERE family_member_id = v_member_id;

  IF NOT v_inv.all_babies_access AND array_length(v_inv.baby_ids, 1) IS NOT NULL THEN
    FOREACH v_baby_id IN ARRAY v_inv.baby_ids LOOP
      INSERT INTO public.member_baby_access (family_id, family_member_id, baby_id, granted_by)
      VALUES (v_inv.family_id, v_member_id, v_baby_id, v_inv.invited_by)
      ON CONFLICT ON CONSTRAINT uq_member_baby_access DO NOTHING;
    END LOOP;
  END IF;

  UPDATE public.family_invitations
  SET
    status = 'accepted',
    accepted_by = v_user_id,
    accepted_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (
    family_id,
    actor_user_id,
    entity_type,
    entity_id,
    action,
    changed_fields
  ) VALUES (
    v_inv.family_id,
    v_user_id,
    'family_invitations',
    v_inv.id,
    'invite_accepted',
    ARRAY['status', 'accepted_by']
  );

  SELECT f.name INTO v_family_name
  FROM public.families f
  WHERE f.id = v_inv.family_id;

  RETURN QUERY SELECT v_inv.family_id, v_family_name, v_inv.role;
END;
$$;
