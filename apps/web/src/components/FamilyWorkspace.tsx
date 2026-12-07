"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  DEFAULT_ROLE_PERMISSIONS,
  FAMILY_ROLE_LABELS_PT_BR,
  type AuditLogRecord,
  type BabyRecord,
  type FamilyInvitationRecord,
  type FamilyMemberRecord,
  type FamilyPermissions,
  type FamilyRecord,
  type FamilyRole,
  type MemberBabyAccessRecord,
  type ProfileRecord,
  type SleepEventRecord,
} from "@babycare/types";
import {
  BRAZILIAN_TIMEZONES,
  DEFAULT_FAMILY_TIMEZONE,
  createFamilySchema,
  createInvitationSchema,
  updateProfileSchema,
} from "@babycare/validation";
import { formatDateTimeBR } from "@babycare/domain";
import { BabiesSection } from "@/components/BabiesSection";
import { SleepSection } from "@/components/SleepSection";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

export interface UserFamilyMembership {
  family: FamilyRecord;
  role: FamilyRole;
  permissions: FamilyPermissions;
  allBabiesAccess: boolean;
}

interface FamilyWorkspaceProps {
  userId: string;
  userEmail: string;
  profile: ProfileRecord;
  memberships: UserFamilyMembership[];
  activeFamilyId: string | null;
  babies: BabyRecord[];
  activeBabyId: string | null;
  memberBabyAccess: MemberBabyAccessRecord[];
  sleepEvents: SleepEventRecord[];
  members: FamilyMemberRecord[];
  invitations: FamilyInvitationRecord[];
  auditLogs: AuditLogRecord[];
}

const PERMISSION_LABELS: Array<{ key: keyof FamilyPermissions; label: string }> = [
  { key: "canCreateEvents", label: "Registrar eventos (sono, mamada, fralda)" },
  { key: "canEditOwnEvents", label: "Editar próprios registros" },
  { key: "canEditAnyEvent", label: "Editar registros de outros participantes" },
  { key: "canUploadPhotos", label: "Enviar fotos privadas" },
  { key: "canViewHealthNotes", label: "Ver medicamentos e observações de saúde" },
  { key: "canManageBabies", label: "Cadastrar e arquivar bebês" },
];

const AUDIT_ACTION_LABELS: Record<string, string> = {
  create: "Criação",
  update: "Alteração",
  invite_created: "Convite criado",
  invite_accepted: "Convite aceito",
  invite_revoked: "Convite revogado",
};

const INVITATION_STATUS_LABELS: Record<string, string> = {
  pending: "Pendente",
  accepted: "Aceito",
  revoked: "Revogado",
  expired: "Expirado",
};

