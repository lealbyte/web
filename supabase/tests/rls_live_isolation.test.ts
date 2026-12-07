import { describe, expect, it } from "vitest";
import { createEphemeralSupabaseClient } from "../../packages/supabase-client/src/index";

const shouldRun = process.env.RUN_LIVE_RLS_TESTS === "1";

describe.skipIf(!shouldRun)(
  "Testes reais de isolamento multi-família e RLS no Supabase (Fase 2A)",
  () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

    function makeClient() {
      return createEphemeralSupabaseClient({ url, anonKey });
    }

    it("garante isolamento Família A vs Família B, aceite de convite por e-mail e revogação imediata da babá", async () => {
      const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
      const password = `BabyCare!Test#${suffix}`;
      const paiAEmail = `bc_paia_${suffix}@mailinator.com`;
      const babaAEmail = `bc_babaa_${suffix}@mailinator.com`;
      const paiBEmail = `bc_paib_${suffix}@mailinator.com`;

      const clientPaiA = makeClient();
      const clientBabaA = makeClient();
      const clientPaiB = makeClient();

      // 1. Criar 3 contas fictícias de teste
      const signUpA = await clientPaiA.auth.signUp({
        email: paiAEmail,
        password,
        options: { data: { full_name: "Pai Teste A" } },
      });
      expect(signUpA.error).toBeNull();
      expect(
        signUpA.data.session,
        "Para rodar testes RLS ao vivo sem confirmação manual de e-mail, desative temporariamente 'Confirm email' no dev.",
      ).not.toBeNull();

      const signUpBaba = await clientBabaA.auth.signUp({
        email: babaAEmail,
        password,
        options: { data: { full_name: "Babá Teste A" } },
      });
      expect(signUpBaba.error).toBeNull();
      expect(signUpBaba.data.session).not.toBeNull();

      const signUpB = await clientPaiB.auth.signUp({
        email: paiBEmail,
        password,
        options: { data: { full_name: "Pai Teste B" } },
      });
      expect(signUpB.error).toBeNull();
      expect(signUpB.data.session).not.toBeNull();

      const paiAId = signUpA.data.user!.id;
      const babaAId = signUpBaba.data.user!.id;
      const paiBId = signUpB.data.user!.id;

      // 2. Pai A cria Família A e Pai B cria Família B
      const famA = await clientPaiA
        .from("families")
        .insert({ name: `Família Teste A ${suffix}`, created_by: paiAId })
        .select("id")
        .single();
      expect(famA.error).toBeNull();
      const famAId = famA.data!.id as string;

      const famB = await clientPaiB
        .from("families")
        .insert({ name: `Família Teste B ${suffix}`, created_by: paiBId })
        .select("id")
        .single();
      expect(famB.error).toBeNull();
      const famBId = famB.data!.id as string;

      // 3. TESTE NEGATIVO: Pai B NÃO consegue ler nem alterar Família A
      const leakFamA = await clientPaiB
        .from("families")
        .select("id, name")
        .eq("id", famAId);
      expect(leakFamA.error).toBeNull();
      expect(leakFamA.data).toEqual([]);

      const hijackUpdate = await clientPaiB
        .from("families")
        .update({ name: "Invadida" })
        .eq("id", famAId)
        .select("id");
      expect(hijackUpdate.data ?? []).toEqual([]);

      // 4. Pai A gera convite para Babá A
      const invRes = await clientPaiA.rpc("create_family_invitation", {
        p_family_id: famAId,
        p_invited_email: babaAEmail,
        p_role: "caregiver",
        p_all_babies_access: true,
        p_baby_ids: [],
        p_expires_in_hours: 24,
      });
      expect(invRes.error).toBeNull();
      const rawToken = invRes.data[0].raw_token as string;

      // 5. TESTE NEGATIVO: Pai B tenta aceitar convite destinado à Babá A -> BLOQUEADO
      const wrongUserAccept = await clientPaiB.rpc("accept_family_invitation", {
        p_raw_token: rawToken,
      });
      expect(wrongUserAccept.error).not.toBeNull();

      // 6. Babá A aceita com conta própria
      const babaAccept = await clientBabaA.rpc("accept_family_invitation", {
        p_raw_token: rawToken,
      });
      expect(babaAccept.error).toBeNull();

      // Babá A lê Família A, mas NÃO lê Família B e NÃO lê audit_logs da Família A
      const babaReadA = await clientBabaA
        .from("families")
        .select("id")
        .eq("id", famAId);
      expect(babaReadA.data?.length).toBe(1);

      const babaReadB = await clientBabaA
        .from("families")
        .select("id")
        .eq("id", famBId);
      expect(babaReadB.data).toEqual([]);

      const babaReadAudit = await clientBabaA
        .from("audit_logs")
        .select("id")
        .eq("family_id", famAId);
      expect(babaReadAudit.data).toEqual([]);

      // 6.1 Etapa 3A — Multibebê + restrição por bebê específico + regras de sono no banco
      const baby1Res = await clientPaiA
        .from("babies")
        .insert({
          family_id: famAId,
          name: "Bebê Teste Sol",
          nickname: "Sol",
          created_by: paiAId,
        })
        .select("id")
        .single();
      expect(baby1Res.error).toBeNull();
      const baby1Id = baby1Res.data!.id as string;

      const baby2Res = await clientPaiA
        .from("babies")
        .insert({
          family_id: famAId,
          name: "Bebê Teste Lua",
          nickname: "Lua",
          created_by: paiAId,
        })
        .select("id")
        .single();
      expect(baby2Res.error).toBeNull();
      const baby2Id = baby2Res.data!.id as string;

      // Restringe Babá A apenas ao Bebê 1 (não pode enxergar Bebê 2!)
      const babaMemberLookup = await clientPaiA
        .from("family_members")
        .select("id, permissions")
        .eq("family_id", famAId)
        .eq("user_id", babaAId)
        .single();
      expect(babaMemberLookup.error).toBeNull();
      const babaMemberId = babaMemberLookup.data!.id as string;

      const restrictRes = await clientPaiA.rpc("update_family_member_access", {
        p_family_member_id: babaMemberId,
        p_role: "caregiver",
        p_permissions: babaMemberLookup.data!.permissions,
        p_all_babies_access: false,
      });
      expect(restrictRes.error).toBeNull();

      const grantBaby1 = await clientPaiA.from("member_baby_access").insert({
        family_id: famAId,
        family_member_id: babaMemberId,
        baby_id: baby1Id,
        granted_by: paiAId,
      });
      expect(grantBaby1.error).toBeNull();

      const babaBabies = await clientBabaA
        .from("babies")
        .select("id")
        .eq("family_id", famAId);
      expect(babaBabies.data?.map((b) => b.id)).toEqual([baby1Id]);

      // TESTE NEGATIVO: Pai B não vê nenhum bebê da Família A
      const paiBReadBabiesA = await clientPaiB
        .from("babies")
        .select("id")
        .eq("family_id", famAId);
      expect(paiBReadBabiesA.data).toEqual([]);

      // Babá A inicia sono para Bebê 1 com idempotency_key
      const idemKey = crypto.randomUUID();
      const sleep1 = await clientBabaA.rpc("record_sleep_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_started_at: "2026-12-06T23:15:00Z",
        p_ended_at: null,
        p_sleep_type: "night",
        p_location: "Berço",
        p_notes: "Dormiu tranquilo",
        p_idempotency_key: idemKey,
      });
      expect(sleep1.error).toBeNull();
      const sleep1Id = sleep1.data as string;

      // Idempotência: repetir mesma chave devolve mesmo ID sem duplicar
      const sleep1Retry = await clientBabaA.rpc("record_sleep_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_started_at: "2026-12-06T23:15:00Z",
        p_ended_at: null,
        p_sleep_type: "night",
        p_location: "Berço",
        p_notes: "Dormiu tranquilo",
        p_idempotency_key: idemKey,
      });
      expect(sleep1Retry.error).toBeNull();
      expect(sleep1Retry.data).toBe(sleep1Id);

      // TESTE NEGATIVO: bloquear segundo sono em andamento para o mesmo bebê (índice único)
      const secondOpenSleep = await clientBabaA.rpc("record_sleep_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_started_at: "2026-12-06T23:45:00Z",
        p_ended_at: null,
        p_sleep_type: "nap",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(secondOpenSleep.error).not.toBeNull();

      // TESTE NEGATIVO: Babá A NÃO consegue registrar sono no Bebê 2 (não autorizado)
      const unauthorizedBabySleep = await clientBabaA.rpc("record_sleep_event", {
        p_family_id: famAId,
        p_baby_id: baby2Id,
        p_started_at: "2026-12-06T23:15:00Z",
        p_ended_at: null,
        p_sleep_type: "night",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(unauthorizedBabySleep.error).not.toBeNull();

      // Encerrar sono cruzando meia-noite (23:15Z -> 02:45Z = 3h30 = 12600s)
      const finishRes = await clientBabaA.rpc("finish_sleep_event", {
        p_event_id: sleep1Id,
        p_ended_at: "2026-12-07T02:45:00Z",
        p_notes: "Acordou bem",
      });
      expect(finishRes.error).toBeNull();

      const sleepCheck = await clientPaiA
        .from("sleep_sessions")
        .select("duration_seconds")
        .eq("event_id", sleep1Id)
        .single();
      expect(sleepCheck.error).toBeNull();
      expect(sleepCheck.data?.duration_seconds).toBe(12600);

      // 7. Pai A revoga acesso da Babá A -> bloqueio imediato
      const revokeRes = await clientPaiA.rpc("revoke_family_member", {
        p_family_member_id: babaMemberId,
      });
      expect(revokeRes.error).toBeNull();

      const babaAfterRevoke = await clientBabaA
        .from("families")
        .select("id")
        .eq("id", famAId);
      expect(babaAfterRevoke.data).toEqual([]);

      // Autoria da Babá A e auditoria permanecem preservadas após revogação
      const eventAuthorPreserved = await clientPaiA
        .from("baby_events")
        .select("created_by")
        .eq("id", sleep1Id)
        .single();
      expect(eventAuthorPreserved.data?.created_by).toBe(babaAId);

      const auditCheck = await clientPaiA
        .from("audit_logs")
        .select("action")
        .eq("family_id", famAId);
      expect(auditCheck.error).toBeNull();
      expect((auditCheck.data ?? []).length).toBeGreaterThanOrEqual(5);
    });
  },
);
