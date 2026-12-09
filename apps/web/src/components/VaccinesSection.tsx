"use client";

import {
  AlertTriangle,
  Bell,
  BookmarkCheck,
  Calendar,
  CalendarDays,
  CheckCircle2,
  FileBadge2,
  FileImage,
  History,
  Info,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Syringe,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  VACCINE_LOCATION_TYPE_LABELS_PT_BR,
  VACCINE_RECORD_ORIGIN_LABELS_PT_BR,
  VACCINE_VERIFICATION_LABELS_PT_BR,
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
  formatDateTimeBR,
  formatIsoDateBR,
  type EvaluatedVaccineSlot,
} from "@babycare/domain";
import { EmptyState } from "@/components/ui";
import {
  VaccineCalendarTimeline,
  type CalendarStatusFilter,
} from "@/components/vaccines/VaccineCalendarTimeline";
import { VaccineDigitalCard } from "@/components/vaccines/VaccineDigitalCard";
import { VaccineRecordForm } from "@/components/vaccines/VaccineRecordForm";
import { VaccineReminderSettings } from "@/components/vaccines/VaccineReminderSettings";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

export type VaccinesViewMode = "calendar" | "card" | "history";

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
    };

/**
 * Saúde → Vacinas (BabyCare Colorido Premium — Fases 3, 4 e 5).
 * Calendário vacinal automático baseado na data de nascimento com suporte independente
 * aos calendários oficiais PNI 2026 e SBIm 2026/2027, registro guiado de aplicações,
 * doses históricas anteriores à criação da conta, Carteirinha Digital, PDF local e lembretes.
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
  initialView = "calendar",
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
  const formWrapperRef = useRef<HTMLDivElement | null>(null);

  const [activeSchedule, setActiveSchedule] = useState<VaccineScheduleSource>(
    preferredVaccineSchedule,
  );
  const [savingPreference, setSavingPreference] = useState(false);
  const [activeView, setActiveView] = useState<VaccinesViewMode>(initialView);
  const [statusFilter, setStatusFilter] = useState<CalendarStatusFilter>("all");
  const [formState, setFormState] = useState<FormModeState>({ open: false });
  const [showReminders, setShowReminders] = useState(false);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (formState.open) {
      requestAnimationFrame(() => {
        formWrapperRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      });
    }
  }, [formState.open, formState]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxVaccine, setLightboxVaccine] =
    useState<BabyVaccineRecord | null>(null);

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

  function canModify(item: BabyVaccineRecord): boolean {
    return (
      isAdmin || canEditAny || (item.created_by === userId && canEditOwn)
    );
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

  function handleKpiClick(filter: CalendarStatusFilter) {
    setStatusFilter(filter);
    setActiveView("calendar");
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
    <div className="space-y-5">
      {/* Cabeçalho principal + Seletor PNI / SBIm */}
      <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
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

          <div className="flex flex-wrap gap-2">
            {canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowReminders(false);
                    setFormState((prev) =>
                      prev.open && !prev.historicalMode && !prev.editingVaccine
                        ? { open: false }
                        : {
                            open: true,
                            prefillSlot: null,
                            editingVaccine: null,
                            historicalMode: false,
                          },
                    );
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9]"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  <span>Registrar vacina</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowReminders(false);
                    setFormState({
                      open: true,
                      prefillSlot: null,
                      editingVaccine: null,
                      historicalMode: true,
                    });
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-3.5 py-2 text-xs font-extrabold text-[#6D28D9] transition hover:bg-[#F3EEFF]"
                >
                  <History aria-hidden="true" className="h-4 w-4" />
                  <span>Doses anteriores</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setFormState({ open: false });
                setShowReminders((prev) => !prev);
              }}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-extrabold transition ${
                showReminders
                  ? "border-[#7C3AED] bg-[#F3EEFF] text-[#6D28D9]"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
              }`}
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
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#7C3AED] bg-white px-2.5 text-[11px] font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF] disabled:opacity-60"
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

          {/* Selo de fonte, versão e transparência */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#172554]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
              Fonte: {plan.metadata.version}
            </span>
            <span>
              Atualização oficial: {formatIsoDateBR(plan.metadata.updatedAt)}
            </span>
          </div>
        </div>

        {/* Alerta caso falte data de nascimento */}
        {!babyBirthDate && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Informe a data de nascimento de {babyName}</strong> para
                calcularmos automaticamente as datas previstas do calendário{" "}
                {plan.metadata.shortName}.
              </span>
            </div>
            {onOpenBabyProfile && (
              <button
                type="button"
                onClick={onOpenBabyProfile}
                className="min-h-9 cursor-pointer rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-700"
              >
                Completar cadastro do bebê
              </button>
            )}
          </div>
        )}

        {/* Painel Resumo (5 indicadores clicáveis) */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => handleKpiClick("applied")}
            className="cursor-pointer rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-3 text-left transition hover:shadow-xs"
          >
            <span className="block text-[11px] font-bold text-emerald-800">
              Aplicadas
            </span>
            <span className="mt-1 block text-xl font-extrabold tabular-nums text-emerald-900">
              {plan.summary.applied}
            </span>
            <span className="text-[10px] text-emerald-700">
              de {plan.summary.totalRoutine} de rotina
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleKpiClick("in_window")}
            className="cursor-pointer rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3 text-left transition hover:shadow-xs"
          >
            <span className="block text-[11px] font-bold text-[#6D28D9]">
              No período
            </span>
            <span className="mt-1 block text-xl font-extrabold tabular-nums text-[#7C3AED]">
              {plan.summary.inWindow}
            </span>
            <span className="text-[10px] text-[#6D28D9]">janela atual</span>
          </button>

          <button
            type="button"
            onClick={() => handleKpiClick("upcoming")}
            className="cursor-pointer rounded-2xl border border-sky-200 bg-[#EFF6FF] p-3 text-left transition hover:shadow-xs"
          >
            <span className="block text-[11px] font-bold text-sky-800">
              Próximas
            </span>
            <span className="mt-1 block text-xl font-extrabold tabular-nums text-sky-900">
              {plan.summary.upcoming}
            </span>
            <span className="text-[10px] text-sky-700">até 45 dias</span>
          </button>

          <button
            type="button"
            onClick={() => handleKpiClick("pending")}
            className="cursor-pointer rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left transition hover:shadow-xs"
          >
            <span className="block text-[11px] font-bold text-[#475569]">
              Pendentes
            </span>
            <span className="mt-1 block text-xl font-extrabold tabular-nums text-[#172554]">
              {plan.summary.pending}
            </span>
            <span className="text-[10px] text-[#64748B]">faixas futuras</span>
          </button>

          <button
            type="button"
            onClick={() => handleKpiClick("attention")}
            className={`col-span-2 cursor-pointer rounded-2xl border p-3 text-left transition hover:shadow-xs sm:col-span-1 ${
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
              className={`mt-1 block text-xl font-extrabold tabular-nums ${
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
              atualização / checar
            </span>
          </button>
        </div>

        {/* Próxima dose prevista */}
        {plan.nextExpectedSlot && babyBirthDate && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-gradient-to-r from-[#FAF8FF] to-[#F3EEFF]/60 p-4">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#7C3AED]" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6D28D9]">
                  Próxima dose prevista ({plan.metadata.shortName})
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#172554]">
                  {plan.nextExpectedSlot.catalogItem?.displayName ??
                    plan.nextExpectedSlot.rule.vaccineCode}{" "}
                  · {plan.nextExpectedSlot.rule.doseDisplayLabel}
                </p>
                <p className="text-xs text-[#475569] tabular-nums">
                  Faixa: <strong>{plan.nextExpectedSlot.rule.phaseLabel}</strong>
                  {plan.nextExpectedSlot.recommendedDateIso
                    ? ` · Prevista para ${formatIsoDateBR(plan.nextExpectedSlot.recommendedDateIso)}`
                    : ""}
                </p>
              </div>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() =>
                  setFormState({
                    open: true,
                    prefillSlot: plan.nextExpectedSlot,
                    editingVaccine: null,
                    historicalMode: false,
                  })
                }
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 text-xs font-extrabold text-white transition hover:bg-[#6D28D9]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Registrar aplicação</span>
              </button>
            )}
          </div>
        )}

        {/* Banner de histórico incompleto */}
        {plan.hasIncompleteHistory && canCreate && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Histórico vacinal pode estar incompleto:</strong> como{" "}
                {babyName} já tem mais de 4 meses e poucas doses anteriores
                constam aqui, você pode transcrever facilmente as vacinas já
                tomadas na caderneta física.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setFormState({
                  open: true,
                  prefillSlot: null,
                  editingVaccine: null,
                  historicalMode: true,
                })
              }
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-700"
            >
              <History className="h-3.5 w-3.5" />
              <span>Registrar doses anteriores</span>
            </button>
          </div>
        )}

        {/* Alternador Calendário por idade x Carteirinha digital x Histórico aplicado */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveView("calendar")}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold transition ${
              activeView === "calendar"
                ? "border-[#172554] bg-[#172554] text-white"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8] hover:text-[#172554]"
            }`}
          >
            <CalendarDays aria-hidden="true" className="h-4 w-4" />
            <span>Calendário por idade</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView("card")}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold transition ${
              activeView === "card"
                ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                : "border-[#DDD6FE] bg-[#FAF8FF] text-[#6D28D9] hover:bg-[#F3EEFF]"
            }`}
          >
            <FileBadge2 aria-hidden="true" className="h-4 w-4" />
            <span>Carteirinha digital</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView("history")}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold transition ${
              activeView === "history"
                ? "border-[#172554] bg-[#172554] text-white"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8] hover:text-[#172554]"
            }`}
          >
            <ListChecks aria-hidden="true" className="h-4 w-4" />
            <span>Histórico aplicado ({vaccines.length})</span>
          </button>
        </div>

        {/* Aviso informativo permanente (não médico) */}
        <p className="mt-3 flex items-start gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
          <Info
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]"
          />
          <span>{VACCINE_CLINICAL_DISCLAIMER}</span>
        </p>
      </section>

      {/* Preferências de lembretes de vacinação por responsável e criança */}
      {showReminders && (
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
      )}

      {/* Formulário guiado de aplicação (nova, pré-preenchida, histórica ou edição) */}
      {formState.open &&
        (formState.editingVaccine
          ? canModify(formState.editingVaccine)
          : canCreate) && (
          <div ref={formWrapperRef}>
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
              onClose={() => setFormState({ open: false })}
              onSaved={() => {
                setFormState({ open: false });
                router.refresh();
              }}
              onReloaded={() => router.refresh()}
              onFeedback={onFeedback}
            />
          </div>
        )}

      {/* Visão 1: Calendário automático por faixa etária */}
      {activeView === "calendar" && (
        <VaccineCalendarTimeline
          plan={plan}
          statusFilter={statusFilter}
          onChangeStatusFilter={setStatusFilter}
          canCreate={canCreate}
          canModifyRecord={canModify}
          onRegisterSlot={(slot) =>
            setFormState({
              open: true,
              prefillSlot: slot,
              editingVaccine: null,
              historicalMode: false,
            })
          }
          onEditRecord={(rec) =>
            setFormState({
              open: true,
              prefillSlot: null,
              editingVaccine: rec,
              historicalMode: Boolean(rec.is_historical_entry),
            })
          }
          onViewReceipt={(rec) => setLightboxVaccine(rec)}
        />
      )}

      {/* Visão 2: Carteirinha Digital + Exportação PDF local */}
      {activeView === "card" && (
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
          onRegisterSlot={(slot) =>
            setFormState({
              open: true,
              prefillSlot: slot,
              editingVaccine: null,
              historicalMode: false,
            })
          }
          onEditRecord={(rec) =>
            setFormState({
              open: true,
              prefillSlot: null,
              editingVaccine: rec,
              historicalMode: Boolean(rec.is_historical_entry),
            })
          }
          onViewReceipt={(rec) => setLightboxVaccine(rec)}
          onFeedback={onFeedback}
        />
      )}

      {/* Visão 2: Histórico completo de doses aplicadas */}
      {activeView === "history" &&
        (vaccines.length === 0 ? (
          <EmptyState
            title="Nenhuma vacina confirmada ainda"
            description={`Use o calendário ${plan.metadata.shortName} ou clique em "Registrar vacina" para confirmar aplicações reais ou transcrever doses anteriores da caderneta física.`}
            icon={<Syringe aria-hidden="true" className="h-6 w-6" />}
            actionLabel={canCreate ? "Registrar primeira vacina" : undefined}
            onAction={
              canCreate
                ? () =>
                    setFormState({
                      open: true,
                      prefillSlot: null,
                      editingVaccine: null,
                      historicalMode: false,
                    })
                : undefined
            }
          />
        ) : (
          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#172554]">
                Histórico cronológico de doses confirmadas ({vaccines.length})
              </h3>
              <span className="text-[11px] text-[#64748B]">
                Mais recentes primeiro
              </span>
            </div>

            <ul className="mt-4 space-y-3">
              {vaccines.map((item) => {
                const editable = canModify(item);
                const confirming = confirmDeleteId === item.id;
                const lightboxUrls = getLightboxUrls(item);
                const hasReceipt = lightboxUrls.length > 0;

                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-4 ${
                      item.needs_review
                        ? "border-red-200 bg-[#FEF2F2]/40"
                        : "border-[#E2E8F0] bg-[#FDF2F8]/35"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CheckCircle2
                            aria-hidden="true"
                            className="h-4 w-4 text-emerald-600"
                          />
                          <h4 className="text-sm font-extrabold text-[#172554]">
                            {item.vaccine_name}
                          </h4>
                          {item.dose_label && (
                            <span className="rounded-full bg-[#FDF2F8] px-2.5 py-0.5 text-[11px] font-bold text-[#BE185D] ring-1 ring-[#FBCFE8]">
                              {item.dose_label}
                            </span>
                          )}
                          {item.schedule_source &&
                            item.schedule_source !== "other" && (
                              <span className="rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#6D28D9]">
                                {item.schedule_source === "pni" ? "PNI" : "SBIm"}
                              </span>
                            )}
                          {item.is_historical_entry && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] ring-1 ring-[#DDD6FE]">
                              <History className="h-3 w-3" />
                              Dose histórica
                            </span>
                          )}
                          {item.needs_review && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                              Revisão necessária
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-semibold tabular-nums text-[#172554]">
                          Aplicada em {formatIsoDateBR(item.administered_on)}
                          {item.administered_time
                            ? ` às ${item.administered_time.slice(0, 5)}`
                            : ""}
                          {item.manufacturer ? ` · ${item.manufacturer}` : ""}
                          {item.lot_number ? ` · Lote ${item.lot_number}` : ""}
                        </p>

                        {(item.clinic_or_location ||
                          item.location_type ||
                          item.doctor_label ||
                          item.professional_name) && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#64748B]">
                            {(item.clinic_or_location || item.location_type) && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {item.clinic_or_location ||
                                  (item.location_type
                                    ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[
                                        item.location_type
                                      ]
                                    : "")}
                              </span>
                            )}
                            {(item.doctor_label || item.professional_name) && (
                              <span>
                                Profissional:{" "}
                                {item.doctor_label ?? item.professional_name}
                              </span>
                            )}
                          </div>
                        )}

                        {(item.administration_route || item.anatomical_site) && (
                          <p className="text-[11px] text-[#64748B]">
                            {[item.administration_route, item.anatomical_site]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}

                        {item.adverse_reaction_notes && (
                          <p className="text-xs text-amber-900">
                            <strong>Reação observada:</strong>{" "}
                            {item.adverse_reaction_notes}
                          </p>
                        )}

                        {item.notes && (
                          <p className="text-xs leading-relaxed text-[#475569]">
                            {item.notes}
                          </p>
                        )}

                        {item.review_reason && (
                          <p className="rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-[11px] text-red-900">
                            <strong>Motivo da revisão:</strong>{" "}
                            {item.review_reason}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#64748B]">
                          <span>Registrado por {item.author_name}</span>
                          {item.updated_by && item.editor_name && (
                            <span className="font-semibold text-[#6D28D9]">
                              · Editado por {item.editor_name} (
                              {formatDateTimeBR(item.updated_at, timeZone)})
                            </span>
                          )}
                          {item.record_origin && (
                            <span>
                              ·{" "}
                              {
                                VACCINE_RECORD_ORIGIN_LABELS_PT_BR[
                                  item.record_origin
                                ]
                              }
                            </span>
                          )}
                          {item.verification_status && (
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#475569] ring-1 ring-[#E2E8F0]">
                              {
                                VACCINE_VERIFICATION_LABELS_PT_BR[
                                  item.verification_status
                                ]
                              }
                            </span>
                          )}
                          {!hasReceipt && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                              Sem comprovante anexado
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {hasReceipt && (
                          <button
                            type="button"
                            onClick={() => setLightboxVaccine(item)}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                          >
                            <FileImage className="h-3.5 w-3.5" />
                            <span>
                              Comprovante
                              {lightboxUrls.length > 1
                                ? ` (${lightboxUrls.length})`
                                : ""}
                            </span>
                          </button>
                        )}

                        {editable && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setFormState({
                                  open: true,
                                  prefillSlot: null,
                                  editingVaccine: item,
                                  historicalMode: Boolean(
                                    item.is_historical_entry,
                                  ),
                                })
                              }
                              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#475569] transition hover:border-[#A78BFA] hover:text-[#172554]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Editar</span>
                            </button>

                            {confirming ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => handleDelete(item)}
                                  className="min-h-9 cursor-pointer rounded-xl bg-red-600 px-3 text-xs font-extrabold text-white hover:bg-red-700 disabled:opacity-60"
                                >
                                  Confirmar exclusão
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#475569]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Excluir registro de ${item.vaccine_name}`}
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 text-xs font-bold text-red-700 transition hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

      {/* Lightbox de comprovantes privados com URL assinada de curta duração */}
      {lightboxVaccine && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Comprovante privado de ${lightboxVaccine.vaccine_name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxVaccine(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#172554]">
                  {lightboxVaccine.vaccine_name}
                  {lightboxVaccine.dose_label
                    ? ` · ${lightboxVaccine.dose_label}`
                    : ""}
                </h3>
                <p className="text-xs text-[#64748B] tabular-nums">
                  Aplicada em {formatIsoDateBR(lightboxVaccine.administered_on)}{" "}
                  · Link privado temporário (expira em 5 min)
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

            <div className="mt-4 space-y-4">
              {getLightboxUrls(lightboxVaccine).map((file) => (
                <figure key={file.id} className="space-y-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={file.url}
                    alt={`${file.label} — ${lightboxVaccine.vaccine_name}`}
                    className="max-h-[65vh] w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] object-contain"
                  />
                  <figcaption className="text-center text-xs font-semibold text-[#64748B]">
                    {file.label}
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
