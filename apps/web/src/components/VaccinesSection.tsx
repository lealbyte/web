"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookmarkCheck,
  Calendar,
  CalendarDays,
  CheckCircle2,
  FileBadge2,
  FileImage,
  History,
  Info,
  Pencil,
  Plus,
  ShieldCheck,
  Syringe,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type BabyVaccineRecord,
  type DoctorRecord,
  type VaccinationReminderPreferencesRecord,
  type VaccineScheduleSource,
} from "@babycare/types";
import {
  VACCINE_CLINICAL_DISCLAIMER,
  VACCINE_SCHEDULE_METADATA,
  evaluateBabyVaccinationSchedule,
  formatBabyAgePtBr,
  formatIsoDateBR,
  type EvaluatedVaccineSlot,
} from "@babycare/domain";
import {
  VaccineCalendarTimeline,
  type CalendarStatusFilter,
} from "@/components/vaccines/VaccineCalendarTimeline";
import { VaccineDigitalCard } from "@/components/vaccines/VaccineDigitalCard";
import { VaccineRecordForm } from "@/components/vaccines/VaccineRecordForm";
import { VaccineReminderSettings } from "@/components/vaccines/VaccineReminderSettings";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

export type VaccinesViewMode = "overview" | "calendar" | "card";

interface VaccinesSectionProps {
  familyId: string;
  familyName: string;
  babyId: string;
  babyName: string;
  babyFullName?: string;
  babyNickname?: string | null;
  babyBirthDate: string | null;
  preferredVaccineSchedule?: VaccineScheduleSource;
  initialView?: VaccinesViewMode;
  userId: string;
  timeZone: string;
  isAdmin: boolean;
  canCreate: boolean;
  canUploadPhotos: boolean;
  canEditOwn: boolean;
  canEditAny: boolean;
  doctors: DoctorRecord[];
  vaccines: BabyVaccineRecord[];
  reminderPreferences?: VaccinationReminderPreferencesRecord | null;
  onOpenBabyProfile?: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

type FormModeState =
  | { open: false }
  | {
      open: true;
      prefillSlot: EvaluatedVaccineSlot | null;
      editingVaccine: BabyVaccineRecord | null;
      historicalMode: boolean;
      expandMoreInfo?: boolean;
    };

function slotBadgeStyle(status: EvaluatedVaccineSlot["status"]): string {
  if (status === "overdue_review") {
    return "border-amber-300 bg-amber-50 text-amber-900";
  }
  if (status === "in_window") {
    return "border-[#DDD6FE] bg-[#F3EEFF] text-[#6D28D9]";
  }
  if (status === "upcoming") {
    return "border-sky-200 bg-[#EFF6FF] text-sky-800";
  }
  return "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]";
}

/**
 * Saúde → Vacinas (BabyCare Colorido Premium).
 * Tela principal limpa com resumo compacto, ação principal "Registrar vacina",
 * lista compacta de pendentes/próximas, aplicações recentes e abertura sob demanda
 * de "Carteirinha de vacinação" e "Calendário vacinal". Formulário progressivo
 * e lembretes abrem em modal dedicado (z-50), garantindo resposta imediata em desktop e mobile.
 */
export function VaccinesSection({
  familyId,
  familyName,
  babyId,
  babyName,
  babyFullName,
  babyNickname = null,
  babyBirthDate,
  preferredVaccineSchedule = "pni",
  initialView = "overview",
  userId,
  timeZone,
  isAdmin,
  canCreate,
  canUploadPhotos,
  canEditOwn,
  canEditAny,
  doctors,
  vaccines,
  reminderPreferences = null,
  onOpenBabyProfile,
  onFeedback,
}: VaccinesSectionProps) {
  const router = useRouter();
  const sectionTopRef = useRef<HTMLDivElement | null>(null);

  const [activeSchedule, setActiveSchedule] = useState<VaccineScheduleSource>(
    preferredVaccineSchedule,
  );
  const [savingPreference, setSavingPreference] = useState(false);
  const [activeView, setActiveView] = useState<VaccinesViewMode>(initialView);
  const [statusFilter, setStatusFilter] = useState<CalendarStatusFilter>("all");
  const [formState, setFormState] = useState<FormModeState>({ open: false });
  const [showReminders, setShowReminders] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxVaccine, setLightboxVaccine] =
    useState<BabyVaccineRecord | null>(null);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  // Fecha o modal de lembretes/lightbox com Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (lightboxVaccine) {
        setLightboxVaccine(null);
      } else if (showReminders) {
        setShowReminders(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxVaccine, showReminders]);

  const plan = useMemo(
    () =>
      evaluateBabyVaccinationSchedule({
        birthDate: babyBirthDate,
        scheduleSource: activeSchedule,
        records: vaccines,
        timeZone,
      }),
    [babyBirthDate, activeSchedule, vaccines, timeZone],
  );

  const babyAgeLabel = babyBirthDate ? formatBabyAgePtBr(babyBirthDate) : null;
  const attentionCount = plan.summary.overdueReview + plan.summary.needsReview;

  // Lista compacta de vacinas pendentes/próximas para a tela principal (máx. 5)
  const compactPendingSlots = useMemo(() => {
    const priority = plan.slots.filter(
      (s) =>
        !s.appliedRecord &&
        !s.rule.isConditional &&
        (s.status === "overdue_review" ||
          s.status === "in_window" ||
          s.status === "upcoming"),
    );
    if (priority.length > 0) {
      return priority.slice(0, 5);
    }
    return plan.slots
      .filter(
        (s) =>
          !s.appliedRecord && !s.rule.isConditional && s.status === "pending",
      )
      .slice(0, 5);
  }, [plan.slots]);

  const totalPendingRoutine = useMemo(
    () =>
      plan.slots.filter((s) => !s.appliedRecord && !s.rule.isConditional)
        .length,
    [plan.slots],
  );

  // Aplicações mais recentes (compacto, até 3 na tela principal)
  const recentAppliedVaccines = useMemo(
    () =>
      [...vaccines]
        .filter((v) => !v.deleted_at)
        .sort((a, b) => b.administered_on.localeCompare(a.administered_on))
        .slice(0, 3),
    [vaccines],
  );

  function canModify(item: BabyVaccineRecord): boolean {
    return (
      isAdmin || canEditAny || (item.created_by === userId && canEditOwn)
    );
  }

  function navigateToView(
    nextView: VaccinesViewMode,
    nextFilter?: CalendarStatusFilter,
  ) {
    setShowReminders(false);
    if (nextFilter !== undefined) {
      setStatusFilter(nextFilter);
    }
    setActiveView(nextView);
    window.requestAnimationFrame(() => {
      sectionTopRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function openNewVaccineModal(opts?: {
    prefillSlot?: EvaluatedVaccineSlot | null;
    historicalMode?: boolean;
  }) {
    setShowReminders(false);
    setFormState({
      open: true,
      prefillSlot: opts?.prefillSlot ?? null,
      editingVaccine: null,
      historicalMode: Boolean(opts?.historicalMode),
      expandMoreInfo: false,
    });
  }

  function openEditVaccineModal(
    rec: BabyVaccineRecord,
    expandMoreInfo = false,
  ) {
    setShowReminders(false);
    setFormState({
      open: true,
      prefillSlot: null,
      editingVaccine: rec,
      historicalMode: Boolean(rec.is_historical_entry),
      expandMoreInfo,
    });
  }

  async function handleSavePreferredSchedule() {
    if (!canCreate && !isAdmin) return;
    setSavingPreference(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("babies")
        .update({ preferred_vaccine_schedule: activeSchedule })
        .eq("id", babyId)
        .eq("family_id", familyId);

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      onFeedback(
        "success",
        `Calendário padrão de ${babyName} atualizado para ${VACCINE_SCHEDULE_METADATA[activeSchedule].shortName}.`,
      );
      router.refresh();
    } catch {
      onFeedback(
        "error",
        "Não foi possível salvar a preferência de calendário.",
      );
    } finally {
      setSavingPreference(false);
    }
  }

  async function handleDelete(item: BabyVaccineRecord) {
    setBusyId(item.id);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("baby_vaccines")
        .update({ deleted_at: new Date().toISOString(), updated_by: userId })
        .eq("id", item.id)
        .eq("family_id", familyId);

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      setConfirmDeleteId(null);
      onFeedback("success", `Registro de ${item.vaccine_name} removido.`);
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao remover o registro de vacina.");
    } finally {
      setBusyId(null);
    }
  }

  function getLightboxUrls(record: BabyVaccineRecord): Array<{
    id: string;
    url: string;
    label: string;
  }> {
    const urls: Array<{ id: string; url: string; label: string }> = [];
    const seen = new Set<string>();
    for (const att of record.attachments ?? []) {
      if (att.signed_url && !seen.has(att.storage_path)) {
        seen.add(att.storage_path);
        urls.push({
          id: att.id,
          url: att.signed_url,
          label: att.caption || "Comprovante privado",
        });
      }
    }
    if (
      record.receipt_signed_url &&
      record.receipt_storage_path &&
      !seen.has(record.receipt_storage_path)
    ) {
      urls.push({
        id: "legacy-receipt",
        url: record.receipt_signed_url,
        label: "Comprovante privado",
      });
    }
    return urls;
  }

  return (
    <div ref={sectionTopRef} className="space-y-5">
      {/* =====================================================================
          VISÃO PRINCIPAL LIMPA ("overview") — sem Carteirinha e sem Calendário expandidos
         ===================================================================== */}
      {activeView === "overview" && (
        <>
          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
            {/* Cabeçalho "Vacinas" + criança ativa */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F8] text-[#EC4899]"
                >
                  <Syringe className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#172554]">
                    Vacinas · {babyName}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {babyBirthDate
                      ? `Nascimento: ${formatIsoDateBR(babyBirthDate)}${babyAgeLabel ? ` (${babyAgeLabel})` : ""} · ${vaccines.length} dose(s) confirmada(s)`
                      : `Caderneta vacinal privada · ${vaccines.length} dose(s) confirmada(s)`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => openNewVaccineModal()}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl bg-[#7C3AED] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9]"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    <span>Registrar vacina</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setFormState({ open: false });
                    setShowReminders(true);
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-extrabold text-[#475569] transition hover:border-[#A78BFA] hover:text-[#172554]"
                >
                  <Bell aria-hidden="true" className="h-4 w-4" />
                  <span>
                    Lembretes
                    {reminderPreferences?.notify_before_window
                      ? ` (${reminderPreferences.days_before_window}d)`
                      : ""}
                  </span>
                </button>
              </div>
            </div>

            {/* Botões secundários sob demanda: Carteirinha de vacinação e Calendário vacinal */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => navigateToView("card")}
                className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-4 py-3 text-left transition hover:border-[#7C3AED] hover:bg-[#F3EEFF]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#7C3AED] shadow-2xs">
                    <FileBadge2 aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="block text-xs font-extrabold text-[#172554]">
                      Carteirinha de vacinação
                    </span>
                    <span className="block text-[11px] text-[#64748B]">
                      Histórico aplicado, comprovantes e Exportar PDF
                    </span>
                  </div>
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#6D28D9] tabular-nums ring-1 ring-[#DDD6FE]">
                  {vaccines.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigateToView("calendar", "all")}
                className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-left transition hover:border-[#A78BFA] hover:bg-[#FAF8FF]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#172554] shadow-2xs">
                    <CalendarDays aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="block text-xs font-extrabold text-[#172554]">
                      Calendário vacinal
                    </span>
                    <span className="block text-[11px] text-[#64748B]">
                      {plan.metadata.shortName} e SBIm · faixas por idade
                    </span>
                  </div>
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#475569] tabular-nums ring-1 ring-[#E2E8F0]">
                  {plan.summary.totalRoutine}
                </span>
              </button>
            </div>

            {/* Resumo compacto (clicável -> abre Calendário vacinal já filtrado) */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => navigateToView("calendar", "applied")}
                className="cursor-pointer rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-3 text-left transition hover:shadow-xs"
              >
                <span className="block text-[11px] font-bold text-emerald-800">
                  Aplicadas
                </span>
                <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-emerald-950">
                  {plan.summary.applied}
                </span>
                <span className="text-[10px] text-emerald-700">
                  de {plan.summary.totalRoutine} de rotina
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigateToView("calendar", "in_window")}
                className="cursor-pointer rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3 text-left transition hover:shadow-xs"
              >
                <span className="block text-[11px] font-bold text-[#6D28D9]">
                  No período
                </span>
                <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-[#7C3AED]">
                  {plan.summary.inWindow}
                </span>
                <span className="text-[10px] text-[#6D28D9]">janela atual</span>
              </button>

              <button
                type="button"
                onClick={() => navigateToView("calendar", "upcoming")}
                className="cursor-pointer rounded-2xl border border-sky-200 bg-[#EFF6FF] p-3 text-left transition hover:shadow-xs"
              >
                <span className="block text-[11px] font-bold text-sky-800">
                  Próximas
                </span>
                <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-sky-900">
                  {plan.summary.upcoming}
                </span>
                <span className="text-[10px] text-sky-700">até 45 dias</span>
              </button>

              <button
                type="button"
                onClick={() => navigateToView("calendar", "attention")}
                className={`cursor-pointer rounded-2xl border p-3 text-left transition hover:shadow-xs ${
                  attentionCount > 0
                    ? "border-amber-300 bg-[#FFFBEB]"
                    : "border-[#E2E8F0] bg-[#F8FAFC]"
                }`}
              >
                <span
                  className={`block text-[11px] font-bold ${
                    attentionCount > 0 ? "text-amber-900" : "text-[#475569]"
                  }`}
                >
                  Conferir / Revisão
                </span>
                <span
                  className={`mt-0.5 block text-xl font-extrabold tabular-nums ${
                    attentionCount > 0 ? "text-amber-900" : "text-[#172554]"
                  }`}
                >
                  {attentionCount}
                </span>
                <span
                  className={`text-[10px] ${
                    attentionCount > 0 ? "text-amber-800" : "text-[#64748B]"
                  }`}
                >
                  {attentionCount > 0 ? "checar / atualizar" : "em dia"}
                </span>
              </button>
            </div>

            {/* Transparência resumida da fonte + atalho discreto para doses anteriores */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#475569]">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#059669]"
                />
                Referência ativa: {plan.metadata.version} (atualizada em{" "}
                {formatIsoDateBR(plan.metadata.updatedAt)})
              </span>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => openNewVaccineModal({ historicalMode: true })}
                  className="inline-flex cursor-pointer items-center gap-1 font-bold text-[#6D28D9] hover:underline"
                >
                  <History aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Registrar doses anteriores</span>
                </button>
              )}
            </div>

            {/* Alerta caso falte data de nascimento */}
            {!babyBirthDate && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    <strong>Informe a data de nascimento de {babyName}</strong>{" "}
                    para calcularmos automaticamente as datas previstas do
                    calendário {plan.metadata.shortName}.
                  </span>
                </div>
                {onOpenBabyProfile && (
                  <button
                    type="button"
                    onClick={onOpenBabyProfile}
                    className="min-h-10 cursor-pointer rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-700"
                  >
                    Completar cadastro do bebê
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Lista compacta de vacinas pendentes / próximas */}
          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#172554]">
                  Próximas e pendentes ({totalPendingRoutine})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Toque em uma vacina para registrar a aplicação já
                  pré-selecionada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToView("calendar", "all")}
                className="cursor-pointer text-xs font-extrabold text-[#7C3AED] hover:underline"
              >
                Abrir Calendário vacinal
              </button>
            </div>

            {compactPendingSlots.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-emerald-200 bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-emerald-900">
                Todas as doses de rotina previstas no {plan.metadata.shortName}{" "}
                já constam como confirmadas!
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {compactPendingSlots.map((slot) => {
                  const displayName =
                    slot.catalogItem?.displayName ?? slot.rule.vaccineCode;
                  return (
                    <div
                      key={slot.rule.id}
                      data-testid={`pending-vaccine-card-${slot.rule.vaccineCode}`}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 transition hover:border-[#C4B5FD]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-[#172554]">
                            {displayName}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#6D28D9] ring-1 ring-[#DDD6FE]">
                            {slot.rule.doseDisplayLabel}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${slotBadgeStyle(slot.status)}`}
                          >
                            {slot.statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                          Faixa: <strong>{slot.rule.phaseLabel}</strong>
                          {slot.recommendedDateIso
                            ? ` · Prevista para ${formatIsoDateBR(slot.recommendedDateIso)}`
                            : ""}
                        </p>
                      </div>

                      {canCreate && (
                        <button
                          type="button"
                          onClick={() =>
                            openNewVaccineModal({ prefillSlot: slot })
                          }
                          className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C3AED] bg-white px-3.5 text-xs font-extrabold text-[#7C3AED] transition hover:bg-[#7C3AED] hover:text-white"
                        >
                          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Registrar aplicação</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {plan.hasIncompleteHistory && canCreate && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Já aplicou doses antes de criar a conta? Transcreva da
                    caderneta física sem perder o histórico.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openNewVaccineModal({ historicalMode: true })}
                  className="min-h-9 cursor-pointer rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-700"
                >
                  Doses anteriores
                </button>
              </div>
            )}
          </section>

          {/* Aplicações recentes (resumo compacto — sem expandir a Carteirinha completa) */}
          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#172554]">
                  Aplicações recentes ({vaccines.length})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Últimas doses confirmadas na caderneta de {babyName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToView("card")}
                className="cursor-pointer text-xs font-extrabold text-[#7C3AED] hover:underline"
              >
                Abrir Carteirinha de vacinação
              </button>
            </div>

            {recentAppliedVaccines.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center">
                <p className="text-xs font-bold text-[#172554]">
                  Nenhuma aplicação confirmada ainda.
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Use &ldquo;Registrar vacina&rdquo; acima para incluir a
                  primeira dose aplicada.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {recentAppliedVaccines.map((item) => {
                  const editable = canModify(item);
                  const hasReceipt = Boolean(
                    item.receipt_signed_url ||
                      (item.attachments &&
                        item.attachments.some((a) => a.signed_url)),
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/50 p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CheckCircle2
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-emerald-600"
                          />
                          <span className="text-sm font-extrabold text-[#172554]">
                            {item.vaccine_name}
                          </span>
                          {item.dose_label && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                              {item.dose_label}
                            </span>
                          )}
                          <span className="text-xs font-bold tabular-nums text-[#475569]">
                            {formatIsoDateBR(item.administered_on)}
                          </span>
                        </div>
                        {(item.manufacturer ||
                          item.lot_number ||
                          item.clinic_or_location) && (
                          <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                            {[
                              item.manufacturer,
                              item.lot_number ? `Lote ${item.lot_number}` : null,
                              item.clinic_or_location,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {hasReceipt && (
                          <button
                            type="button"
                            onClick={() => setLightboxVaccine(item)}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white px-2.5 text-xs font-bold text-[#7C3AED] hover:bg-[#F3EEFF]"
                          >
                            <FileImage className="h-3.5 w-3.5" />
                            <span>Comprovante</span>
                          </button>
                        )}
                        {editable && (
                          <button
                            type="button"
                            onClick={() => openEditVaccineModal(item)}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {editable &&
                          (confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleDelete(item)}
                                className="min-h-9 cursor-pointer rounded-xl bg-red-600 px-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-2 text-xs font-bold text-[#475569]"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Remover ${item.vaccine_name}`}
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#94A3B8] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="mt-4 flex items-start gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
              <Info
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]"
              />
              <span>{VACCINE_CLINICAL_DISCLAIMER}</span>
            </p>
          </section>
        </>
      )}

      {/* =====================================================================
          PAINEL SOB DEMANDA 1: CARTEIRINHA DE VACINAÇÃO ("card")
         ===================================================================== */}
      {activeView === "card" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[22px] border border-[#DDD6FE] bg-white px-4 py-3 shadow-2xs">
            <button
              type="button"
              onClick={() => navigateToView("overview")}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-xs font-extrabold text-[#172554] transition hover:border-[#A78BFA] hover:bg-[#FAF8FF]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Voltar para Vacinas</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigateToView("calendar", "all")}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
              >
                <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Calendário vacinal</span>
              </button>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => openNewVaccineModal()}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 text-xs font-extrabold text-white hover:bg-[#6D28D9]"
                >
                  <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Registrar vacina</span>
                </button>
              )}
            </div>
          </div>

          <VaccineDigitalCard
            familyName={familyName}
            babyName={babyFullName || babyName}
            babyNickname={babyNickname}
            babyBirthDate={babyBirthDate}
            timeZone={timeZone}
            plan={plan}
            vaccines={vaccines}
            canCreate={canCreate}
            canModifyRecord={canModify}
            onRegisterSlot={(slot) => openNewVaccineModal({ prefillSlot: slot })}
            onEditRecord={(rec) => openEditVaccineModal(rec, false)}
            onViewReceipt={(rec) => setLightboxVaccine(rec)}
            onFeedback={onFeedback}
          />
        </div>
      )}

      {/* =====================================================================
          PAINEL SOB DEMANDA 2: CALENDÁRIO VACINAL ("calendar")
         ===================================================================== */}
      {activeView === "calendar" && (
        <div className="space-y-4">
          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateToView("overview")}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-xs font-extrabold text-[#172554] transition hover:border-[#A78BFA] hover:bg-[#FAF8FF]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                <span>Voltar para Vacinas</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToView("card")}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 text-xs font-bold text-[#6D28D9] hover:bg-[#F3EEFF]"
                >
                  <FileBadge2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Carteirinha de vacinação</span>
                </button>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => openNewVaccineModal()}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 text-xs font-extrabold text-white hover:bg-[#6D28D9]"
                  >
                    <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Registrar vacina</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4">
              <h2 className="text-base font-extrabold text-[#172554]">
                Calendário vacinal · {babyName}
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Calendários oficiais independentes (PNI e SBIm) calculados pela
                data de nascimento, sem marcar vacinas automaticamente.
              </p>
            </div>

            {/* Seletor independente PNI 2026 x SBIm 2026/2027 */}
            <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#172554]">
                  Calendário de referência ativo (independentes)
                </span>
                {activeSchedule !== preferredVaccineSchedule &&
                  (isAdmin || canCreate) && (
                    <button
                      type="button"
                      disabled={savingPreference}
                      onClick={handleSavePreferredSchedule}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#7C3AED] bg-white px-2.5 text-[11px] font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF] disabled:opacity-60"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      <span>
                        {savingPreference
                          ? "Salvando..."
                          : `Definir ${VACCINE_SCHEDULE_METADATA[activeSchedule].shortName} como padrão`}
                      </span>
                    </button>
                  )}
              </div>

              <div
                role="tablist"
                aria-label="Selecionar calendário vacinal"
                className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {(["pni", "sbim"] as const).map((src) => {
                  const meta = VACCINE_SCHEDULE_METADATA[src];
                  const selected = activeSchedule === src;
                  const isDefault = preferredVaccineSchedule === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveSchedule(src)}
                      className={`flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-2xl border px-3.5 py-2.5 text-left transition ${
                        selected
                          ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                          : "border-[#E2E8F0] bg-white text-[#172554] hover:border-[#A78BFA]"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-extrabold">
                          {meta.shortName}
                        </span>
                        {isDefault && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              selected
                                ? "bg-white/20 text-white"
                                : "bg-[#F3EEFF] text-[#6D28D9]"
                            }`}
                          >
                            Padrão
                          </span>
                        )}
                      </div>
                      <span
                        className={`mt-0.5 text-[11px] ${
                          selected ? "text-white/90" : "text-[#64748B]"
                        }`}
                      >
                        {src === "pni"
                          ? "Rede pública (SUS) · Ministério da Saúde"
                          : "Sociedade Brasileira de Imunizações · Rede privada"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selo explícito de fonte, versão e data oficial */}
              <div className="mt-2.5 space-y-1 text-[11px] text-[#475569]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1 font-bold text-[#172554]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                    Fonte oficial: {plan.metadata.version}
                  </span>
                  <span>
                    Atualização de referência:{" "}
                    <strong>{formatIsoDateBR(plan.metadata.updatedAt)}</strong>
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  {plan.metadata.displayName} — {plan.metadata.audienceExplanation}{" "}
                  O BabyCare utiliza versões vigentes atualizáveis e não utiliza
                  tabelas antigas de 2021/2022 como regra ativa.
                </p>
              </div>
            </div>
          </section>

          <VaccineCalendarTimeline
            plan={plan}
            statusFilter={statusFilter}
            onChangeStatusFilter={setStatusFilter}
            canCreate={canCreate}
            canModifyRecord={canModify}
            onRegisterSlot={(slot) => openNewVaccineModal({ prefillSlot: slot })}
            onEditRecord={(rec) => openEditVaccineModal(rec, false)}
            onViewReceipt={(rec) => setLightboxVaccine(rec)}
          />
        </div>
      )}

      {/* =====================================================================
          MODAL DEDICADO (z-50): FORMULÁRIO PROGRESSIVO DE VACINA
          Resolve cliques sem ação visível e conflito de scroll/camada em mobile e desktop
         ===================================================================== */}
      {formState.open &&
        (formState.editingVaccine
          ? canModify(formState.editingVaccine)
          : canCreate) && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Registrar aplicação de vacina"
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#172554]/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
              <VaccineRecordForm
                key={
                  formState.editingVaccine
                    ? `edit-${formState.editingVaccine.id}-${formState.editingVaccine.updated_at}`
                    : formState.prefillSlot
                      ? `slot-${formState.prefillSlot.rule.id}`
                      : formState.historicalMode
                        ? "historical"
                        : "new"
                }
                familyId={familyId}
                babyId={babyId}
                babyName={babyName}
                babyBirthDate={babyBirthDate}
                userId={userId}
                timeZone={timeZone}
                activeSchedule={activeSchedule}
                canUploadPhotos={canUploadPhotos}
                doctors={doctors}
                existingVaccines={vaccines}
                prefillSlot={formState.prefillSlot}
                editingVaccine={formState.editingVaccine}
                historicalMode={formState.historicalMode}
                initialExpandMoreInfo={Boolean(formState.expandMoreInfo)}
                onClose={() => setFormState({ open: false })}
                onSaved={() => {
                  setFormState({ open: false });
                  router.refresh();
                }}
                onReloaded={() => router.refresh()}
                onFeedback={onFeedback}
              />
            </div>
          </div>
        )}

      {/* =====================================================================
          MODAL DEDICADO (z-50): LEMBRETES DE VACINAÇÃO
         ===================================================================== */}
      {showReminders && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preferências de lembretes de vacinação"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#172554]/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
            <VaccineReminderSettings
              familyId={familyId}
              babyId={babyId}
              babyName={babyName}
              userId={userId}
              isAdmin={isAdmin}
              preferences={reminderPreferences}
              plan={plan}
              onClose={() => setShowReminders(false)}
              onFeedback={onFeedback}
            />
          </div>
        </div>
      )}

      {/* Lightbox seguro para comprovantes privados (URL assinada de curta duração) */}
      {lightboxVaccine && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Comprovantes privados de ${lightboxVaccine.vaccine_name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/75 p-4 backdrop-blur-xs"
          onClick={() => setLightboxVaccine(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#172554]">
                  {lightboxVaccine.vaccine_name}
                  {lightboxVaccine.dose_label
                    ? ` · ${lightboxVaccine.dose_label}`
                    : ""}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Aplicada em {formatIsoDateBR(lightboxVaccine.administered_on)}{" "}
                  · Comprovante privado (link temporário)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxVaccine(null)}
                aria-label="Fechar comprovante"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {getLightboxUrls(lightboxVaccine).map((att) => (
                <figure
                  key={att.id}
                  className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={`Comprovante privado de ${lightboxVaccine.vaccine_name}`}
                    className="max-h-[60vh] w-full object-contain"
                  />
                  <figcaption className="px-3 py-2 text-[11px] font-semibold text-[#64748B]">
                    {att.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
