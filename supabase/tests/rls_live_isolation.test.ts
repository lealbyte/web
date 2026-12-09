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

      // 6.2 Etapa 3B — Alimentação, Fralda, Banho, Medicamento, Saúde + teste negativo canViewHealthNotes
      const feedRes = await clientBabaA.rpc("record_feeding_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T12:00:00Z",
        p_feeding_type: "bottle_formula",
        p_amount: 180,
        p_unit: "ml",
        p_acceptance: "good",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(feedRes.error).toBeNull();

      const diaperRes = await clientBabaA.rpc("record_diaper_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T12:30:00Z",
        p_diaper_kind: "both",
        p_consistency: "normal",
        p_rash_observed: false,
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(diaperRes.error).toBeNull();

      const bathRes = await clientBabaA.rpc("record_simple_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_event_type: "bath",
        p_occurred_at: "2026-12-06T18:00:00Z",
        p_subtype: "banheira",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(bathRes.error).toBeNull();

      const medRes = await clientPaiA.rpc("record_medication_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T09:00:00Z",
        p_medication_name: "Vitamina D",
        p_dose_value: 2,
        p_dose_unit: "gotas",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(medRes.error).toBeNull();

      const healthRes = await clientPaiA.rpc("record_health_note_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T10:00:00Z",
        p_temperature_celsius: 36.6,
        p_symptoms: ["nenhum"],
        p_mood: "alegre",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(healthRes.error).toBeNull();

      // TESTE NEGATIVO: retirar canViewHealthNotes da Babá A -> saúde e medicamentos ficam invisíveis por RLS!
      const noHealthPerms = {
        ...(babaMemberLookup.data!.permissions as Record<string, boolean>),
        canViewHealthNotes: false,
      };
      const disableHealthPerm = await clientPaiA.rpc(
        "update_family_member_access",
        {
          p_family_member_id: babaMemberId,
          p_role: "caregiver",
          p_permissions: noHealthPerms,
          p_all_babies_access: false,
        },
      );
      expect(disableHealthPerm.error).toBeNull();

      const babaHiddenHealth = await clientBabaA
        .from("baby_events")
        .select("id, event_type")
        .eq("baby_id", baby1Id)
        .in("event_type", ["health_note", "medication"]);
      expect(babaHiddenHealth.error).toBeNull();
      expect(babaHiddenHealth.data).toEqual([]);

      // 6.3 Etapa 4A — Storage privado, URL assinada curta, testes negativos e soft delete de foto
      const tinyPng = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      );
      const feedEventId = feedRes.data as string;
      const photoId = crypto.randomUUID();
      const validPhotoPath = `families/${famAId}/babies/${baby1Id}/events/${feedEventId}/${photoId}.png`;

      // Babá A envia foto privada para Bebê 1 autorizado
      const uploadOk = await clientBabaA.storage
        .from("baby-private-media")
        .upload(validPhotoPath, tinyPng, {
          contentType: "image/png",
          upsert: false,
        });
      expect(uploadOk.error).toBeNull();

      const photoRowRes = await clientBabaA
        .from("event_photos")
        .insert({
          id: photoId,
          family_id: famAId,
          baby_id: baby1Id,
          event_id: feedEventId,
          storage_path: validPhotoPath,
          mime_type: "image/png",
          size_bytes: tinyPng.byteLength,
          uploaded_by: babaAId,
        })
        .select("id")
        .single();
      expect(photoRowRes.error).toBeNull();

      // Pai A gera URL assinada curta (5s) e baixa HTTP 200
      const signedOk = await clientPaiA.storage
        .from("baby-private-media")
        .createSignedUrl(validPhotoPath, 5);
      expect(signedOk.error).toBeNull();
      expect(signedOk.data?.signedUrl).toBeTruthy();
      const fetchOk = await fetch(signedOk.data!.signedUrl);
      expect(fetchOk.status).toBe(200);

      // TESTE NEGATIVO: Pai B (outra família) NÃO consegue gerar URL assinada da foto da Família A
      const signedLeak = await clientPaiB.storage
        .from("baby-private-media")
        .createSignedUrl(validPhotoPath, 60);
      expect(signedLeak.error).not.toBeNull();

      // TESTE NEGATIVO: Babá A NÃO consegue subir foto para Bebê 2 (não autorizado)
      const forbiddenPath = `families/${famAId}/babies/${baby2Id}/events/${feedEventId}/${crypto.randomUUID()}.png`;
      const uploadForbidden = await clientBabaA.storage
        .from("baby-private-media")
        .upload(forbiddenPath, tinyPng, {
          contentType: "image/png",
          upsert: false,
        });
      expect(uploadForbidden.error).not.toBeNull();

      // TESTE NEGATIVO: URL assinada expirada (1s) deixa de funcionar após expirar
      const shortSigned = await clientPaiA.storage
        .from("baby-private-media")
        .createSignedUrl(validPhotoPath, 1);
      expect(shortSigned.error).toBeNull();
      await new Promise((resolve) => setTimeout(resolve, 2200));
      const fetchExpired = await fetch(shortSigned.data!.signedUrl);
      expect(fetchExpired.ok).toBe(false);

      // Soft delete de foto preserva histórico em auditoria e oculta da leitura normal
      const photo2Id = crypto.randomUUID();
      const photo2Path = `families/${famAId}/babies/${baby1Id}/events/${feedEventId}/${photo2Id}.png`;
      const upload2 = await clientPaiA.storage
        .from("baby-private-media")
        .upload(photo2Path, tinyPng, { contentType: "image/png" });
      expect(upload2.error).toBeNull();
      const row2 = await clientPaiA.from("event_photos").insert({
        id: photo2Id,
        family_id: famAId,
        baby_id: baby1Id,
        event_id: feedEventId,
        storage_path: photo2Path,
        mime_type: "image/png",
        size_bytes: tinyPng.byteLength,
        uploaded_by: paiAId,
      });
      expect(row2.error).toBeNull();
      const softDeletePhoto = await clientPaiA.rpc("soft_delete_event_photo", {
        p_photo_id: photo2Id,
      });
      expect(softDeletePhoto.error).toBeNull();

      // 6.4 Etapa 4B — Notificações automáticas aos pais, preferências, isolamento entre famílias e marcação em lote
      const paiANotifsBefore = await clientPaiA
        .from("notifications")
        .select("id, title, body, read_at, event_id")
        .eq("family_id", famAId)
        .eq("recipient_user_id", paiAId);
      expect(paiANotifsBefore.error).toBeNull();
      // Babá A registrou sono, acordou, alimentação, fralda e banho -> Pai A recebeu notificações automáticas
      expect((paiANotifsBefore.data ?? []).length).toBeGreaterThanOrEqual(4);

      // Babá A NÃO notifica a si mesma nem recebe notificações de eventos sem preferência configurada
      const babaNotifsBefore = await clientBabaA
        .from("notifications")
        .select("id")
        .eq("family_id", famAId);
      expect(babaNotifsBefore.error).toBeNull();
      expect(babaNotifsBefore.data).toEqual([]);

      // TESTE NEGATIVO: Pai B (Família B) NÃO recebe nem consegue ler notificações da Família A
      const paiBLeakNotifs = await clientPaiB
        .from("notifications")
        .select("id")
        .eq("family_id", famAId);
      expect(paiBLeakNotifs.error).toBeNull();
      expect(paiBLeakNotifs.data).toEqual([]);

      // Pai A desativa categoria 'diaper' nas preferências -> nova fralda da Babá A NÃO gera alerta
      const prefUpsert = await clientPaiA.from("notification_preferences").upsert(
        {
          family_id: famAId,
          user_id: paiAId,
          enabled_categories: ["sleep", "feeding", "bath", "medication", "activity", "health_note"],
          daily_summary_enabled: true,
          daily_summary_hour: 20,
          hide_sensitive_preview: true,
          quiet_hours_enabled: false,
          quiet_start_hour: 22,
          quiet_end_hour: 7,
        },
        { onConflict: "family_id,user_id" },
      );
      expect(prefUpsert.error).toBeNull();

      const countBeforeMutedDiaper = (paiANotifsBefore.data ?? []).length;
      const mutedDiaper = await clientBabaA.rpc("record_diaper_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T13:00:00Z",
        p_diaper_kind: "wet",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(mutedDiaper.error).toBeNull();

      const paiANotifsAfterMuted = await clientPaiA
        .from("notifications")
        .select("id")
        .eq("family_id", famAId)
        .eq("recipient_user_id", paiAId);
      expect((paiANotifsAfterMuted.data ?? []).length).toBe(countBeforeMutedDiaper);

      // Pai A marca todas as notificações como lidas via RPC SECURITY INVOKER
      const markReadRes = await clientPaiA.rpc("mark_all_notifications_read", {
        p_family_id: famAId,
      });
      expect(markReadRes.error).toBeNull();
      expect(markReadRes.data).toBeGreaterThanOrEqual(4);

      const unreadAfterMark = await clientPaiA
        .from("notifications")
        .select("id")
        .eq("family_id", famAId)
        .is("read_at", null);
      expect(unreadAfterMark.data).toEqual([]);

      // 6.5 Fase 5 — Teste negativo obrigatório (SECURITY-LGPD): usuário `viewer` (somente leitura) NÃO cria, altera, exclui nem sobe fotos
      const viewerEmail = `bc_viewera_${suffix}@mailinator.com`;
      const clientViewerA = makeClient();
      const signUpViewer = await clientViewerA.auth.signUp({
        email: viewerEmail,
        password,
        options: { data: { full_name: "Avó Teste A" } },
      });
      expect(signUpViewer.error).toBeNull();
      expect(signUpViewer.data.session).not.toBeNull();

      const viewerInvite = await clientPaiA.rpc("create_family_invitation", {
        p_family_id: famAId,
        p_invited_email: viewerEmail,
        p_role: "viewer",
        p_all_babies_access: true,
        p_baby_ids: [],
        p_expires_in_hours: 24,
      });
      expect(viewerInvite.error).toBeNull();
      const viewerAccept = await clientViewerA.rpc("accept_family_invitation", {
        p_raw_token: viewerInvite.data[0].raw_token as string,
      });
      expect(viewerAccept.error).toBeNull();

      // Positivo: viewer consegue consultar eventos da rotina normal (sono/alimentação)
      const viewerReadEvents = await clientViewerA
        .from("baby_events")
        .select("id")
        .eq("baby_id", baby1Id);
      expect(viewerReadEvents.error).toBeNull();
      expect((viewerReadEvents.data ?? []).length).toBeGreaterThanOrEqual(3);

      // Negativo 1: viewer NÃO consegue cadastrar bebê
      const viewerCreateBaby = await clientViewerA.from("babies").insert({
        family_id: famAId,
        name: "Bebê Proibido",
        created_by: signUpViewer.data.user!.id,
      });
      expect(viewerCreateBaby.error).not.toBeNull();

      // Negativo 2: viewer NÃO consegue registrar sono nem alimentação
      const viewerRecordFeed = await clientViewerA.rpc("record_feeding_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T14:00:00Z",
        p_feeding_type: "water",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(viewerRecordFeed.error).not.toBeNull();

      // Negativo 3: viewer NÃO consegue excluir evento existente
      const viewerDeleteEvent = await clientViewerA.rpc("soft_delete_baby_event", {
        p_event_id: sleep1Id,
      });
      expect(viewerDeleteEvent.error).not.toBeNull();

      // Negativo 4: viewer NÃO consegue subir foto no Storage privado
      const viewerUpload = await clientViewerA.storage
        .from("baby-private-media")
        .upload(
          `families/${famAId}/babies/${baby1Id}/events/${feedEventId}/${crypto.randomUUID()}.png`,
          tinyPng,
          { contentType: "image/png" },
        );
      expect(viewerUpload.error).not.toBeNull();

      // 6.6 Migração 0017 — Edição in-loco, imutabilidade do autor original, histórico de revisões, permissões e lock otimista
      const paiFeedRes = await clientPaiA.rpc("record_feeding_event", {
        p_family_id: famAId,
        p_baby_id: baby1Id,
        p_occurred_at: "2026-12-06T15:00:00Z",
        p_feeding_type: "bottle_formula",
        p_amount: 100,
        p_unit: "ml",
        p_acceptance: "good",
        p_notes: "Inicial Pai A",
        p_idempotency_key: crypto.randomUUID(),
      });
      expect(paiFeedRes.error).toBeNull();
      const paiFeedId = paiFeedRes.data as string;

      const paiFeedRow = await clientPaiA
        .from("baby_events")
        .select("id, updated_at, created_at")
        .eq("id", paiFeedId)
        .single();
      expect(paiFeedRow.error).toBeNull();
      const paiFeedInitialUpdatedAt = paiFeedRow.data!.updated_at as string;

      // Positivo 1: Cuidadora (Babá A) edita o PRÓPRIO evento via RPC atômica update_baby_event
      const babaFeedBefore = await clientBabaA
        .from("baby_events")
        .select("updated_at")
        .eq("id", feedEventId)
        .single();
      expect(babaFeedBefore.error).toBeNull();
      const babaFeedUpdatedAt1 = babaFeedBefore.data!.updated_at as string;

      const babaEditRes = await clientBabaA.rpc("update_baby_event", {
        p_event_id: feedEventId,
        p_expected_updated_at: babaFeedUpdatedAt1,
        p_event_type: "feeding",
        p_occurred_at: "2026-12-06T12:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Editado pela própria Babá A",
        p_details: {
          feeding_type: "bottle_formula",
          amount: 210,
          unit: "ml",
          acceptance: "good",
        },
      });
      expect(babaEditRes.error).toBeNull();
      const babaEditPayload = babaEditRes.data as {
        updated_at: string;
        revision_number: number;
        changed_fields: string[];
      };
      expect(babaEditPayload.revision_number).toBe(1);
      expect(babaEditPayload.changed_fields).toContain("notes");
      expect(babaEditPayload.changed_fields).toContain("feeding.amount");

      const feedCheckAfterBaba = await clientPaiA
        .from("baby_events")
        .select("created_by, updated_by, notes, feeding:feeding_details(amount)")
        .eq("id", feedEventId)
        .single();
      expect(feedCheckAfterBaba.error).toBeNull();
      expect(feedCheckAfterBaba.data?.created_by).toBe(babaAId);
      expect(feedCheckAfterBaba.data?.updated_by).toBe(babaAId);
      expect(feedCheckAfterBaba.data?.notes).toBe("Editado pela própria Babá A");
      const feedDetail1 = Array.isArray(feedCheckAfterBaba.data?.feeding)
        ? feedCheckAfterBaba.data?.feeding[0]
        : feedCheckAfterBaba.data?.feeding;
      expect((feedDetail1 as { amount: number })?.amount).toBe(210);

      const revCheck1 = await clientPaiA
        .from("baby_event_revisions")
        .select("revision_number, edited_by, before_snapshot, after_snapshot")
        .eq("event_id", feedEventId)
        .order("revision_number", { ascending: false });
      expect(revCheck1.error).toBeNull();
      expect(revCheck1.data?.length).toBe(1);
      expect(revCheck1.data?.[0]?.edited_by).toBe(babaAId);
      expect(
        (revCheck1.data?.[0]?.before_snapshot as { feeding?: { amount?: number } })
          ?.feeding?.amount,
      ).toBe(180);
      expect(
        (revCheck1.data?.[0]?.after_snapshot as { feeding?: { amount?: number } })
          ?.feeding?.amount,
      ).toBe(210);

      // Positivo 2: Administrador (Pai A) edita evento da Babá A -> autor original (babaAId) permanece intacto!
      const babaFeedUpdatedAt2 = babaEditPayload.updated_at;
      const paiEditBabaEventRes = await clientPaiA.rpc("update_baby_event", {
        p_event_id: feedEventId,
        p_expected_updated_at: babaFeedUpdatedAt2,
        p_event_type: "feeding",
        p_occurred_at: "2026-12-06T12:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Revisado pelo Pai A",
        p_details: {
          feeding_type: "bottle_formula",
          amount: 220,
          unit: "ml",
          acceptance: "good",
        },
      });
      expect(paiEditBabaEventRes.error).toBeNull();
      const paiEditPayload = paiEditBabaEventRes.data as {
        revision_number: number;
      };
      expect(paiEditPayload.revision_number).toBe(2);

      const feedCheckAfterPai = await clientPaiA
        .from("baby_events")
        .select("created_by, updated_by, notes")
        .eq("id", feedEventId)
        .single();
      expect(feedCheckAfterPai.error).toBeNull();
      expect(feedCheckAfterPai.data?.created_by).toBe(babaAId);
      expect(feedCheckAfterPai.data?.updated_by).toBe(paiAId);
      expect(feedCheckAfterPai.data?.notes).toBe("Revisado pelo Pai A");

      const revCheck2 = await clientPaiA
        .from("baby_event_revisions")
        .select("revision_number, edited_by")
        .eq("event_id", feedEventId)
        .order("revision_number", { ascending: false });
      expect(revCheck2.error).toBeNull();
      expect(revCheck2.data?.length).toBe(2);
      expect(revCheck2.data?.[0]?.revision_number).toBe(2);
      expect(revCheck2.data?.[0]?.edited_by).toBe(paiAId);
      expect(revCheck2.data?.[1]?.revision_number).toBe(1);
      expect(revCheck2.data?.[1]?.edited_by).toBe(babaAId);

      // Negativo 1: Conflito de edição simultânea (lock otimista 40001 / CONCURRENT_EDIT_CONFLICT)
      const staleConflictRes = await clientPaiA.rpc("update_baby_event", {
        p_event_id: feedEventId,
        p_expected_updated_at: babaFeedUpdatedAt1,
        p_event_type: "feeding",
        p_occurred_at: "2026-12-06T12:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Tentativa obsoleta",
        p_details: {
          feeding_type: "bottle_formula",
          amount: 250,
          unit: "ml",
          acceptance: "good",
        },
      });
      expect(staleConflictRes.error).not.toBeNull();
      expect(
        staleConflictRes.error?.code === "40001" ||
          staleConflictRes.error?.message.includes("CONCURRENT_EDIT_CONFLICT"),
      ).toBe(true);

      // Negativo 2: Cuidadora NÃO edita evento de outro responsável (RPC nem UPDATE direto em baby_events/feeding_details)
      const babaEditPaiEvent = await clientBabaA.rpc("update_baby_event", {
        p_event_id: paiFeedId,
        p_expected_updated_at: paiFeedInitialUpdatedAt,
        p_event_type: "feeding",
        p_occurred_at: "2026-12-06T15:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Invasão RPC",
        p_details: {
          feeding_type: "bottle_formula",
          amount: 150,
          unit: "ml",
          acceptance: "good",
        },
      });
      expect(babaEditPaiEvent.error).not.toBeNull();

      const babaDirectUpdateParent = await clientBabaA
        .from("baby_events")
        .update({ notes: "Invasão direta" })
        .eq("id", paiFeedId)
        .select("id");
      expect(babaDirectUpdateParent.data ?? []).toEqual([]);

      const babaDirectUpdateDetail = await clientBabaA
        .from("feeding_details")
        .update({ amount: 999 })
        .eq("event_id", paiFeedId)
        .select("event_id");
      expect(babaDirectUpdateDetail.data ?? []).toEqual([]);

      // Negativo 3: Cuidadora sem canViewHealthNotes NÃO lê revisões nem edita evento de medicamento
      const medEventId = medRes.data as string;
      const medBefore = await clientPaiA
        .from("baby_events")
        .select("updated_at")
        .eq("id", medEventId)
        .single();
      expect(medBefore.error).toBeNull();
      const medUpdatedAt = medBefore.data!.updated_at as string;

      const paiEditMed = await clientPaiA.rpc("update_baby_event", {
        p_event_id: medEventId,
        p_expected_updated_at: medUpdatedAt,
        p_event_type: "medication",
        p_occurred_at: "2026-12-06T09:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Ajuste médico de dose",
        p_details: {
          medication_name: "Vitamina D",
          dose_value: 3,
          dose_unit: "gotas",
          scheduled_at: null,
          administered_at: "2026-12-06T09:00:00Z",
          guidance_note: null,
        },
      });
      expect(paiEditMed.error).toBeNull();

      const babaHiddenMedRevisions = await clientBabaA
        .from("baby_event_revisions")
        .select("id")
        .eq("event_id", medEventId);
      expect(babaHiddenMedRevisions.error).toBeNull();
      expect(babaHiddenMedRevisions.data).toEqual([]);

      const babaEditMed = await clientBabaA.rpc("update_baby_event", {
        p_event_id: medEventId,
        p_expected_updated_at: (paiEditMed.data as { updated_at: string })
          .updated_at,
        p_event_type: "medication",
        p_occurred_at: "2026-12-06T09:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Bloqueado",
        p_details: {
          medication_name: "Vitamina D",
          dose_value: 5,
          dose_unit: "gotas",
          scheduled_at: null,
          administered_at: "2026-12-06T09:00:00Z",
          guidance_note: null,
        },
      });
      expect(babaEditMed.error).not.toBeNull();

      // Negativo 4: Usuário viewer NÃO edita via RPC nem via UPDATE direto
      const viewerEditRpc = await clientViewerA.rpc("update_baby_event", {
        p_event_id: paiFeedId,
        p_expected_updated_at: paiFeedInitialUpdatedAt,
        p_event_type: "feeding",
        p_occurred_at: "2026-12-06T15:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Viewer hack",
        p_details: {
          feeding_type: "bottle_formula",
          amount: 110,
          unit: "ml",
          acceptance: "good",
        },
      });
      expect(viewerEditRpc.error).not.toBeNull();

      const viewerEditDirect = await clientViewerA
        .from("baby_events")
        .update({ notes: "Viewer hack" })
        .eq("id", paiFeedId)
        .select("id");
      expect(viewerEditDirect.data ?? []).toEqual([]);

      // Negativo 5: Outra família (Pai B) NÃO lê revisões nem edita eventos da Família A
      const paiBReadRevs = await clientPaiB
        .from("baby_event_revisions")
        .select("id")
        .eq("family_id", famAId);
      expect(paiBReadRevs.error).toBeNull();
      expect(paiBReadRevs.data).toEqual([]);

      const paiBEditA = await clientPaiB.rpc("update_baby_event", {
        p_event_id: paiFeedId,
        p_expected_updated_at: paiFeedInitialUpdatedAt,
        p_event_type: "feeding",
        p_occurred_at: "2026-12-06T15:00:00Z",
        p_ended_at: null,
        p_subtype: null,
        p_notes: "Outro pai hack",
        p_details: {
          feeding_type: "bottle_formula",
          amount: 110,
          unit: "ml",
          acceptance: "good",
        },
      });
      expect(paiBEditA.error).not.toBeNull();

      // Negativo 6: Trigger de imutabilidade bloqueia alteração de created_by e created_at mesmo pelo admin
      const hijackCreatedBy = await clientPaiA
        .from("baby_events")
        .update({ created_by: babaAId })
        .eq("id", paiFeedId);
      expect(hijackCreatedBy.error).not.toBeNull();

      const hijackCreatedAt = await clientPaiA
        .from("baby_events")
        .update({ created_at: "2020-01-01T00:00:00Z" })
        .eq("id", paiFeedId);
      expect(hijackCreatedAt.error).not.toBeNull();

      // Negativo 7: Escrita direta em baby_event_revisions bloqueada para usuários autenticados
      const directInsertRevision = await clientPaiA
        .from("baby_event_revisions")
        .insert({
          event_id: paiFeedId,
          family_id: famAId,
          baby_id: baby1Id,
          revision_number: 99,
          edited_by: paiAId,
          changed_fields: ["notes"],
          before_snapshot: {},
          after_snapshot: {},
        });
      expect(directInsertRevision.error).not.toBeNull();

      // Positivo + Negativo 8: Saúde (baby_appointments) — updated_by, lock otimista, imutabilidade de created_by e bloqueio externo/viewer
      const apptInsert = await clientPaiA
        .from("baby_appointments")
        .insert({
          family_id: famAId,
          baby_id: baby1Id,
          title: "Pediatria inicial",
          scheduled_at: "2026-12-20T14:00:00Z",
          idempotency_key: crypto.randomUUID(),
          created_by: paiAId,
        })
        .select("id, updated_at")
        .single();
      expect(apptInsert.error).toBeNull();
      const apptId = apptInsert.data!.id as string;
      const apptInitialUpdatedAt = apptInsert.data!.updated_at as string;

      const apptUpdateOk = await clientPaiA
        .from("baby_appointments")
        .update({ title: "Pediatria revisada", updated_by: paiAId })
        .eq("id", apptId)
        .eq("family_id", famAId)
        .eq("updated_at", apptInitialUpdatedAt)
        .select("id, created_by, updated_by");
      expect(apptUpdateOk.error).toBeNull();
      expect(apptUpdateOk.data?.length).toBe(1);
      expect(apptUpdateOk.data?.[0]?.created_by).toBe(paiAId);
      expect(apptUpdateOk.data?.[0]?.updated_by).toBe(paiAId);

      // Tentativa com updated_at obsoleto deve retornar [] (lock otimista bloqueia sobrescrita)
      const apptStaleUpdate = await clientPaiA
        .from("baby_appointments")
        .update({ title: "Sobrescrita obsoleta", updated_by: paiAId })
        .eq("id", apptId)
        .eq("family_id", famAId)
        .eq("updated_at", apptInitialUpdatedAt)
        .select("id");
      expect(apptStaleUpdate.error).toBeNull();
      expect(apptStaleUpdate.data).toEqual([]);

      // Trigger de imutabilidade impede alteração de created_by em baby_appointments
      const apptImmutableAuthor = await clientPaiA
        .from("baby_appointments")
        .update({ created_by: babaAId })
        .eq("id", apptId);
      expect(apptImmutableAuthor.error).not.toBeNull();

      // Outra família e viewer não conseguem alterar a consulta
      const apptPaiBUpdate = await clientPaiB
        .from("baby_appointments")
        .update({ title: "Invasão Família B" })
        .eq("id", apptId)
        .select("id");
      expect(apptPaiBUpdate.data ?? []).toEqual([]);

      const apptViewerUpdate = await clientViewerA
        .from("baby_appointments")
        .update({ title: "Invasão Viewer" })
        .eq("id", apptId)
        .select("id");
      expect(apptViewerUpdate.data ?? []).toEqual([]);

      // 7. Pai A revoga acesso da Babá A -> bloqueio imediato no banco E no Storage
      const revokeRes = await clientPaiA.rpc("revoke_family_member", {
        p_family_member_id: babaMemberId,
      });
      expect(revokeRes.error).toBeNull();

      const babaAfterRevoke = await clientBabaA
        .from("families")
        .select("id")
        .eq("id", famAId);
      expect(babaAfterRevoke.data).toEqual([]);

      // TESTE NEGATIVO: Babá A revogada perde imediatamente acesso até à foto que ela mesma subiu
      const revokedSigned = await clientBabaA.storage
        .from("baby-private-media")
        .createSignedUrl(validPhotoPath, 60);
      expect(revokedSigned.error).not.toBeNull();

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
      expect((auditCheck.data ?? []).length).toBeGreaterThanOrEqual(8);
    }, 50_000);
  },
);
