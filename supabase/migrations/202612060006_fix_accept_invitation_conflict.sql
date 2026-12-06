-- BabyCare — Migração 0006: Remover ambiguidade de coluna em accept_family_invitation
-- usando ON CONFLICT ON CONSTRAINT uq_family_members_family_user.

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

  IF v_inv.expires_at <= now() THEN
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
