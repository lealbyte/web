-- BabyCare — Migração 0014: Tornar CRM e UF do CRM opcionais no cadastro de médicos (public.doctors)
-- 100% não-destrutiva: preserva todos os médicos já cadastrados.
-- Se o CRM for informado, continua exigindo UF válida e bloqueando CRM+UF duplicado entre médicos ativos da mesma família.

ALTER TABLE public.doctors
  ALTER COLUMN crm_number DROP NOT NULL,
  ALTER COLUMN crm_state DROP NOT NULL;

ALTER TABLE public.doctors
  DROP CONSTRAINT IF EXISTS doctors_crm_number_check,
  DROP CONSTRAINT IF EXISTS doctors_crm_state_check,
  DROP CONSTRAINT IF EXISTS chk_doctors_crm_number,
  DROP CONSTRAINT IF EXISTS chk_doctors_crm_state,
  DROP CONSTRAINT IF EXISTS chk_doctors_crm_pair;

ALTER TABLE public.doctors
  ADD CONSTRAINT chk_doctors_crm_number CHECK (
    crm_number IS NULL OR char_length(btrim(crm_number)) BETWEEN 2 AND 20
  ),
  ADD CONSTRAINT chk_doctors_crm_state CHECK (
    crm_state IS NULL OR crm_state IN (
      'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
      'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
    )
  ),
  ADD CONSTRAINT chk_doctors_crm_pair CHECK (
    (crm_number IS NULL AND crm_state IS NULL)
    OR (crm_number IS NOT NULL AND crm_state IS NOT NULL)
  );

DROP INDEX IF EXISTS public.uq_doctors_active_crm_per_family;

CREATE UNIQUE INDEX uq_doctors_active_crm_per_family
  ON public.doctors (family_id, crm_state, upper(btrim(crm_number)))
  WHERE is_active = true AND crm_number IS NOT NULL AND crm_state IS NOT NULL;
