"use client";

import {
  Baby,
  Bell,
  Clock,
  Droplets,
  Images,
  Milk,
  Moon,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_ROLE_PERMISSIONS,
  FAMILY_ROLE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  RELATIONSHIP_OPTIONS_PT_BR,
  type AuditLogRecord,
  type BabyRecord,
  type EventType,
  type FamilyInvitationRecord,
  type FamilyMemberRecord,
  type FamilyPermissions,
  type FamilyRecord,
  type FamilyRole,
  type FeedingUnit,
  type MemberBabyAccessRecord,
  type NotificationPreferencesRecord,
  type NotificationRecord,
  type ProfileRecord,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  BRAZILIAN_TIMEZONES,
  DEFAULT_FAMILY_TIMEZONE,
  createFamilySchema,
  createInvitationSchema,
  updateProfileSchema,
} from "@babycare/validation";
import {
  aggregateFeedingByUnit,
  formatDateTimeBR,
  formatDurationPtBr,
  formatTimeBR,
  getLocalDateKey,
  sumCompletedSleepSeconds,
} from "@babycare/domain";
import { ORDERED_CATEGORY_TYPES } from "@/design-system/tokens";
import { BabiesSection } from "@/components/BabiesSection";
import { DailyDashboardAndTimeline } from "@/components/DailyDashboardAndTimeline";
import { NotificationsDrawer } from "@/components/NotificationsDrawer";
import { QuickEventSheet } from "@/components/QuickEventSheet";
import {
  ActivitySelectorModal,
  AppShell,
  EmptyState,
  FamilyHeader,
  SummaryCard,
  type PrimaryNavTab,
} from "@/components/ui";
import { useFamilyRealtime } from "@/hooks/useFamilyRealtime";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

export interface UserFamilyMembership {
  family: FamilyRecord;
  role: FamilyRole;
  relationshipLabel: string | null;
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
  timelineEvents: TimelineEventRecord[];
  members: FamilyMemberRecord[];
  invitations: FamilyInvitationRecord[];
  auditLogs: AuditLogRecord[];
  notifications: NotificationRecord[];
  notificationPreferences: NotificationPreferencesRecord | null;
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
  timelineEvents,
  members,
  invitations,
  auditLogs,
  notifications,
  notificationPreferences,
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

  const realtimeStatus = useFamilyRealtime(
    activeMembership?.family.id ?? null,
    userId,
  );