export function FamilyWorkspace({
  userId,
  userEmail,
  profile,
  memberships,
  activeFamilyId,
  babies,
  activeBabyId,
  memberBabyAccess,
  sleepEvents,
  members,
  invitations,
  auditLogs,
}: FamilyWorkspaceProps) {
  const router = useRouter();
  const activeMembership =
    memberships.find((m) => m.family.id === activeFamilyId) ??
    memberships[0] ??
    null;

  const activeBabies = babies.filter((b) => !b.archived_at);
  const selectedBaby =
    activeBabies.find((b) => b.id === activeBabyId) ?? activeBabies[0] ?? null;

  const isAdmin = activeMembership?.role === "admin";
  const canManageBabies = Boolean(
    isAdmin || activeMembership?.permissions.canManageBabies,
  );
  const displayTimezone =
    activeMembership?.family.default_timezone ??
    profile.preferred_timezone ??
    DEFAULT_FAMILY_TIMEZONE;

  const [activeTab, setActiveTab] = useState<
    "sleep" | "babies" | "family" | "audit" | "profile"
  >(selectedBaby ? "sleep" : activeMembership ? "babies" : "family");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Criar família
  const [showNewFamilyForm, setShowNewFamilyForm] = useState(
    memberships.length === 0,
  );
  const [newFamilyName, setNewFamilyName] = useState("");
  const [newFamilyTz, setNewFamilyTz] = useState<string>(DEFAULT_FAMILY_TIMEZONE);
  const [creatingFamily, setCreatingFamily] = useState(false);

  // Perfil
  const [fullName, setFullName] = useState(profile.full_name);
  const [preferredTz, setPreferredTz] = useState(
    profile.preferred_timezone || DEFAULT_FAMILY_TIMEZONE,
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Convidar participante
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<FamilyRole>("caregiver");
  const [inviteHours, setInviteHours] = useState<number>(72);
  const [invitePerms, setInvitePerms] = useState<FamilyPermissions>({
    ...DEFAULT_ROLE_PERMISSIONS.caregiver,
  });
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(
    null,
  );
  const [copiedLink, setCopiedLink] = useState(false);

  // Edição de permissões + acesso por bebê específico
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<FamilyRole>("caregiver");
  const [editAllBabiesAccess, setEditAllBabiesAccess] = useState(true);
  const [editSelectedBabyIds, setEditSelectedBabyIds] = useState<string[]>([]);
  const [editPerms, setEditPerms] = useState<FamilyPermissions>({
    ...DEFAULT_ROLE_PERMISSIONS.caregiver,
  });
  const [savingMember, setSavingMember] = useState(false);

  const [confirmRevokeMemberId, setConfirmRevokeMemberId] = useState<
    string | null
  >(null);
  const [confirmRevokeInviteId, setConfirmRevokeInviteId] = useState<
    string | null
  >(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  function handleFeedback(type: "success" | "error", text: string) {
    setFeedback({ type, text });
  }

  function showSuccess(text: string) {
    setFeedback({ type: "success", text });
  }

  function showError(text: string) {
    setFeedback({ type: "error", text });
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/entrar");
    router.refresh();
  }

  function handleFamilySwitch(familyId: string) {
    setGeneratedInviteUrl(null);
    setFeedback(null);
    router.push(`/app?familia=${encodeURIComponent(familyId)}`);
  }

  function handleBabySwitch(babyId: string) {
    if (!activeMembership) return;
    setFeedback(null);
    router.push(
      `/app?familia=${encodeURIComponent(activeMembership.family.id)}&bebe=${encodeURIComponent(babyId)}`,
    );
  }

  async function handleCreateFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const parsed = createFamilySchema.safeParse({
      name: newFamilyName,
      defaultTimezone: newFamilyTz,
    });
    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? "Nome da família inválido.");
      return;
    }

    setCreatingFamily(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase
        .from("families")
        .insert({
          name: parsed.data.name,
          default_timezone: parsed.data.defaultTimezone,
          created_by: userId,
        })
        .select("id")
        .single();

      if (error) {
        showError(translateAuthError(error.message));
        return;
      }

      setNewFamilyName("");
      setShowNewFamilyForm(false);
      showSuccess("Família criada com sucesso! Você foi definido como administrador.");
      router.push(`/app?familia=${encodeURIComponent(data.id)}`);
      router.refresh();
    } catch {
      showError("Erro inesperado ao criar a família.");
    } finally {
      setCreatingFamily(false);
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const parsed = updateProfileSchema.safeParse({
      fullName,
      preferredTimezone: preferredTz,
    });
    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? "Verifique os dados do perfil.");
      return;
    }

    setSavingProfile(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: parsed.data.fullName,
          preferred_timezone: parsed.data.preferredTimezone,
        })
        .eq("id", userId);

      if (error) {
        showError(translateAuthError(error.message));
        return;
      }

      showSuccess("Perfil atualizado com sucesso.");
      router.refresh();
    } catch {
      showError("Erro inesperado ao atualizar o perfil.");
    } finally {
      setSavingProfile(false);
    }
  }

  function handleInviteRoleChange(role: FamilyRole) {
    setInviteRole(role);
    setInvitePerms({ ...DEFAULT_ROLE_PERMISSIONS[role] });
  }

  async function handleCreateInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeMembership) return;
    setFeedback(null);
    setGeneratedInviteUrl(null);
    setCopiedLink(false);

    const parsed = createInvitationSchema.safeParse({
      familyId: activeMembership.family.id,
      invitedEmail: inviteEmail,
      role: inviteRole,
      allBabiesAccess: true,
      permissions: invitePerms,
      expiresInHours: inviteHours,
    });

    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? "Verifique os dados do convite.");
      return;
    }

    setCreatingInvite(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.rpc("create_family_invitation", {
        p_family_id: parsed.data.familyId,
        p_invited_email: parsed.data.invitedEmail,
        p_role: parsed.data.role,
        p_all_babies_access: parsed.data.allBabiesAccess,
        p_baby_ids: [],
        p_permissions: parsed.data.permissions,
        p_expires_in_hours: parsed.data.expiresInHours,
      });

      if (error) {
        showError(translateAuthError(error.message));
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      const rawToken = row?.raw_token as string | undefined;
      if (rawToken) {
        setGeneratedInviteUrl(`${window.location.origin}/convite/${rawToken}`);
      }
      setInviteEmail("");
      showSuccess(
        "Convite criado! Copie o link abaixo e envie para a pessoa convidada.",
      );
      router.refresh();
    } catch {
      showError("Erro inesperado ao gerar o convite.");
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleCopyInviteLink() {
    if (!generatedInviteUrl) return;
    try {
      await navigator.clipboard.writeText(generatedInviteUrl);
      setCopiedLink(true);
    } catch {
      showError("Não foi possível copiar automaticamente. Selecione e copie o link manualmente.");
    }
  }

  function startEditMember(member: FamilyMemberRecord) {
    setEditingMemberId(member.id);
    setEditRole(member.role);
    setEditAllBabiesAccess(member.all_babies_access);
    setEditSelectedBabyIds(
      memberBabyAccess
        .filter((row) => row.family_member_id === member.id)
        .map((row) => row.baby_id),
    );
    setEditPerms({
      ...DEFAULT_ROLE_PERMISSIONS[member.role],
      ...member.permissions,
    });
    setConfirmRevokeMemberId(null);
  }

  async function handleSaveMemberAccess(memberId: string) {
    if (!activeMembership) return;
    setFeedback(null);
    setSavingMember(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const effectiveAllBabies = editRole === "admin" ? true : editAllBabiesAccess;

      const { error } = await supabase.rpc("update_family_member_access", {
        p_family_member_id: memberId,
        p_role: editRole,
        p_permissions: editPerms,
        p_all_babies_access: effectiveAllBabies,
      });

      if (error) {
        showError(translateAuthError(error.message));
        return;
      }

      // Atualiza acesso granular por bebê quando restrito a bebês específicos
      await supabase
        .from("member_baby_access")
        .delete()
        .eq("family_member_id", memberId);

      if (!effectiveAllBabies && editSelectedBabyIds.length > 0) {
        const rows = editSelectedBabyIds.map((babyId) => ({
          family_id: activeMembership.family.id,
          family_member_id: memberId,
          baby_id: babyId,
          granted_by: userId,
        }));
        const { error: mbaError } = await supabase
          .from("member_baby_access")
          .insert(rows);
        if (mbaError) {
          showError(translateAuthError(mbaError.message));
          return;
        }
      }

      setEditingMemberId(null);
      showSuccess("Permissões e bebês autorizados atualizados.");
      router.refresh();
    } catch {
      showError("Erro inesperado ao atualizar permissões.");
    } finally {
      setSavingMember(false);
    }
  }

  async function handleConfirmRevokeMember(memberId: string) {
    setFeedback(null);
    setBusyActionId(memberId);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("revoke_family_member", {
        p_family_member_id: memberId,
      });

      if (error) {
        showError(translateAuthError(error.message));
        return;
      }

      setConfirmRevokeMemberId(null);
      showSuccess(
        "Acesso revogado imediatamente. O histórico de registros antigos permanece preservado.",
      );
      router.refresh();
    } catch {
      showError("Erro inesperado ao revogar o participante.");
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleConfirmRevokeInvite(invitationId: string) {
    setFeedback(null);
    setBusyActionId(invitationId);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("revoke_family_invitation", {
        p_invitation_id: invitationId,
      });

      if (error) {
        showError(translateAuthError(error.message));
        return;
      }

      setConfirmRevokeInviteId(null);
      showSuccess("Convite revogado com sucesso.");
      router.refresh();
    } catch {
      showError("Erro inesperado ao revogar convite.");
    } finally {
      setBusyActionId(null);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
      <div className="space-y-6">
        {/* Barra superior com contexto SEMPRE claro de Família + Bebê selecionados */}
        <header className="rounded-2xl border border-[#e5e0d8] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#2e6f6d]">
                BabyCare · Painel Privado
              </p>
              <p className="mt-0.5 text-sm text-[#52606d]">
                Conta:{" "}
                <strong className="text-[#1f2933]">
                  {profile.full_name || userEmail}
                </strong>
              </p>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="cursor-pointer rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f2933] transition hover:bg-[#faf8f5]"
            >
              Sair
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-3.5 sm:grid-cols-2">
            {/* Família ativa */}
            <div>
              <label
                htmlFor="family-switcher"
                className="block text-xs font-medium text-[#52606d]"
              >
                Família selecionada
              </label>
              {memberships.length > 0 ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <select
                    id="family-switcher"
                    value={activeMembership?.family.id ?? ""}
                    onChange={(e) => handleFamilySwitch(e.target.value)}
                    className="rounded-lg border border-[#d6cfc4] bg-white px-3 py-1.5 text-sm font-semibold text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                  >
                    {memberships.map((m) => (
                      <option key={m.family.id} value={m.family.id}>
                        {m.family.name}
                      </option>
                    ))}
                  </select>
                  {activeMembership && (
                    <span className="rounded-full bg-[#e6f2f1] px-2.5 py-0.5 text-xs font-semibold text-[#2e6f6d]">
                      {FAMILY_ROLE_LABELS_PT_BR[activeMembership.role]}
                    </span>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-sm font-semibold text-[#1f2933]">
                  Nenhuma família ativa ainda
                </p>
              )}
            </div>

            {/* Bebê ativo */}
            <div>
              <label
                htmlFor="baby-switcher"
                className="block text-xs font-medium text-[#52606d]"
              >
                Bebê selecionado
              </label>
              {activeBabies.length > 0 ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <select
                    id="baby-switcher"
                    value={selectedBaby?.id ?? ""}
                    onChange={(e) => handleBabySwitch(e.target.value)}
                    className="rounded-lg border border-[#2e6f6d] bg-white px-3 py-1.5 text-sm font-semibold text-[#1f2933] outline-none focus:ring-2 focus:ring-[#2e6f6d]/20"
                  >
                    {activeBabies.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nickname ? `${b.name} (${b.nickname})` : b.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="mt-1 text-sm text-[#52606d]">
                  {activeMembership
                    ? "Nenhum bebê cadastrado ainda"
                    : "Crie uma família primeiro"}
                </p>
              )}
            </div>
          </div>

          {/* Navegação por abas reais */}
          <nav
            aria-label="Seções do painel"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e0d8] pt-4"
          >
            <div className="flex flex-wrap gap-2">
              {activeMembership && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab("sleep")}
                    className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      activeTab === "sleep"
                        ? "bg-[#2e6f6d] text-white"
                        : "bg-[#faf8f5] text-[#52606d] hover:text-[#1f2933]"
                    }`}
                  >
                    Sono
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("babies")}
                    className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      activeTab === "babies"
                        ? "bg-[#2e6f6d] text-white"
                        : "bg-[#faf8f5] text-[#52606d] hover:text-[#1f2933]"
                    }`}
                  >
                    Bebês ({activeBabies.length})
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("family")}
                className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === "family"
                    ? "bg-[#2e6f6d] text-white"
                    : "bg-[#faf8f5] text-[#52606d] hover:text-[#1f2933]"
                }`}
              >
                Família e participantes
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab("audit")}
                  className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === "audit"
                      ? "bg-[#2e6f6d] text-white"
                      : "bg-[#faf8f5] text-[#52606d] hover:text-[#1f2933]"
                  }`}
                >
                  Auditoria ({auditLogs.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("profile")}
                className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === "profile"
                    ? "bg-[#2e6f6d] text-white"
                    : "bg-[#faf8f5] text-[#52606d] hover:text-[#1f2933]"
                }`}
              >
                Meu perfil
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab("family");
                setShowNewFamilyForm((prev) => !prev);
              }}
              className="cursor-pointer rounded-xl border border-[#2e6f6d] bg-white px-3 py-1.5 text-xs font-semibold text-[#2e6f6d] transition hover:bg-[#e6f2f1]"
            >
              {showNewFamilyForm ? "Fechar nova família" : "+ Nova família"}
            </button>
          </nav>
        </header>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Aba Sono */}
        {activeTab === "sleep" && activeMembership && (
          selectedBaby ? (
            <SleepSection
              familyId={activeMembership.family.id}
              baby={selectedBaby}
              userId={userId}
              permissions={activeMembership.permissions}
              isAdmin={isAdmin}
              timeZone={displayTimezone}
              sleepEvents={sleepEvents}
              onFeedback={handleFeedback}
            />
          ) : (
            <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-[#1f2933]">
                Cadastre o primeiro bebê para registrar o sono
              </h2>
              <p className="mt-1 text-sm text-[#52606d]">
                Antes de lançar registros de sono, adicione um bebê na aba{" "}
                <strong>Bebês</strong>.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("babies")}
                className="mt-4 cursor-pointer rounded-xl bg-[#2e6f6d] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#245957]"
              >
                Ir para Bebês
              </button>
            </section>
          )
        )}

        {/* Aba Bebês */}
        {activeTab === "babies" && activeMembership && (
          <BabiesSection
            familyId={activeMembership.family.id}
            userId={userId}
            canManageBabies={canManageBabies}
            babies={babies}
            activeBabyId={selectedBaby?.id ?? null}
            onSelectBaby={(babyId) => {
              handleBabySwitch(babyId);
              setActiveTab("sleep");
            }}
            onFeedback={handleFeedback}
          />
        )}

        {/* Formulário Criar Nova Família */}
        {activeTab === "family" && showNewFamilyForm && (
          <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-[#1f2933]">
              Criar nova família
            </h2>
            <p className="mt-1 text-sm text-[#52606d]">
              Cada família tem seu próprio ambiente isolado. Você entrará
              automaticamente como Pai/Mãe Administrador.
            </p>
            <form
              onSubmit={handleCreateFamily}
              className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="newFamilyName"
                  className="block text-sm font-medium text-[#1f2933]"
                >
                  Nome da família
                </label>
                <input
                  id="newFamilyName"
                  type="text"
                  required
                  value={newFamilyName}
                  onChange={(e) => setNewFamilyName(e.target.value)}
                  placeholder="Ex.: Família Silva"
                  className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <div>
                <label
                  htmlFor="newFamilyTz"
                  className="block text-sm font-medium text-[#1f2933]"
                >
                  Fuso horário da família
                </label>
                <select
                  id="newFamilyTz"
                  value={newFamilyTz}
                  onChange={(e) => setNewFamilyTz(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                >
                  {BRAZILIAN_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={creatingFamily}
                  className="cursor-pointer rounded-xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:opacity-60"
                >
                  {creatingFamily ? "Criando..." : "Criar família"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Conteúdo da família ativa */}
        {activeTab === "family" && activeMembership && (
          <>
            <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#1f2933]">
                    Participantes — {activeMembership.family.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#52606d]">
                    Fuso configurado: {activeMembership.family.default_timezone}
                  </p>
                </div>
              </div>

              <ul className="mt-4 space-y-3">
                {members.map((member) => {
                  const isSelf = member.user_id === userId;
                  const isEditing = editingMemberId === member.id;
                  const isConfirmingRevoke = confirmRevokeMemberId === member.id;
                  const authorizedBabyIds = memberBabyAccess
                    .filter((row) => row.family_member_id === member.id)
                    .map((row) => row.baby_id);

                  return (
                    <li
                      key={member.id}
                      className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#1f2933]">
                              {member.profile?.full_name || "Participante sem nome"}
                              {isSelf ? " (Você)" : ""}
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[#2e6f6d] ring-1 ring-[#d6cfc4]">
                              {FAMILY_ROLE_LABELS_PT_BR[member.role]}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                member.status === "active"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {member.status === "active" ? "Ativo" : "Revogado"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#52606d]">
                            Entrou em{" "}
                            {formatDateTimeBR(member.joined_at, displayTimezone)}
                            {member.role !== "admin"
                              ? member.all_babies_access
                                ? " · Acesso: todos os bebês"
                                : ` · Acesso restrito (${authorizedBabyIds.length} bebê(s))`
                              : ""}
                            {member.revoked_at
                              ? ` · Revogado em ${formatDateTimeBR(member.revoked_at, displayTimezone)}`
                              : ""}
                          </p>
                        </div>

                        {isAdmin && member.status === "active" && !isSelf && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                isEditing
                                  ? setEditingMemberId(null)
                                  : startEditMember(member)
                              }
                              className="cursor-pointer rounded-lg border border-[#d6cfc4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2933] hover:bg-slate-50"
                            >
                              {isEditing ? "Cancelar" : "Permissões"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemberId(null);
                                setConfirmRevokeMemberId(
                                  isConfirmingRevoke ? null : member.id,
                                );
                              }}
                              className="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              Revogar acesso
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing && (
                        <div className="mt-4 space-y-4 rounded-xl border border-[#d6cfc4] bg-white p-4">
                          <div>
                            <label className="block text-xs font-semibold text-[#1f2933]">
                              Papel
                            </label>
                            <select
                              value={editRole}
                              onChange={(e) => {
                                const nextRole = e.target.value as FamilyRole;
                                setEditRole(nextRole);
                                setEditPerms({
                                  ...DEFAULT_ROLE_PERMISSIONS[nextRole],
                                });
                              }}
                              className="mt-1 rounded-lg border border-[#d6cfc4] px-3 py-1.5 text-sm text-[#1f2933]"
                            >
                              <option value="caregiver">
                                {FAMILY_ROLE_LABELS_PT_BR.caregiver}
                              </option>
                              <option value="viewer">
                                {FAMILY_ROLE_LABELS_PT_BR.viewer}
                              </option>
                              <option value="admin">
                                {FAMILY_ROLE_LABELS_PT_BR.admin}
                              </option>
                            </select>
                          </div>

                          {/* Controle granular por bebê específico */}
                          {editRole !== "admin" && activeBabies.length > 0 && (
                            <fieldset className="space-y-2 rounded-lg border border-[#e5e0d8] bg-[#faf8f5] p-3">
                              <legend className="px-1 text-xs font-semibold text-[#1f2933]">
                                Bebês autorizados para este participante
                              </legend>
                              <label className="flex items-center gap-2 text-xs font-medium text-[#1f2933]">
                                <input
                                  type="checkbox"
                                  checked={editAllBabiesAccess}
                                  onChange={(e) =>
                                    setEditAllBabiesAccess(e.target.checked)
                                  }
                                />
                                Permitir acesso a todos os bebês desta família
                              </label>

                              {!editAllBabiesAccess && (
                                <div className="mt-2 space-y-1.5 pl-4">
                                  {activeBabies.map((b) => (
                                    <label
                                      key={b.id}
                                      className="flex items-center gap-2 text-xs text-[#1f2933]"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={editSelectedBabyIds.includes(
                                          b.id,
                                        )}
                                        onChange={(e) =>
                                          setEditSelectedBabyIds((prev) =>
                                            e.target.checked
                                              ? [...prev, b.id]
                                              : prev.filter((id) => id !== b.id),
                                          )
                                        }
                                      />
                                      {b.nickname
                                        ? `${b.name} (${b.nickname})`
                                        : b.name}
                                    </label>
                                  ))}
                                </div>
                              )}
                            </fieldset>
                          )}

                          <fieldset className="space-y-2">
                            <legend className="text-xs font-semibold text-[#1f2933]">
                              Permissões detalhadas
                            </legend>
                            {PERMISSION_LABELS.map((perm) => (
                              <label
                                key={perm.key}
                                className="flex items-center gap-2 text-xs text-[#1f2933]"
                              >
                                <input
                                  type="checkbox"
                                  checked={editPerms[perm.key]}
                                  disabled={editRole === "admin"}
                                  onChange={(e) =>
                                    setEditPerms((prev) => ({
                                      ...prev,
                                      [perm.key]: e.target.checked,
                                    }))
                                  }
                                />
                                {perm.label}
                              </label>
                            ))}
                          </fieldset>

                          <button
                            type="button"
                            disabled={savingMember}
                            onClick={() => handleSaveMemberAccess(member.id)}
                            className="cursor-pointer rounded-lg bg-[#2e6f6d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#245957] disabled:opacity-60"
                          >
                            {savingMember ? "Salvando..." : "Salvar permissões"}
                          </button>
                        </div>
                      )}

                      {isConfirmingRevoke && (
                        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                          <p className="font-semibold">
                            Confirmar revogação de acesso?
                          </p>
                          <p className="mt-1">
                            Esta conta perderá imediatamente o acesso a todos os
                            dados desta família. O histórico de registros antigos
                            permanece preservado.
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyActionId === member.id}
                              onClick={() => handleConfirmRevokeMember(member.id)}
                              className="cursor-pointer rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                            >
                              {busyActionId === member.id
                                ? "Revogando..."
                                : "Sim, revogar agora"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeMemberId(null)}
                              className="cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-900"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Convites (somente admin) */}
            {isAdmin && (
              <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
                <h2 className="text-base font-bold text-[#1f2933]">
                  Convidar babá ou outro responsável
                </h2>
                <p className="mt-1 text-sm text-[#52606d]">
                  O link gerado é individual, tem prazo de validade e só pode ser
                  aceito pelo e-mail convidado.
                </p>

                <form onSubmit={handleCreateInvite} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="inviteEmail"
                        className="block text-sm font-medium text-[#1f2933]"
                      >
                        E-mail do convidado
                      </label>
                      <input
                        id="inviteEmail"
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="baba@exemplo.com"
                        className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="inviteRole"
                        className="block text-sm font-medium text-[#1f2933]"
                      >
                        Papel
                      </label>
                      <select
                        id="inviteRole"
                        value={inviteRole}
                        onChange={(e) =>
                          handleInviteRoleChange(e.target.value as FamilyRole)
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                      >
                        <option value="caregiver">
                          {FAMILY_ROLE_LABELS_PT_BR.caregiver}
                        </option>
                        <option value="viewer">
                          {FAMILY_ROLE_LABELS_PT_BR.viewer}
                        </option>
                        <option value="admin">
                          {FAMILY_ROLE_LABELS_PT_BR.admin}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="inviteHours"
                        className="block text-sm font-medium text-[#1f2933]"
                      >
                        Validade
                      </label>
                      <select
                        id="inviteHours"
                        value={inviteHours}
                        onChange={(e) => setInviteHours(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                      >
                        <option value={24}>24 horas</option>
                        <option value={72}>3 dias (72 horas)</option>
                        <option value={168}>7 dias</option>
                      </select>
                    </div>
                  </div>

                  <fieldset className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4">
                    <legend className="px-1 text-xs font-semibold text-[#1f2933]">
                      Permissões iniciais do convite
                    </legend>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {PERMISSION_LABELS.map((perm) => (
                        <label
                          key={perm.key}
                          className="flex items-center gap-2 text-xs text-[#1f2933]"
                        >
                          <input
                            type="checkbox"
                            checked={invitePerms[perm.key]}
                            disabled={inviteRole === "admin"}
                            onChange={(e) =>
                              setInvitePerms((prev) => ({
                                ...prev,
                                [perm.key]: e.target.checked,
                              }))
                            }
                          />
                          {perm.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <button
                    type="submit"
                    disabled={creatingInvite}
                    className="cursor-pointer rounded-xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:opacity-60"
                  >
                    {creatingInvite ? "Gerando link..." : "Gerar link de convite"}
                  </button>
                </form>

                {generatedInviteUrl && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-xs font-semibold text-emerald-900">
                      Link de convite gerado (exibido apenas uma vez por segurança):
                    </p>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        readOnly
                        value={generatedInviteUrl}
                        aria-label="Link de convite gerado"
                        className="flex-1 rounded-lg border border-emerald-300 bg-white px-3 py-2 font-mono text-xs text-[#1f2933]"
                      />
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="cursor-pointer rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        {copiedLink ? "Copiado!" : "Copiar link"}
                      </button>
                    </div>
                  </div>
                )}

                {invitations.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-[#1f2933]">
                      Convites recentes
                    </h3>
                    <ul className="mt-3 space-y-2.5">
                      {invitations.map((inv) => {
                        const isConfirming = confirmRevokeInviteId === inv.id;
                        return (
                          <li
                            key={inv.id}
                            className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-3.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-[#1f2933]">
                                  {inv.invited_email} ·{" "}
                                  <span className="text-[#2e6f6d]">
                                    {FAMILY_ROLE_LABELS_PT_BR[inv.role]}
                                  </span>
                                </p>
                                <p className="mt-0.5 text-[#52606d]">
                                  Status:{" "}
                                  <strong>
                                    {INVITATION_STATUS_LABELS[inv.status] ??
                                      inv.status}
                                  </strong>{" "}
                                  · Validade:{" "}
                                  {formatDateTimeBR(
                                    inv.expires_at,
                                    displayTimezone,
                                  )}
                                </p>
                              </div>

                              {inv.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmRevokeInviteId(
                                      isConfirming ? null : inv.id,
                                    )
                                  }
                                  className="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                                >
                                  Revogar convite
                                </button>
                              )}
                            </div>

                            {isConfirming && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#e5e0d8] pt-2.5">
                                <span className="text-red-800">
                                  Invalidar este link de convite?
                                </span>
                                <button
                                  type="button"
                                  disabled={busyActionId === inv.id}
                                  onClick={() => handleConfirmRevokeInvite(inv.id)}
                                  className="cursor-pointer rounded-lg bg-red-700 px-3 py-1 font-semibold text-white"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeInviteId(null)}
                                  className="cursor-pointer rounded-lg border border-[#d6cfc4] bg-white px-3 py-1 font-semibold text-[#1f2933]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* Resumo das permissões para não-admin */}
            {!isAdmin && (
              <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
                <h2 className="text-base font-bold text-[#1f2933]">
                  Suas permissões nesta família
                </h2>
                <ul className="mt-3 grid grid-cols-1 gap-2 text-sm text-[#52606d] sm:grid-cols-2">
                  {PERMISSION_LABELS.map((perm) => (
                    <li key={perm.key} className="flex items-center gap-2">
                      <span
                        className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                          activeMembership.permissions[perm.key]
                            ? "bg-emerald-600"
                            : "bg-slate-300"
                        }`}
                      />
                      <span
                        className={
                          activeMembership.permissions[perm.key]
                            ? "text-[#1f2933]"
                            : "text-[#52606d] line-through"
                        }
                      >
                        {perm.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {/* Aba Auditoria (somente admin) */}
        {activeTab === "audit" && isAdmin && activeMembership && (
          <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-[#1f2933]">
              Trilha de auditoria — {activeMembership.family.name}
            </h2>
            <p className="mt-1 text-xs text-[#52606d]">
              Registros imutáveis gerados automaticamente no banco de dados.
            </p>
            {auditLogs.length === 0 ? (
              <p className="mt-4 text-sm text-[#52606d]">
                Nenhum evento de auditoria registrado ainda.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {auditLogs.map((log) => (
                  <li
                    key={log.id}
                    className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] px-4 py-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#1f2933]">
                        {AUDIT_ACTION_LABELS[log.action] ?? log.action} ·{" "}
                        <code className="rounded bg-white px-1.5 py-0.5 text-[11px]">
                          {log.entity_type}
                        </code>
                      </span>
                      <span className="text-[#52606d]">
                        {formatDateTimeBR(log.created_at, displayTimezone)}
                      </span>
                    </div>
                    {log.changed_fields.length > 0 && (
                      <p className="mt-1 text-[#52606d]">
                        Campos alterados: {log.changed_fields.join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Aba Meu Perfil */}
        {activeTab === "profile" && (
          <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-[#1f2933]">Meu perfil</h2>
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="profileEmail"
                  className="block text-sm font-medium text-[#1f2933]"
                >
                  E-mail da conta
                </label>
                <input
                  id="profileEmail"
                  type="email"
                  disabled
                  value={userEmail}
                  className="mt-1.5 w-full rounded-xl border border-[#e5e0d8] bg-[#faf8f5] px-3.5 py-2.5 text-sm text-[#52606d]"
                />
              </div>

              <div>
                <label
                  htmlFor="profileFullName"
                  className="block text-sm font-medium text-[#1f2933]"
                >
                  Nome exibido nos registros
                </label>
                <input
                  id="profileFullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <div>
                <label
                  htmlFor="profileTz"
                  className="block text-sm font-medium text-[#1f2933]"
                >
                  Fuso horário preferido
                </label>
                <select
                  id="profileTz"
                  value={preferredTz}
                  onChange={(e) => setPreferredTz(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                >
                  {BRAZILIAN_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="cursor-pointer rounded-xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:opacity-60"
              >
                {savingProfile ? "Salvando..." : "Salvar perfil"}
              </button>
            </form>
          </section>
        )}
      </div>

      <footer className="mt-8 rounded-xl border border-[#e5e0d8] bg-white/80 px-4 py-3 text-xs leading-relaxed text-[#52606d]">
        <strong className="text-[#1f2933]">Aviso importante:</strong> o BabyCare
        apenas registra informações fornecidas pelos responsáveis e não realiza
        diagnósticos, prescrições ou recomendações médicas.
      </footer>
    </div>
  );
}
