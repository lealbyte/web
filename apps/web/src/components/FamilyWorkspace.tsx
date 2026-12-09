"use client";

import {
  Baby,
  Bell,
  Calendar,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  HeartPulse,
  Images,
  Lock,
  Plus,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Syringe,
  TrendingUp,
  UserCog,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_ROLE_PERMISSIONS,
  FAMILY_ROLE_LABELS_PT_BR,
  RELATIONSHIP_OPTIONS_PT_BR,
  type AuditLogRecord,
  type BabyAppointmentRecord,
  type BabyGrowthMeasurementRecord,
  type BabyRecord,
  type BabyVaccineRecord,
  type DoctorRecord,
  type EventType,
  type FamilyInvitationRecord,
  type FamilyMemberRecord,
  type FamilyPermissions,
  type FamilyRecord,
  type FamilyRole,
  type MemberBabyAccessRecord,
  type NotificationPreferencesRecord,
  type NotificationRecord,
  type ProfileRecord,
  type TimelineEventRecord,
  type VaccinationReminderPreferencesRecord,
} from "@babycare/types";
import {
  BRAZILIAN_TIMEZONES,
  DEFAULT_FAMILY_TIMEZONE,
  createFamilySchema,
  createInvitationSchema,
  updateProfileSchema,
} from "@babycare/validation";
import {
  formatDateTimeBR,
  formatTimeBR,
  getInitials,
  getLocalDateKey,
} from "@babycare/domain";
import { ORDERED_CATEGORY_TYPES } from "@/design-system/tokens";
import { AppointmentsSection } from "@/components/AppointmentsSection";
import { BabiesSection } from "@/components/BabiesSection";
import { DailyDashboardAndTimeline } from "@/components/DailyDashboardAndTimeline";
import { DoctorsSection } from "@/components/DoctorsSection";
import { GrowthSection } from "@/components/GrowthSection";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import { NotificationsDrawer } from "@/components/NotificationsDrawer";
import { QuickEventSheet } from "@/components/QuickEventSheet";
import { ReportsSection } from "@/components/ReportsSection";
import { ShiftHandoffCard } from "@/components/ShiftHandoffCard";
import {
  VaccinesSection,
  type VaccinesViewMode,
} from "@/components/VaccinesSection";
import {
  ActivitySelectorModal,
  AppShell,
  EmptyState,
  FORM_INPUT_CLASS,
  FamilyHeader,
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
  doctors?: DoctorRecord[];
  appointments?: BabyAppointmentRecord[];
  vaccines?: BabyVaccineRecord[];
  vaccinationReminderPreferences?: VaccinationReminderPreferencesRecord | null;
  growthMeasurements?: BabyGrowthMeasurementRecord[];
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
  doctors = [],
  appointments = [],
  vaccines = [],
  vaccinationReminderPreferences = null,
  growthMeasurements = [],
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

  const [eventsVersion, setEventsVersion] = useState(0);
  const bumpEventsVersion = useCallback(
    () => setEventsVersion((v) => v + 1),
    [],
  );

  const realtimeStatus = useFamilyRealtime(
    activeMembership?.family.id ?? null,
    userId,
    bumpEventsVersion,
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

  const canViewHealthNotes = Boolean(
    isAdmin || activeMembership?.permissions.canViewHealthNotes,
  );

  const [activeNav, setActiveNav] = useState<PrimaryNavTab>(
    selectedBaby ? "home" : "more",
  );

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeNav]);

  const [healthSubTab, setHealthSubTab] = useState<
    "vaccines" | "growth" | "appointments" | "doctors"
  >(canViewHealthNotes ? "vaccines" : "appointments");

  const [vaccinesInitialView, setVaccinesInitialView] =
    useState<VaccinesViewMode>("overview");

  const effectiveHealthSubTab =
    !canViewHealthNotes &&
    (healthSubTab === "vaccines" ||
      healthSubTab === "growth" ||
      healthSubTab === "doctors")
      ? "appointments"
      : healthSubTab;

  const [familySubTab, setFamilySubTab] = useState<
    "babies" | "members" | "handoff" | "audit" | "profile"
  >(selectedBaby ? "members" : activeMembership ? "babies" : "members");

  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [quickSheetCategory, setQuickSheetCategory] =
    useState<EventType | null>(null);
  const [editingEvent, setEditingEvent] = useState<TimelineEventRecord | null>(
    null,
  );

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
  const [inviteHours, setInviteHours] = useState<number | null>(72);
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

  const hideBottomNav = Boolean(
    registerModalOpen || quickSheetCategory || editingEvent || notificationsOpen,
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
            onOpenQuickSheet={(cat) => {
              setEditingEvent(null);
              setQuickSheetCategory(cat);
            }}
            onEditEvent={(ev) => {
              setQuickSheetCategory(null);
              setEditingEvent(ev);
            }}
            onEventMutated={bumpEventsVersion}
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

      {/* 3. SAÚDE — Vacinas, Crescimento, Consultas e Médicos */}
      {activeNav === "health" &&
        (activeMembership ? (
          <div className="space-y-5">
            <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]"
                  >
                    <HeartPulse className="h-5 w-5" />
                  </span>
                  <div>
                    <h1 className="text-lg font-extrabold text-[#172554]">
                      Saúde
                    </h1>
                    <p className="text-xs text-[#64748B]">
                      {selectedBaby
                        ? `Vacinas, crescimento, consultas e médicos de ${selectedBaby.nickname || selectedBaby.name}.`
                        : "Acompanhamento de saúde e rede médica da família."}
                    </p>
                  </div>
                </div>
                {selectedBaby && (
                  <span className="rounded-full border border-[#DDD6FE] bg-[#FAF8FF] px-3 py-1 text-[11px] font-bold text-[#6D28D9]">
                    Bebê selecionado: {selectedBaby.nickname || selectedBaby.name}
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {canViewHealthNotes && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaccinesInitialView("overview");
                      setHealthSubTab("vaccines");
                    }}
                    className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                      effectiveHealthSubTab === "vaccines"
                        ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                    }`}
                  >
                    <Syringe aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      Vacinas ({vaccines.length})
                    </span>
                  </button>
                )}

                {canViewHealthNotes && (
                  <button
                    type="button"
                    onClick={() => setHealthSubTab("growth")}
                    className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                      effectiveHealthSubTab === "growth"
                        ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                    }`}
                  >
                    <TrendingUp
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="truncate">
                      Crescimento ({growthMeasurements.length})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setHealthSubTab("appointments")}
                  className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                    effectiveHealthSubTab === "appointments"
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                  }`}
                >
                  <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    Consultas ({appointments.length})
                  </span>
                </button>

                {canViewHealthNotes && (
                  <button
                    type="button"
                    onClick={() => setHealthSubTab("doctors")}
                    className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                      effectiveHealthSubTab === "doctors"
                        ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                    }`}
                  >
                    <Stethoscope
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="truncate">
                      Médicos ({doctors.filter((d) => d.is_active).length})
                    </span>
                  </button>
                )}
              </div>
            </section>

            {/* Sub-aba Médicos (escopo da família) */}
            {effectiveHealthSubTab === "doctors" && canViewHealthNotes && (
              <DoctorsSection
                familyId={activeMembership.family.id}
                userId={userId}
                isAdmin={isAdmin}
                canCreate={activeMembership.permissions.canCreateEvents}
                canEditOwn={activeMembership.permissions.canEditOwnEvents}
                canEditAny={activeMembership.permissions.canEditAnyEvent}
                doctors={doctors}
                onFeedback={handleFeedback}
              />
            )}

            {/* Sub-abas por bebê: Vacinas, Crescimento e Consultas */}
            {effectiveHealthSubTab !== "doctors" &&
              (selectedBaby ? (
                <>
                  {effectiveHealthSubTab === "vaccines" &&
                    canViewHealthNotes && (
                      <VaccinesSection
                        key={selectedBaby.id}
                        familyId={activeMembership.family.id}
                        familyName={activeMembership.family.name}
                        babyId={selectedBaby.id}
                        babyName={selectedBaby.nickname || selectedBaby.name}
                        babyFullName={selectedBaby.name}
                        babyNickname={selectedBaby.nickname}
                        babyBirthDate={selectedBaby.birth_date}
                        preferredVaccineSchedule={
                          selectedBaby.preferred_vaccine_schedule ?? "pni"
                        }
                        initialView={vaccinesInitialView}
                        userId={userId}
                        timeZone={displayTimezone}
                        isAdmin={isAdmin}
                        canCreate={activeMembership.permissions.canCreateEvents}
                        canUploadPhotos={
                          isAdmin || activeMembership.permissions.canUploadPhotos
                        }
                        canEditOwn={
                          activeMembership.permissions.canEditOwnEvents
                        }
                        canEditAny={
                          activeMembership.permissions.canEditAnyEvent
                        }
                        doctors={doctors}
                        vaccines={vaccines}
                        reminderPreferences={vaccinationReminderPreferences}
                        onOpenBabyProfile={() => {
                          setActiveNav("more");
                          setFamilySubTab("babies");
                        }}
                        onFeedback={handleFeedback}
                      />
                    )}

                  {effectiveHealthSubTab === "growth" && canViewHealthNotes && (
                    <GrowthSection
                      familyId={activeMembership.family.id}
                      babyId={selectedBaby.id}
                      babyName={selectedBaby.nickname || selectedBaby.name}
                      babyBirthDate={selectedBaby.birth_date}
                      whoReferenceSex={selectedBaby.who_reference_sex ?? null}
                      userId={userId}
                      timeZone={displayTimezone}
                      isAdmin={isAdmin}
                      canCreate={activeMembership.permissions.canCreateEvents}
                      canEditOwn={activeMembership.permissions.canEditOwnEvents}
                      canEditAny={activeMembership.permissions.canEditAnyEvent}
                      appointments={appointments}
                      doctors={doctors}
                      measurements={growthMeasurements}
                      onOpenBabyProfile={() => {
                        setActiveNav("more");
                        setFamilySubTab("babies");
                      }}
                      onFeedback={handleFeedback}
                    />
                  )}

                  {effectiveHealthSubTab === "appointments" && (
                    <AppointmentsSection
                      familyId={activeMembership.family.id}
                      babyId={selectedBaby.id}
                      babyName={selectedBaby.nickname || selectedBaby.name}
                      userId={userId}
                      timeZone={displayTimezone}
                      isAdmin={isAdmin}
                      canCreate={activeMembership.permissions.canCreateEvents}
                      canEditOwn={activeMembership.permissions.canEditOwnEvents}
                      canEditAny={activeMembership.permissions.canEditAnyEvent}
                      canManageDoctors={Boolean(
                        isAdmin ||
                          (activeMembership.permissions.canCreateEvents &&
                            activeMembership.permissions.canViewHealthNotes),
                      )}
                      doctors={doctors}
                      appointments={appointments}
                      onFeedback={handleFeedback}
                    />
                  )}
                </>
              ) : (
                <EmptyState
                  title="Selecione ou cadastre um bebê"
                  description="Vacinas, crescimento e consultas são organizados individualmente para cada bebê autorizado."
                  icon={<Baby aria-hidden="true" className="h-6 w-6" />}
                  actionLabel="Ir para Bebês"
                  onAction={() => {
                    setActiveNav("more");
                    setFamilySubTab("babies");
                  }}
                />
              ))}
          </div>
        ) : (
          <EmptyState
            title="Crie ou selecione uma família"
            description="Os registros de saúde ficam protegidos e isolados dentro de cada família."
            actionLabel="Ir para Família"
            onAction={() => {
              setActiveNav("more");
              setFamilySubTab("members");
            }}
          />
        ))}

      {/* 4. RELATÓRIOS — Tela 17 (Filtros globais, gráficos interativos, médias diárias e comparativos) */}
      {activeNav === "reports" &&
        activeMembership &&
        (selectedBaby ? (
          <ReportsSection
            familyId={activeMembership.family.id}
            familyName={activeMembership.family.name}
            babies={activeBabies}
            selectedBabyId={selectedBaby.id}
            babyName={selectedBaby.nickname || selectedBaby.name}
            timeZone={displayTimezone}
            members={members}
            userId={userId}
            isAdmin={isAdmin}
            permissions={activeMembership.permissions}
            eventsVersion={eventsVersion}
            initialEvents={timelineEvents}
            canRegisterEvents={canRegisterEvents}
            onSelectBaby={handleBabySwitch}
            onOpenRegister={() => setRegisterModalOpen(true)}
            onEditEvent={(ev) => {
              setQuickSheetCategory(null);
              setEditingEvent(ev);
            }}
          />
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

      {/* 5. MAIS — Tela 19 (Relatórios em nível destacado fora de Mais e Configurações) */}
      {activeNav === "more" && (
        <div className="space-y-5">
          {/* Bloco destacado de Relatórios FORA de Mais e Configurações */}
          {activeMembership && selectedBaby && (
            <button
              type="button"
              onClick={() => setActiveNav("reports")}
              className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-[24px] border border-[#DDD6FE] bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] p-5 text-left text-white shadow-[0_10px_24px_-6px_rgba(124,58,237,0.38)] transition hover:brightness-[1.03] active:scale-[0.995]"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25"
                >
                  <ChartNoAxesCombined className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    Análises da rotina
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold leading-tight">
                    Relatórios · {selectedBaby.nickname || selectedBaby.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-white/90">
                    Filtros por data e categorias, gráficos interativos, médias
                    diárias e comparativo de períodos.
                  </p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition group-hover:translate-x-0.5"
              >
                <ChevronRight className="h-5 w-5" />
              </span>
            </button>
          )}

          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg font-extrabold text-[#172554]">
                  Mais e Configurações
                </h1>
                <p className="text-xs text-[#64748B]">
                  Bebês, família, fotos privadas, passagem de turno, notificações
                  e LGPD.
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
                    setFamilySubTab("profile");
                    window.requestAnimationFrame(() => {
                      document
                        .getElementById("instalar-app")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    });
                  }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 text-xs font-bold text-[#6D28D9] transition hover:bg-[#F3EEFF]"
                >
                  <Smartphone aria-hidden="true" className="h-4 w-4" />
                  <span>Instalar app</span>
                </button>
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

            {/* Sub-abas da central Mais (somente funcionalidades reais liberadas) */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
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
                  <Baby aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="truncate">Bebês ({activeBabies.length})</span>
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
                <Users aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate">Família</span>
              </button>

              {activeMembership && selectedBaby && (
                <button
                  type="button"
                  onClick={() => setFamilySubTab("handoff")}
                  className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                    familySubTab === "handoff"
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A78BFA]"
                  }`}
                >
                  <ClipboardList aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="truncate">Passagem de turno</span>
                </button>
              )}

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
                  <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="truncate">Auditoria ({auditLogs.length})</span>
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
                <UserCog aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate">Perfil e LGPD</span>
              </button>
            </div>
          </section>

          {/* Tela 24 — Passagem de turno dentro de Mais */}
          {familySubTab === "handoff" && activeMembership && selectedBaby && (
            <ShiftHandoffCard
              babyName={selectedBaby.name}
              dateKey={todayKey}
              timeZone={displayTimezone}
              events={timelineEvents}
              defaultExpanded={true}
              onFeedback={handleFeedback}
            />
          )}

          {/* Bebês dentro de Mais */}
          {familySubTab === "babies" && activeMembership && (
            <BabiesSection
              familyId={activeMembership.family.id}
              userId={userId}
              canManageBabies={canManageBabies}
              canViewHealthNotes={Boolean(
                isAdmin || activeMembership.permissions.canViewHealthNotes,
              )}
              timeZone={displayTimezone}
              babies={babies}
              activeBabyId={selectedBaby?.id ?? null}
              onSelectBaby={(babyId) => {
                handleBabySwitch(babyId);
                setActiveNav("home");
              }}
              onOpenVaccinationCard={(babyId) => {
                if (babyId !== selectedBaby?.id) {
                  handleBabySwitch(babyId);
                }
                setVaccinesInitialView("card");
                setHealthSubTab("vaccines");
                setActiveNav("health");
              }}
              onFeedback={handleFeedback}
            />
          )}

            {/* Criar nova família */}
            {familySubTab === "members" && showNewFamilyForm && (
              <section className="rounded-[24px] border border-[#DDD6FE] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
                <h2 className="text-base font-extrabold text-[#172554]">
                  Criar nova família
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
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
                      className="block text-xs font-bold text-[#172554]"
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
                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="newFamilyTz"
                      className="block text-xs font-bold text-[#172554]"
                    >
                      Fuso horário da família
                    </label>
                    <select
                      id="newFamilyTz"
                      value={newFamilyTz}
                      onChange={(e) => setNewFamilyTz(e.target.value)}
                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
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
                      className="min-h-11 cursor-pointer rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
                    >
                      {creatingFamily ? "Criando..." : "Criar família"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Tela 18 — Participantes, Permissões e Convites */}
            {familySubTab === "members" && activeMembership && (
              <>
                <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-[#172554]">
                        Participantes — {activeMembership.family.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Fuso da família: {activeMembership.family.default_timezone}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#F3EEFF] px-3 py-1 text-[11px] font-bold text-[#6D28D9]">
                      {members.filter((m) => m.status === "active").length} ativo(s)
                    </span>
                  </div>

                  <ul className="mt-4 space-y-3">
                    {members.map((member) => {
                      const isSelf = member.user_id === userId;
                      const isEditing = editingMemberId === member.id;
                      const isConfirmingRevoke =
                        confirmRevokeMemberId === member.id;
                      const authorizedBabyIds = memberBabyAccess
                        .filter((row) => row.family_member_id === member.id)
                        .map((row) => row.baby_id);
                      const displayName =
                        member.profile?.full_name || "Participante sem nome";

                      return (
                        <li
                          key={member.id}
                          className="rounded-[20px] border border-[#E2E8F0] bg-[#FAF8FF]/70 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <span
                                aria-hidden="true"
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#EDE9FE] text-xs font-extrabold text-[#7C3AED] shadow-2xs"
                              >
                                {getInitials(displayName)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-extrabold text-[#172554]">
                                    {displayName}
                                    {isSelf ? " (Você)" : ""}
                                  </span>
                                  {member.relationship_label && (
                                    <span className="rounded-full bg-[#F3EEFF] px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                                      {member.relationship_label}
                                    </span>
                                  )}
                                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B] ring-1 ring-[#E2E8F0]">
                                    {FAMILY_ROLE_LABELS_PT_BR[member.role]}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                      member.status === "active"
                                        ? "bg-[#ECFDF5] text-[#059669]"
                                        : "bg-slate-200 text-slate-700"
                                    }`}
                                  >
                                    {member.status === "active"
                                      ? "Ativo"
                                      : "Revogado"}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-[#64748B]">
                                  Entrou em{" "}
                                  <span className="tabular-nums">
                                    {formatDateTimeBR(
                                      member.joined_at,
                                      displayTimezone,
                                    )}
                                  </span>
                                  {member.role !== "admin"
                                    ? member.all_babies_access
                                      ? " · Todos os bebês"
                                      : ` · Restrito a ${authorizedBabyIds.length} bebê(s)`
                                    : ""}
                                </p>
                              </div>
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
                                  className="min-h-10 cursor-pointer rounded-xl border border-[#DDD6FE] bg-white px-3.5 py-1.5 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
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
                                    className="min-h-10 cursor-pointer rounded-xl border border-red-200 bg-white px-3.5 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-50"
                                  >
                                    Revogar acesso
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {isEditing && (
                            <div className="mt-4 space-y-4 rounded-[20px] border border-[#DDD6FE] bg-white p-4">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="block text-xs font-bold text-[#172554]">
                                    Vínculo exibido na linha do tempo
                                  </label>
                                  <select
                                    value={editRelationship}
                                    onChange={(e) =>
                                      setEditRelationship(e.target.value)
                                    }
                                    className={`mt-1.5 ${FORM_INPUT_CLASS}`}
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
                                    <label className="block text-xs font-bold text-[#172554]">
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
                                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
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
                                  <fieldset className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                                    <legend className="px-1 text-xs font-bold text-[#172554]">
                                      Bebês autorizados
                                    </legend>
                                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#172554]">
                                      <input
                                        type="checkbox"
                                        checked={editAllBabiesAccess}
                                        onChange={(e) =>
                                          setEditAllBabiesAccess(
                                            e.target.checked,
                                          )
                                        }
                                        className="h-4 w-4 accent-[#7C3AED]"
                                      />
                                      Permitir acesso a todos os bebês
                                    </label>
                                    {!editAllBabiesAccess && (
                                      <div className="space-y-1.5 pl-4 pt-1">
                                        {activeBabies.map((b) => (
                                          <label
                                            key={b.id}
                                            className="flex cursor-pointer items-center gap-2 text-xs text-[#172554]"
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
                                              className="h-4 w-4 accent-[#7C3AED]"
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
                                  <legend className="text-xs font-bold text-[#172554]">
                                    Permissões detalhadas
                                  </legend>
                                  {PERMISSION_LABELS.map((perm) => (
                                    <label
                                      key={perm.key}
                                      className="flex cursor-pointer items-center gap-2 text-xs text-[#172554]"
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
                                        className="h-4 w-4 accent-[#7C3AED]"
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
                                className="min-h-10 cursor-pointer rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#6D28D9] disabled:opacity-60"
                              >
                                {savingMember ? "Salvando..." : "Salvar alterações"}
                              </button>
                            </div>
                          )}

                          {isConfirmingRevoke && (
                            <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                              <p className="font-extrabold">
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
                                  className="min-h-10 cursor-pointer rounded-xl bg-red-700 px-3.5 py-1.5 font-bold text-white hover:bg-red-800 disabled:opacity-60"
                                >
                                  {busyActionId === member.id
                                    ? "Revogando..."
                                    : "Sim, revogar agora"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeMemberId(null)}
                                  className="min-h-10 cursor-pointer rounded-xl border border-red-300 bg-white px-3.5 py-1.5 font-bold text-red-900"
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
                  <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
                    <h2 className="text-base font-extrabold text-[#172554]">
                      Convidar babá ou responsável
                    </h2>
                    <p className="mt-1 text-xs text-[#64748B]">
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
                            className="block text-xs font-bold text-[#172554]"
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
                            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="inviteRole"
                            className="block text-xs font-bold text-[#172554]"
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
                            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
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
                            className="block text-xs font-bold text-[#172554]"
                          >
                            Validade
                          </label>
                          <select
                            id="inviteHours"
                            value={inviteHours === null ? "" : String(inviteHours)}
                            onChange={(e) =>
                              setInviteHours(
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value),
                              )
                            }
                            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                          >
                            <option value="24">24 horas</option>
                            <option value="72">3 dias (72h)</option>
                            <option value="168">7 dias</option>
                            <option value="720">30 dias</option>
                            <option value="">Indefinido (sem expiração)</option>
                          </select>
                          {inviteHours === null && (
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              Uso único, vinculado ao e-mail convidado e
                              revogável a qualquer momento.
                            </p>
                          )}
                        </div>
                      </div>

                      <fieldset className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                        <legend className="px-1 text-xs font-bold text-[#172554]">
                          Permissões iniciais do convite
                        </legend>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {PERMISSION_LABELS.map((perm) => (
                            <label
                              key={perm.key}
                              className="flex cursor-pointer items-center gap-2 text-xs text-[#172554]"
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
                                className="h-4 w-4 accent-[#7C3AED]"
                              />
                              {perm.label}
                            </label>
                          ))}
                        </div>
                      </fieldset>

                      <button
                        type="submit"
                        disabled={creatingInvite}
                        className="min-h-11 cursor-pointer rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
                      >
                        {creatingInvite
                          ? "Gerando link..."
                          : "Gerar link de convite"}
                      </button>
                    </form>

                    {generatedInviteUrl && (
                      <div className="mt-4 rounded-[20px] border border-emerald-200 bg-[#ECFDF5] p-4">
                        <p className="text-xs font-extrabold text-emerald-900">
                          Link de convite gerado (exibido uma única vez):
                        </p>
                        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            readOnly
                            value={generatedInviteUrl}
                            aria-label="Link de convite gerado"
                            className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 font-mono text-xs text-[#172554]"
                          />
                          <button
                            type="button"
                            onClick={handleCopyInviteLink}
                            className="min-h-10 cursor-pointer rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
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
                              className="rounded-[20px] border border-[#E2E8F0] bg-[#FAF8FF]/60 p-3.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-extrabold text-[#172554]">
                                    {inv.invited_email} ·{" "}
                                    <span className="text-[#7C3AED]">
                                      {FAMILY_ROLE_LABELS_PT_BR[inv.role]}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-[#64748B]">
                                    Status:{" "}
                                    <strong className="text-[#172554]">
                                      {INVITATION_STATUS_LABELS[inv.status] ??
                                        inv.status}
                                    </strong>{" "}
                                    · Validade:{" "}
                                    <span className="tabular-nums">
                                      {inv.expires_at
                                        ? formatDateTimeBR(
                                            inv.expires_at,
                                            displayTimezone,
                                          )
                                        : "Indefinido (até revogar)"}
                                    </span>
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
                                    className="min-h-9 cursor-pointer rounded-xl border border-red-200 bg-white px-3 py-1.5 font-bold text-red-700 hover:bg-red-50"
                                  >
                                    Revogar convite
                                  </button>
                                )}
                              </div>
                              {isConfirming && (
                                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5">
                                  <span className="font-semibold text-red-800">
                                    Invalidar este convite?
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busyActionId === inv.id}
                                    onClick={() =>
                                      handleConfirmRevokeInvite(inv.id)
                                    }
                                    className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1 font-bold text-white"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmRevokeInviteId(null)
                                    }
                                    className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3 py-1 font-bold text-[#172554]"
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
              <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-[#172554]">
                      Trilha de auditoria — {activeMembership.family.name}
                    </h2>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Registros imutáveis gravados automaticamente no PostgreSQL.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F3EEFF] px-3 py-1 text-[11px] font-bold text-[#6D28D9]">
                    {auditLogs.length} evento(s)
                  </span>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="mt-4 text-sm text-[#64748B]">
                    Nenhum evento de auditoria registrado ainda.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {auditLogs.map((log) => (
                      <li
                        key={log.id}
                        className="rounded-[18px] border border-[#E2E8F0] bg-[#FAF8FF]/70 px-4 py-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-[#172554]">
                            {AUDIT_ACTION_LABELS[log.action] ?? log.action} ·{" "}
                            <code className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-[#7C3AED] ring-1 ring-[#DDD6FE]">
                              {log.entity_type}
                            </code>
                          </span>
                          <span className="font-medium text-[#64748B] tabular-nums">
                            {formatDateTimeBR(log.created_at, displayTimezone)}
                          </span>
                        </div>
                        {log.changed_fields.length > 0 && (
                          <p className="mt-1 text-[#64748B]">
                            Campos alterados: {log.changed_fields.join(", ")}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Tela 26 — Meu perfil, Fuso horário e Privacidade LGPD */}
            {familySubTab === "profile" && (
              <>
                <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
                  <h2 className="text-base font-extrabold text-[#172554]">
                    Meu perfil e preferências
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Seu nome aparece na linha do tempo sempre que você salva um
                    registro.
                  </p>
                  <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="profileEmail"
                        className="block text-xs font-bold text-[#172554]"
                      >
                        E-mail da conta
                      </label>
                      <input
                        id="profileEmail"
                        type="email"
                        disabled
                        value={userEmail}
                        className="mt-1.5 w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#64748B]"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="profileFullName"
                          className="block text-xs font-bold text-[#172554]"
                        >
                          Nome exibido nos registros
                        </label>
                        <input
                          id="profileFullName"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="profilePhone"
                          className="block text-xs font-bold text-[#172554]"
                        >
                          Telefone (opcional)
                        </label>
                        <input
                          id="profilePhone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(11) 99999-9999"
                          className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="profileTz"
                        className="block text-xs font-bold text-[#172554]"
                      >
                        Fuso horário preferido
                      </label>
                      <select
                        id="profileTz"
                        value={preferredTz}
                        onChange={(e) => setPreferredTz(e.target.value)}
                        className={`mt-1.5 ${FORM_INPUT_CLASS}`}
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
                      className="min-h-11 cursor-pointer rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
                    >
                      {savingProfile ? "Salvando..." : "Salvar perfil"}
                    </button>
                  </form>
                </section>

                <InstallAppBanner variant="settings" />

                <section className="rounded-[24px] border border-[#DDD6FE] bg-[#FAF8FF] p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)] sm:p-6">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#7C3AED]">
                      <Lock aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-extrabold text-[#172554]">
                        Privacidade e proteção infantil (LGPD)
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Dados da criança protegidos por isolamento real no banco.
                      </p>
                    </div>
                  </div>

                  <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#475569]">
                    <li className="rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                      <strong className="text-[#172554]">
                        Isolamento por família:
                      </strong>{" "}
                      todas as tabelas usam Row Level Security (RLS) no banco de
                      dados; participantes revogados perdem acesso imediatamente.
                    </li>
                    <li className="rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                      <strong className="text-[#172554]">
                        Fotos privadas sem GPS/EXIF:
                      </strong>{" "}
                      metadados da câmera e localização são removidos antes do
                      envio e as fotos usam links temporários que expiram em 5
                      minutos.
                    </li>
                    <li className="rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5">
                      <strong className="text-[#172554]">Limite de uso:</strong>{" "}
                      o BabyCare registra apenas informações inseridas pelos
                      responsáveis e nunca realiza diagnósticos ou prescrições
                      médicas.
                    </li>
                  </ul>

                  {isAdmin && activeMembership && (
                    <div className="mt-4 rounded-2xl border border-[#DDD6FE] bg-white p-4">
                      <p className="text-xs font-extrabold text-[#172554]">
                        Portabilidade de dados (Art. 18 da LGPD)
                      </p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Baixe uma cópia em JSON dos bebês e registros da família{" "}
                        <strong className="text-[#172554]">
                          {activeMembership.family.name}
                        </strong>
                        .
                      </p>
                      <button
                        type="button"
                        disabled={exportingLgpd}
                        onClick={handleExportFamilyData}
                        className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-[#7C3AED] bg-white px-4 py-2 text-xs font-extrabold text-[#7C3AED] transition hover:bg-[#F3EEFF] disabled:opacity-60"
                      >
                        <Download aria-hidden="true" className="h-4 w-4" />
                        <span>
                          {exportingLgpd
                            ? "Gerando exportação..."
                            : "Exportar dados da família (JSON)"}
                        </span>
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
            setEditingEvent(null);
            setQuickSheetCategory(cat);
          }}
          onClose={() => setRegisterModalOpen(false)}
        />
      )}

      {(quickSheetCategory || editingEvent) && activeMembership && selectedBaby && (
        <QuickEventSheet
          key={
            editingEvent
              ? `edit-${editingEvent.id}-${editingEvent.updated_at ?? ""}`
              : `create-${quickSheetCategory}`
          }
          familyId={activeMembership.family.id}
          baby={selectedBaby}
          userId={userId}
          canUploadPhotos={
            isAdmin || activeMembership.permissions.canUploadPhotos
          }
          isAdmin={isAdmin}
          category={editingEvent?.event_type ?? quickSheetCategory!}
          permittedCategories={permittedCategories}
          editingEvent={editingEvent}
          timeZone={displayTimezone}
          activeSleep={activeSleep}
          todaySleepEvents={[
            ...(activeSleep &&
            !reportTodayEvents.some((ev) => ev.id === activeSleep.id)
              ? [activeSleep]
              : []),
            ...reportTodayEvents.filter((ev) => ev.event_type === "sleep"),
          ]}
          onClose={() => {
            setQuickSheetCategory(null);
            setEditingEvent(null);
          }}
          onSaved={bumpEventsVersion}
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