  const unreadNotificationsCount = notifications.filter(
    (n) => n.read_at === null,
  ).length;
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [diaryInitialView, setDiaryInitialView] = useState<
    "timeline" | "gallery"
  >("timeline");
  const [deviceTimezone, setDeviceTimezone] = useState<string | null>(null);
  const [exportingLgpd, setExportingLgpd] = useState(false);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setDeviceTimezone(tz);
    } catch {
      setDeviceTimezone(null);
    }
  }, []);

  async function handleExportFamilyData() {
    if (!activeMembership || !isAdmin) return;
    setExportingLgpd(true);
    setFeedback(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const famId = activeMembership.family.id;
      const [babiesRes, eventsRes] = await Promise.all([
        supabase
          .from("babies")
          .select(
            "id, name, nickname, birth_date, sex, allergies, health_notes, notes, archived_at, created_at",
          )
          .eq("family_id", famId)
          .order("created_at", { ascending: true }),
        supabase
          .from("baby_events")
          .select(
            "id, baby_id, event_type, occurred_at, ended_at, subtype, notes, status, created_at, sleep:sleep_sessions(started_at, ended_at, sleep_type, location, duration_seconds), feeding:feeding_details(feeding_type, amount, unit, breast_side, left_duration_sec, right_duration_sec, acceptance, food_description), diaper:diaper_details(diaper_kind, consistency, color, rash_observed), medication:medication_details(medication_name, dose_value, dose_unit, scheduled_at, administered_at, guidance_note), health:health_note_details(temperature_celsius, symptoms, mood)",
          )
          .eq("family_id", famId)
          .eq("status", "active")
          .order("occurred_at", { ascending: false })
          .limit(2000),
      ]);

      if (babiesRes.error || eventsRes.error) {
        showError(
          translateAuthError(
            babiesRes.error?.message ??
              eventsRes.error?.message ??
              "Erro ao exportar dados.",
          ),
        );
        return;
      }

      const payload = {
        exported_at_utc: new Date().toISOString(),
        disclaimer:
          "Exportação de portabilidade LGPD do BabyCare. Registros informativos sem orientação ou diagnóstico médico.",
        family: {
          id: activeMembership.family.id,
          name: activeMembership.family.name,
          default_timezone: activeMembership.family.default_timezone,
        },
        babies: babiesRes.data ?? [],
        events: eventsRes.data ?? [],
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `babycare-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      showSuccess(
        "Cópia dos dados da família exportada com segurança em JSON (LGPD).",
      );
    } catch {
      showError("Erro inesperado ao gerar a exportação de dados.");
    } finally {
      setExportingLgpd(false);
    }
  }

  const [activeNav, setActiveNav] = useState<PrimaryNavTab>(
    selectedBaby ? "home" : "more",
  );

  const [familySubTab, setFamilySubTab] = useState<
    "babies" | "members" | "audit" | "profile"
  >(selectedBaby ? "members" : activeMembership ? "babies" : "members");

  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [quickSheetCategory, setQuickSheetCategory] =
    useState<EventType | null>(null);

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
  const [phone, setPhone] = useState(profile.phone ?? "");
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

  // Edição de permissões + vínculo + acesso por bebê
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<FamilyRole>("caregiver");
  const [editRelationship, setEditRelationship] = useState("");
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
      phone,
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
          phone: parsed.data.phone,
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
    setEditRelationship(member.relationship_label ?? "");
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

      // Atualiza rótulo de vínculo (Pai, Mãe, Babá, Avó...)
      await supabase
        .from("family_members")
        .update({
          relationship_label: editRelationship.trim()
            ? editRelationship.trim()
            : null,
        })
        .eq("id", memberId);

      // Atualiza acesso granular por bebê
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
      showSuccess("Permissões, vínculo e bebês autorizados atualizados.");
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

  const roleBadgeLabel = activeMembership
    ? activeMembership.relationshipLabel
      ? `${activeMembership.relationshipLabel} · ${activeMembership.role === "admin" ? "Admin" : FAMILY_ROLE_LABELS_PT_BR[activeMembership.role]}`
      : FAMILY_ROLE_LABELS_PT_BR[activeMembership.role]
    : null;

  const canRegisterEvents = Boolean(
    activeMembership &&
      selectedBaby &&
      activeMembership.permissions.canCreateEvents,
  );

  const permittedCategories = ORDERED_CATEGORY_TYPES.filter((cat) => {
    if (
      (cat === "health_note" || cat === "medication") &&
      !isAdmin &&
      !activeMembership?.permissions.canViewHealthNotes
    ) {
      return false;
    }
    return true;
  });

  const activeSleep =
    timelineEvents.find(
      (e) => e.event_type === "sleep" && e.ended_at === null,
    ) ?? null;

  const todayKey = getLocalDateKey(new Date().toISOString(), displayTimezone);
  const reportTodayEvents = timelineEvents.filter(
    (e) => getLocalDateKey(e.occurred_at, displayTimezone) === todayKey,
  );
  const reportCompletedSleeps = reportTodayEvents.filter(
    (e) => e.event_type === "sleep" && e.ended_at !== null,
  );
  const reportSleepSec = sumCompletedSleepSeconds(
    reportCompletedSleeps.map((s) => ({
      startedAt: s.occurred_at,
      endedAt: s.ended_at,
    })),
  );
  const reportFeedings = reportTodayEvents.filter(
    (e) => e.event_type === "feeding",
  );
  const reportFeedingTotals = aggregateFeedingByUnit(
    reportFeedings.map((f) => ({
      amount: f.feeding?.amount,
      unit: f.feeding?.unit,
    })),
  );
  const reportFeedingSummary = (
    Object.entries(reportFeedingTotals) as Array<[FeedingUnit, number]>
  )
    .map(([unit, val]) => `${val} ${FEEDING_UNIT_LABELS_PT_BR[unit]}`)
    .join(" · ");
  const reportDiapersCount = reportTodayEvents.filter(
    (e) => e.event_type === "diaper",
  ).length;
  const reportActivitiesCount = reportTodayEvents.filter(
    (e) => e.event_type === "activity" || e.event_type === "bath",
  ).length;

  const hideBottomNav = Boolean(
    registerModalOpen || quickSheetCategory || notificationsOpen,
  );

  return (
    <AppShell
      activeTab={activeNav}
      canRegister={canRegisterEvents}
      onSelectTab={(tab) => setActiveNav(tab)}
      onOpenRegister={() => setRegisterModalOpen(true)}
      hideBottomNav={hideBottomNav}
      header={
        <FamilyHeader
          families={memberships.map((m) => ({
            id: m.family.id,
            name: m.family.name,
          }))}
          activeFamilyId={activeMembership?.family.id ?? null}
          roleBadgeLabel={roleBadgeLabel}
          selectedBaby={selectedBaby}
          timeZone={displayTimezone}
          userDisplayName={profile.full_name || userEmail}
          realtimeStatus={realtimeStatus}
          unreadNotificationsCount={unreadNotificationsCount}
          onSwitchFamily={handleFamilySwitch}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onSignOut={handleSignOut}
        />
      }
      footer={
        <footer className="rounded-[20px] border border-[#E2E8F0] bg-white px-4 py-3 text-xs leading-relaxed text-[#64748B]">
          <strong className="text-[#172554]">Aviso importante:</strong> o
          BabyCare apenas registra informações fornecidas pelos responsáveis e
          não realiza diagnósticos, prescrições ou recomendações médicas.
        </footer>
      }
    >
      {activeMembership &&
        deviceTimezone &&
        deviceTimezone !== displayTimezone && (
          <div
            role="note"
            className="flex items-start gap-2 rounded-[18px] border border-[#FEF08A] bg-[#FEFCE8] px-4 py-2.5 text-xs text-amber-950"
          >
            <Clock
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[#A16207]"
            />
            <span>
              Seu aparelho está no fuso <strong>{deviceTimezone}</strong>. Os
              horários da rotina estão sendo exibidos no fuso configurado da
              família (<strong>{displayTimezone}</strong>).
            </span>
          </div>
        )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-[18px] border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-[#FEF2F2] text-red-900"
              : "border-emerald-200 bg-[#ECFDF5] text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1 & 2. INÍCIO ou DIÁRIO */}
      {(activeNav === "home" || activeNav === "timeline") &&
        activeMembership &&
        (selectedBaby ? (
          <DailyDashboardAndTimeline
            mode={activeNav}
            babies={activeBabies}
            selectedBaby={selectedBaby}
            userId={userId}
            permissions={activeMembership.permissions}
            isAdmin={isAdmin}
            timeZone={displayTimezone}
            events={timelineEvents}
            auditLogs={auditLogs}
            initialDiaryView={diaryInitialView}
            onSelectBaby={handleBabySwitch}
            onOpenTimeline={() => {
              setDiaryInitialView("timeline");
              setActiveNav("timeline");
            }}
            onOpenQuickSheet={(cat) => setQuickSheetCategory(cat)}
            onFeedback={handleFeedback}
          />
        ) : (
          <EmptyState
            title="Cadastre o primeiro bebê da família"
            description="Assim que cadastrar um bebê, o dashboard Colorido Premium, as ações rápidas e a linha do tempo ficarão prontos aqui."
            icon={<Baby aria-hidden="true" className="h-6 w-6" />}
            actionLabel="Cadastrar bebê agora"
            onAction={() => {
              setActiveNav("more");
              setFamilySubTab("babies");
            }}
          />
        ))}

      {/* 4. RELATÓRIOS (Indicadores reais conectados ao Supabase) */}
      {activeNav === "reports" &&
        activeMembership &&
        (selectedBaby ? (
          <section className="space-y-5">
            <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-extrabold tracking-tight text-[#172554]">
                    Relatórios · {selectedBaby.nickname || selectedBaby.name}
                  </h1>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Indicadores reais de hoje calculados diretamente dos
                    registros salvos (sem interpretação clínica).
                  </p>
                </div>
                <span className="rounded-full bg-[#F3EEFF] px-3 py-1 text-[11px] font-bold text-[#6D28D9]">
                  Hoje ({reportTodayEvents.length} registros)
                </span>
              </div>

              {reportTodayEvents.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="Sem registros para consolidar hoje"
                    description="Os indicadores aparecem automaticamente conforme sono, alimentação, fraldas e atividades são registrados."
                    actionLabel={
                      canRegisterEvents ? "Registrar atividade" : undefined
                    }
                    onAction={
                      canRegisterEvents
                        ? () => setRegisterModalOpen(true)
                        : undefined
                    }
                  />
                </div>
              ) : (
                <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <SummaryCard
                    tone="sleep"
                    icon={<Moon aria-hidden="true" className="h-5 w-5" />}
                    label="Sono concluído"
                    value={
                      reportCompletedSleeps.length > 0
                        ? formatDurationPtBr(reportSleepSec)
                        : "0min"
                    }
                    helper={`${reportCompletedSleeps.length} período(s) concluído(s)`}
                  />
                  <SummaryCard
                    tone="feeding"
                    icon={<Milk aria-hidden="true" className="h-5 w-5" />}
                    label="Alimentação"
                    value={`${reportFeedings.length} reg.`}
                    helper={
                      reportFeedingSummary || "Sem volume numérico informado"
                    }
                  />
                  <SummaryCard
                    tone="diaper"
                    icon={<Droplets aria-hidden="true" className="h-5 w-5" />}
                    label="Fraldas"
                    value={`${reportDiapersCount} troca(s)`}
                    helper="Trocas registradas hoje"
                  />
                  <SummaryCard
                    tone="activity"
                    icon={<Sparkles aria-hidden="true" className="h-5 w-5" />}
                    label="Banho e atividades"
                    value={`${reportActivitiesCount} reg.`}
                    helper="Banhos e passeios no dia"
                  />
                </dl>
              )}
            </div>

            <div className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3.5 text-xs text-[#64748B]">
              <strong className="text-[#172554]">Próxima evolução (Fase G):</strong>{" "}
              visões semanais e mensais com gráficos comparativos descritivos.
              Os números exibidos acima são 100% reais e nunca misturam unidades
              incompatíveis (ml, g, oz, porções).
            </div>
          </section>
        ) : (
          <EmptyState
            title="Selecione ou cadastre um bebê"
            description="Os relatórios são calculados individualmente para cada bebê autorizado."
            actionLabel="Ir para Bebês"
            onAction={() => {
              setActiveNav("more");
              setFamilySubTab("babies");
            }}
          />
        ))}

      {/* 5. MAIS — Central de funcionalidades reais (Bebês, Família, Auditoria, Notificações, Perfil e LGPD) */}
      {activeNav === "more" && (
        <div className="space-y-5">
          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg font-extrabold text-[#172554]">
                  Mais e Configurações
                </h1>
                <p className="text-xs text-[#64748B]">
                  Gerencie bebês, participantes, notificações e privacidade LGPD.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeMembership && selectedBaby && (
                  <button
                    type="button"
                    onClick={() => {
                      setDiaryInitialView("gallery");
                      setActiveNav("timeline");
                    }}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                  >
                    <Images aria-hidden="true" className="h-4 w-4" />
                    <span>Fotos e momentos</span>
                  </button>
                )}
                {activeMembership && (
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(true)}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F3EEFF] px-3 text-xs font-bold text-[#6D28D9] transition hover:bg-[#EDE9FE]"
                  >
                    <Bell aria-hidden="true" className="h-4 w-4" />
                    <span>Notificações</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFamilySubTab("members");
                    setShowNewFamilyForm((prev) => !prev);
                  }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C3AED] bg-white px-3 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  <span>
                    {showNewFamilyForm ? "Fechar nova família" : "Nova família"}
                  </span>
                </button>
              </div>
            </div>

            {/* Sub-abas da central Mais (somente funcionalidades reais conectadas ao Supabase) */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {activeMembership && (
                <button
                  type="button"
                  onClick={() => setFamilySubTab("babies")}
                  className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                    familySubTab === "babies"
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                  }`}
                >
                  <Baby aria-hidden="true" className="h-4 w-4" />
                  <span>Bebês ({activeBabies.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFamilySubTab("members")}
                className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                  familySubTab === "members"
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                }`}
              >
                <Users aria-hidden="true" className="h-4 w-4" />
                <span>Família</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setFamilySubTab("audit")}
                  className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                    familySubTab === "audit"
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                  }`}
                >
                  <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                  <span>Auditoria ({auditLogs.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setFamilySubTab("profile")}
                className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                  familySubTab === "profile"
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                }`}
              >
                <UserCog aria-hidden="true" className="h-4 w-4" />
                <span>Perfil e LGPD</span>
              </button>
            </div>
          </section>

          {/* Bebês dentro de Mais */}
          {familySubTab === "babies" && activeMembership && (
            <BabiesSection
              familyId={activeMembership.family.id}
              userId={userId}
              canManageBabies={canManageBabies}
              timeZone={displayTimezone}
              babies={babies}
              activeBabyId={selectedBaby?.id ?? null}
              onSelectBaby={(babyId) => {
                handleBabySwitch(babyId);
                setActiveNav("home");
              }}
              onFeedback={handleFeedback}
            />
          )}

            {/* Criar nova família */}
            {familySubTab === "members" && showNewFamilyForm && (
              <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
                <h2 className="text-base font-extrabold text-[#1c2731]">
                  Criar nova família
                </h2>
                <p className="mt-1 text-xs text-[#5a6772]">
                  Cada família possui ambiente isolado com RLS. Você entra
                  automaticamente como Pai/Mãe Administrador.
                </p>
                <form
                  onSubmit={handleCreateFamily}
                  className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  <div>
                    <label
                      htmlFor="newFamilyName"
                      className="block text-xs font-semibold text-[#1c2731]"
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
                      className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="newFamilyTz"
                      className="block text-xs font-semibold text-[#1c2731]"
                    >
                      Fuso horário da família
                    </label>
                    <select
                      id="newFamilyTz"
                      value={newFamilyTz}
                      onChange={(e) => setNewFamilyTz(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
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
                      className="cursor-pointer rounded-2xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#235957] disabled:opacity-60"
                    >
                      {creatingFamily ? "Criando..." : "Criar família"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Participantes e Convites */}
            {familySubTab === "members" && activeMembership && (
              <>
                <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
                  <h2 className="text-base font-extrabold text-[#1c2731]">
                    Participantes — {activeMembership.family.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5a6772]">
                    Fuso da família: {activeMembership.family.default_timezone}
                  </p>

                  <ul className="mt-4 space-y-3">
                    {members.map((member) => {
                      const isSelf = member.user_id === userId;
                      const isEditing = editingMemberId === member.id;
                      const isConfirmingRevoke =
                        confirmRevokeMemberId === member.id;
                      const authorizedBabyIds = memberBabyAccess
                        .filter((row) => row.family_member_id === member.id)
                        .map((row) => row.baby_id);

                      return (
                        <li
                          key={member.id}
                          className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#1c2731]">
                                  {member.profile?.full_name ||
                                    "Participante sem nome"}
                                  {isSelf ? " (Você)" : ""}
                                </span>
                                {member.relationship_label && (
                                  <span className="rounded-full bg-[#e6f2f1] px-2.5 py-0.5 text-xs font-bold text-[#2e6f6d]">
                                    {member.relationship_label}
                                  </span>
                                )}
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[#5a6772] ring-1 ring-[#e9e2d8]">
                                  {FAMILY_ROLE_LABELS_PT_BR[member.role]}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    member.status === "active"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {member.status === "active"
                                    ? "Ativo"
                                    : "Revogado"}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#5a6772]">
                                Entrou em{" "}
                                {formatDateTimeBR(
                                  member.joined_at,
                                  displayTimezone,
                                )}
                                {member.role !== "admin"
                                  ? member.all_babies_access
                                    ? " · Todos os bebês"
                                    : ` · Restrito a ${authorizedBabyIds.length} bebê(s)`
                                  : ""}
                              </p>
                            </div>

                            {isAdmin && member.status === "active" && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditing
                                      ? setEditingMemberId(null)
                                      : startEditMember(member)
                                  }
                                  className="cursor-pointer rounded-xl border border-[#dcd4c8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1c2731] hover:bg-slate-50"
                                >
                                  {isEditing
                                    ? "Cancelar"
                                    : isSelf
                                      ? "Vínculo"
                                      : "Permissões"}
                                </button>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMemberId(null);
                                      setConfirmRevokeMemberId(
                                        isConfirmingRevoke ? null : member.id,
                                      );
                                    }}
                                    className="cursor-pointer rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                                  >
                                    Revogar acesso
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {isEditing && (
                            <div className="mt-4 space-y-4 rounded-2xl border border-[#dcd4c8] bg-white p-4">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="block text-xs font-semibold text-[#1c2731]">
                                    Vínculo exibido na linha do tempo
                                  </label>
                                  <select
                                    value={editRelationship}
                                    onChange={(e) =>
                                      setEditRelationship(e.target.value)
                                    }
                                    className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2 text-sm"
                                  >
                                    <option value="">Não especificado</option>
                                    {RELATIONSHIP_OPTIONS_PT_BR.map((rel) => (
                                      <option key={rel} value={rel}>
                                        {rel}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                {!isSelf && (
                                  <div>
                                    <label className="block text-xs font-semibold text-[#1c2731]">
                                      Nível de acesso
                                    </label>
                                    <select
                                      value={editRole}
                                      onChange={(e) => {
                                        const nextRole = e.target
                                          .value as FamilyRole;
                                        setEditRole(nextRole);
                                        setEditPerms({
                                          ...DEFAULT_ROLE_PERMISSIONS[nextRole],
                                        });
                                      }}
                                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2 text-sm"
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
                                )}
                              </div>

                              {!isSelf &&
                                editRole !== "admin" &&
                                activeBabies.length > 0 && (
                                  <fieldset className="space-y-2 rounded-xl border border-[#e9e2d8] bg-[#faf7f2] p-3">
                                    <legend className="px-1 text-xs font-semibold text-[#1c2731]">
                                      Bebês autorizados
                                    </legend>
                                    <label className="flex items-center gap-2 text-xs font-medium text-[#1c2731]">
                                      <input
                                        type="checkbox"
                                        checked={editAllBabiesAccess}
                                        onChange={(e) =>
                                          setEditAllBabiesAccess(
                                            e.target.checked,
                                          )
                                        }
                                      />
                                      Permitir acesso a todos os bebês
                                    </label>
                                    {!editAllBabiesAccess && (
                                      <div className="space-y-1.5 pl-4 pt-1">
                                        {activeBabies.map((b) => (
                                          <label
                                            key={b.id}
                                            className="flex items-center gap-2 text-xs text-[#1c2731]"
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
                                                    : prev.filter(
                                                        (id) => id !== b.id,
                                                      ),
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

                              {!isSelf && (
                                <fieldset className="space-y-2">
                                  <legend className="text-xs font-semibold text-[#1c2731]">
                                    Permissões detalhadas
                                  </legend>
                                  {PERMISSION_LABELS.map((perm) => (
                                    <label
                                      key={perm.key}
                                      className="flex items-center gap-2 text-xs text-[#1c2731]"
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
                              )}

                              <button
                                type="button"
                                disabled={savingMember}
                                onClick={() =>
                                  handleSaveMemberAccess(member.id)
                                }
                                className="cursor-pointer rounded-xl bg-[#2e6f6d] px-4 py-2 text-xs font-bold text-white hover:bg-[#235957] disabled:opacity-60"
                              >
                                {savingMember ? "Salvando..." : "Salvar"}
                              </button>
                            </div>
                          )}

                          {isConfirmingRevoke && (
                            <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                              <p className="font-semibold">
                                Confirmar revogação de acesso?
                              </p>
                              <p className="mt-1">
                                O acesso desta conta será bloqueado
                                imediatamente, preservando o histórico de
                                autoria.
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busyActionId === member.id}
                                  onClick={() =>
                                    handleConfirmRevokeMember(member.id)
                                  }
                                  className="cursor-pointer rounded-xl bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                                >
                                  {busyActionId === member.id
                                    ? "Revogando..."
                                    : "Sim, revogar agora"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeMemberId(null)}
                                  className="cursor-pointer rounded-xl border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-900"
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

                {/* Convites (admin) */}
                {isAdmin && (
                  <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
                    <h2 className="text-base font-extrabold text-[#1c2731]">
                      Convidar babá ou responsável
                    </h2>
                    <p className="mt-1 text-xs text-[#5a6772]">
                      O link gerado é individual, tem validade e só pode ser
                      aceito pelo e-mail convidado.
                    </p>

                    <form
                      onSubmit={handleCreateInvite}
                      className="mt-4 space-y-4"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor="inviteEmail"
                            className="block text-xs font-semibold text-[#1c2731]"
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
                            className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="inviteRole"
                            className="block text-xs font-semibold text-[#1c2731]"
                          >
                            Papel
                          </label>
                          <select
                            id="inviteRole"
                            value={inviteRole}
                            onChange={(e) =>
                              handleInviteRoleChange(
                                e.target.value as FamilyRole,
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm"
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
                            className="block text-xs font-semibold text-[#1c2731]"
                          >
                            Validade
                          </label>
                          <select
                            id="inviteHours"
                            value={inviteHours}
                            onChange={(e) =>
                              setInviteHours(Number(e.target.value))
                            }
                            className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm"
                          >
                            <option value={24}>24 horas</option>
                            <option value={72}>3 dias (72h)</option>
                            <option value={168}>7 dias</option>
                          </select>
                        </div>
                      </div>

                      <fieldset className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-4">
                        <legend className="px-1 text-xs font-semibold text-[#1c2731]">
                          Permissões iniciais do convite
                        </legend>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {PERMISSION_LABELS.map((perm) => (
                            <label
                              key={perm.key}
                              className="flex items-center gap-2 text-xs text-[#1c2731]"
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
                        className="cursor-pointer rounded-2xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#235957] disabled:opacity-60"
                      >
                        {creatingInvite
                          ? "Gerando link..."
                          : "Gerar link de convite"}
                      </button>
                    </form>

                    {generatedInviteUrl && (
                      <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                        <p className="text-xs font-bold text-emerald-900">
                          Link de convite gerado (exibido uma única vez):
                        </p>
                        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            readOnly
                            value={generatedInviteUrl}
                            aria-label="Link de convite gerado"
                            className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 font-mono text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleCopyInviteLink}
                            className="cursor-pointer rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                          >
                            {copiedLink ? "Copiado!" : "Copiar link"}
                          </button>
                        </div>
                      </div>
                    )}

                    {invitations.length > 0 && (
                      <ul className="mt-5 space-y-2.5">
                        {invitations.map((inv) => {
                          const isConfirming = confirmRevokeInviteId === inv.id;
                          return (
                            <li
                              key={inv.id}
                              className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-bold text-[#1c2731]">
                                    {inv.invited_email} ·{" "}
                                    <span className="text-[#2e6f6d]">
                                      {FAMILY_ROLE_LABELS_PT_BR[inv.role]}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-[#5a6772]">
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
                                    className="cursor-pointer rounded-xl border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                                  >
                                    Revogar convite
                                  </button>
                                )}
                              </div>
                              {isConfirming && (
                                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#e9e2d8] pt-2.5">
                                  <span className="text-red-800">
                                    Invalidar este convite?
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busyActionId === inv.id}
                                    onClick={() =>
                                      handleConfirmRevokeInvite(inv.id)
                                    }
                                    className="cursor-pointer rounded-lg bg-red-700 px-3 py-1 font-semibold text-white"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmRevokeInviteId(null)
                                    }
                                    className="cursor-pointer rounded-lg border border-[#dcd4c8] bg-white px-3 py-1 font-semibold"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}
              </>
            )}

            {/* Auditoria (admin) */}
            {familySubTab === "audit" && isAdmin && activeMembership && (
              <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
                <h2 className="text-base font-extrabold text-[#1c2731]">
                  Trilha de auditoria — {activeMembership.family.name}
                </h2>
                <p className="mt-1 text-xs text-[#5a6772]">
                  Registros imutáveis gravados automaticamente no PostgreSQL.
                </p>
                {auditLogs.length === 0 ? (
                  <p className="mt-4 text-sm text-[#5a6772]">
                    Nenhum evento de auditoria registrado ainda.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {auditLogs.map((log) => (
                      <li
                        key={log.id}
                        className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] px-4 py-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#1c2731]">
                            {AUDIT_ACTION_LABELS[log.action] ?? log.action} ·{" "}
                            <code className="rounded bg-white px-1.5 py-0.5 text-[11px]">
                              {log.entity_type}
                            </code>
                          </span>
                          <span className="text-[#5a6772]">
                            {formatDateTimeBR(log.created_at, displayTimezone)}
                          </span>
                        </div>
                        {log.changed_fields.length > 0 && (
                          <p className="mt-1 text-[#5a6772]">
                            Campos alterados: {log.changed_fields.join(", ")}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Meu perfil e Privacidade LGPD */}
            {familySubTab === "profile" && (
              <>
              <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
                <h2 className="text-base font-extrabold text-[#1c2731]">
                  Meu perfil
                </h2>
                <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="profileEmail"
                      className="block text-xs font-semibold text-[#1c2731]"
                    >
                      E-mail da conta
                    </label>
                    <input
                      id="profileEmail"
                      type="email"
                      disabled
                      value={userEmail}
                      className="mt-1 w-full rounded-xl border border-[#e9e2d8] bg-[#faf7f2] px-3.5 py-2.5 text-sm text-[#5a6772]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="profileFullName"
                        className="block text-xs font-semibold text-[#1c2731]"
                      >
                        Nome exibido nos registros
                      </label>
                      <input
                        id="profileFullName"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="profilePhone"
                        className="block text-xs font-semibold text-[#1c2731]"
                      >
                        Telefone (opcional)
                      </label>
                      <input
                        id="profilePhone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="profileTz"
                      className="block text-xs font-semibold text-[#1c2731]"
                    >
                      Fuso horário preferido
                    </label>
                    <select
                      id="profileTz"
                      value={preferredTz}
                      onChange={(e) => setPreferredTz(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm"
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
                    className="cursor-pointer rounded-2xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#235957] disabled:opacity-60"
                  >
                    {savingProfile ? "Salvando..." : "Salvar perfil"}
                  </button>
                </form>
              </section>

              <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
                <h2 className="text-base font-extrabold text-[#1c2731]">
                  🔒 Privacidade e proteção infantil (LGPD)
                </h2>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#5a6772]">
                  <li>
                    • <strong className="text-[#1c2731]">Isolamento por família:</strong>{" "}
                    todas as tabelas usam Row Level Security (RLS) no banco de
                    dados; participantes revogados perdem acesso imediatamente.
                  </li>
                  <li>
                    • <strong className="text-[#1c2731]">Fotos privadas sem GPS/EXIF:</strong>{" "}
                    metadados da câmera e localização são removidos antes do envio
                    e as fotos usam links temporários que expiram em 5 minutos.
                  </li>
                  <li>
                    • <strong className="text-[#1c2731]">Limite de uso:</strong>{" "}
                    o BabyCare registra apenas informações inseridas pelos
                    responsáveis e nunca realiza diagnósticos ou prescrições
                    médicas.
                  </li>
                </ul>

                {isAdmin && activeMembership && (
                  <div className="mt-4 border-t border-[#e9e2d8] pt-4">
                    <p className="text-xs font-semibold text-[#1c2731]">
                      Portabilidade de dados (Art. 18 da LGPD)
                    </p>
                    <p className="mt-0.5 text-xs text-[#5a6772]">
                      Baixe uma cópia em JSON dos bebês e registros da família{" "}
                      <strong>{activeMembership.family.name}</strong>.
                    </p>
                    <button
                      type="button"
                      disabled={exportingLgpd}
                      onClick={handleExportFamilyData}
                      className="mt-3 cursor-pointer rounded-xl border border-[#2e6f6d] bg-white px-4 py-2 text-xs font-bold text-[#2e6f6d] transition hover:bg-[#e6f2f1] disabled:opacity-60"
                    >
                      {exportingLgpd
                        ? "Gerando exportação..."
                        : "Exportar dados da família (JSON)"}
                    </button>
                  </div>
                )}
              </section>
              </>
            )}
          </div>
        )}

      {registerModalOpen && selectedBaby && (
        <ActivitySelectorModal
          babyName={selectedBaby.nickname || selectedBaby.name}
          categories={permittedCategories}
          activeSleepStartedLabel={
            activeSleep
              ? formatTimeBR(activeSleep.occurred_at, displayTimezone)
              : null
          }
          onSelect={(cat) => {
            setRegisterModalOpen(false);
            setQuickSheetCategory(cat);
          }}
          onClose={() => setRegisterModalOpen(false)}
        />
      )}

      {quickSheetCategory && activeMembership && selectedBaby && (
        <QuickEventSheet
          familyId={activeMembership.family.id}
          baby={selectedBaby}
          userId={userId}
          canUploadPhotos={
            isAdmin || activeMembership.permissions.canUploadPhotos
          }
          category={quickSheetCategory}
          timeZone={displayTimezone}
          activeSleep={activeSleep}
          todaySleepEvents={[
            ...(activeSleep &&
            !reportTodayEvents.some((ev) => ev.id === activeSleep.id)
              ? [activeSleep]
              : []),
            ...reportTodayEvents.filter((ev) => ev.event_type === "sleep"),
          ]}
          onClose={() => setQuickSheetCategory(null)}
          onFeedback={handleFeedback}
        />
      )}

      {notificationsOpen && activeMembership && (
        <NotificationsDrawer
          familyId={activeMembership.family.id}
          familyName={activeMembership.family.name}
          userId={userId}
          isAdmin={isAdmin}
          timeZone={displayTimezone}
          notifications={notifications}
          preferences={notificationPreferences}
          onClose={() => setNotificationsOpen(false)}
          onFeedback={handleFeedback}
        />
      )}
    </AppShell>
  );
}
