"use client";

import {
  AlertTriangle,
  Calendar,
  Info,
  Pencil,
  Plus,
  Ruler,
  Scale,
  Stethoscope,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  HEIGHT_MEASUREMENT_METHOD_LABELS_PT_BR,
  type BabyAppointmentRecord,
  type BabyGrowthMeasurementRecord,
  type DoctorRecord,
  type HeightMeasurementMethod,
  type WhoReferenceSex,
} from "@babycare/types";
import {
  createGrowthMeasurementSchema,
  updateGrowthMeasurementSchema,
} from "@babycare/validation";
import {
  calculateAgeInDays,
  calculateWhoZScoreAndPercentile,
  checkGrowthPlausibilityWarnings,
  formatBabyAgePtBr,
  formatCmPtBr,
  formatDateTimeBR,
  formatIsoDateBR,
  formatTimeBR,
  formatWeightPtBr,
  formatWhoPercentilePtBr,
  formatWhoZScorePtBr,
  getLocalDateKey,
} from "@babycare/domain";
import { WhoGrowthCharts } from "@/components/WhoGrowthCharts";
import {
  ConcurrentEditBanner,
  EmptyState,
  FORM_INPUT_CLASS,
  UnsavedChangesBanner,
} from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface GrowthSectionProps {
  familyId: string;
  babyId: string;
  babyName: string;
  babyBirthDate: string | null;
  whoReferenceSex: WhoReferenceSex | null;
  userId: string;
  timeZone: string;
  isAdmin: boolean;
  canCreate: boolean;
  canEditOwn: boolean;
  canEditAny: boolean;
  appointments: BabyAppointmentRecord[];
  doctors: DoctorRecord[];
  measurements: BabyGrowthMeasurementRecord[];
  onOpenBabyProfile?: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

function defaultHeightMethodForAge(
  birthDate: string | null,
  measuredOn: string,
): HeightMeasurementMethod {
  const days = calculateAgeInDays(birthDate, measuredOn);
  if (days !== null && days >= 731) {
    return "standing_height";
  }
  return "recumbent_length";
}

/**
 * Tela 22 — Crescimento (Colorido Premium).
 * Registra e edita in-loco peso, comprimento/altura (deitado ou em pé) e perímetro cefálico,
 * recalculando automaticamente os 3 gráficos oficiais WHO por sexo e indicadores z/P.
 * Nunca classifica desenvolvimento nem realiza diagnóstico sem validação profissional.
 */
export function GrowthSection({
  familyId,
  babyId,
  babyName,
  babyBirthDate,
  whoReferenceSex,
  userId,
  timeZone,
  isAdmin,
  canCreate,
  canEditOwn,
  canEditAny,
  appointments,
  doctors,
  measurements,
  onOpenBabyProfile,
  onFeedback,
}: GrowthSectionProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement | null>(null);
  const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);
  const activeDoctors = doctors.filter((d) => d.is_active);

  const [showForm, setShowForm] = useState(
    measurements.length === 0 && canCreate,
  );

  const [editingMeasurement, setEditingMeasurement] =
    useState<BabyGrowthMeasurementRecord | null>(null);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(
    null,
  );
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);

  const [entryMode, setEntryMode] = useState<"standalone" | "appointment">(
    "standalone",
  );
  const [selectedAppointmentId, setSelectedAppointmentId] = useState("");
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [measuredOn, setMeasuredOn] = useState(todayKey);
  const [measuredTime, setMeasuredTime] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [weightUnit, setWeightUnit] = useState<"kg" | "g">("kg");
  const [heightInput, setHeightInput] = useState("");
  const [heightMethod, setHeightMethod] = useState<HeightMeasurementMethod>(
    () => defaultHeightMethodForAge(babyBirthDate, todayKey),
  );
  const [headInput, setHeadInput] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    (() => void) | null
  >(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [reloadingLatest, setReloadingLatest] = useState(false);

  const linkedArchivedDoctor =
    editingMeasurement?.doctor_id &&
    !activeDoctors.some((d) => d.id === editingMeasurement.doctor_id)
      ? doctors.find((d) => d.id === editingMeasurement.doctor_id) ?? null
      : null;

  const doctorSelectOptions = linkedArchivedDoctor
    ? [...activeDoctors, linkedArchivedDoctor]
    : activeDoctors;

  const chronological = [...measurements].sort(
    (a, b) =>
      a.measured_on.localeCompare(b.measured_on) ||
      (a.measured_time ?? "").localeCompare(b.measured_time ?? "") ||
      a.created_at.localeCompare(b.created_at),
  );
  const latestWeight =
    [...chronological].reverse().find((m) => m.weight_kg !== null) ?? null;
  const latestHeight =
    [...chronological].reverse().find((m) => m.height_cm !== null) ?? null;
  const latestHead =
    [...chronological]
      .reverse()
      .find((m) => m.head_circumference_cm !== null) ?? null;

  function canModify(item: BabyGrowthMeasurementRecord): boolean {
    return (
      isAdmin ||
      canEditAny ||
      (item.created_by === userId && canEditOwn)
    );
  }

  function parseDecimal(raw: string): number | null {
    const trimmed = raw.trim().replace(",", ".");
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isNaN(num) ? null : num;
  }

  function buildSnapshot(fields: {
    entryMode: "standalone" | "appointment";
    selectedAppointmentId: string;
    selectedDoctorId: string;
    measuredOn: string;
    measuredTime: string;
    weightInput: string;
    weightUnit: "kg" | "g";
    heightInput: string;
    heightMethod: HeightMeasurementMethod;
    headInput: string;
    notes: string;
  }): string {
    return JSON.stringify(fields);
  }

  const isDirty = (() => {
    if (!showForm) return false;
    if (editingMeasurement) {
      return (
        buildSnapshot({
          entryMode,
          selectedAppointmentId,
          selectedDoctorId,
          measuredOn,
          measuredTime,
          weightInput,
          weightUnit,
          heightInput,
          heightMethod,
          headInput,
          notes,
        }) !== initialSnapshot
      );
    }
    return Boolean(
      weightInput.trim() ||
        heightInput.trim() ||
        headInput.trim() ||
        notes.trim() ||
        selectedAppointmentId !== "" ||
        selectedDoctorId !== "" ||
        measuredTime.trim(),
    );
  })();

  function resetAndCloseForm() {
    setEditingMeasurement(null);
    setExpectedUpdatedAt(null);
    setInitialSnapshot(null);
    setEntryMode("standalone");
    setSelectedAppointmentId("");
    setSelectedDoctorId("");
    setMeasuredOn(todayKey);
    setMeasuredTime("");
    setWeightInput("");
    setWeightUnit("kg");
    setHeightInput("");
    setHeightMethod(defaultHeightMethodForAge(babyBirthDate, todayKey));
    setHeadInput("");
    setNotes("");
    setConfirmDiscardOpen(false);
    setPendingDiscardAction(null);
    setConflictMessage(null);
    setShowForm(false);
  }

  function openCreateForm() {
    setEditingMeasurement(null);
    setExpectedUpdatedAt(null);
    setInitialSnapshot(null);
    setEntryMode("standalone");
    setSelectedAppointmentId("");
    setSelectedDoctorId("");
    setMeasuredOn(todayKey);
    setMeasuredTime("");
    setWeightInput("");
    setWeightUnit("kg");
    setHeightInput("");
    setHeightMethod(defaultHeightMethodForAge(babyBirthDate, todayKey));
    setHeadInput("");
    setNotes("");
    setConfirmDiscardOpen(false);
    setPendingDiscardAction(null);
    setConflictMessage(null);
    setShowForm(true);
  }

  function populateEditForm(item: BabyGrowthMeasurementRecord) {
    const nextEntryMode: "standalone" | "appointment" = item.appointment_id
      ? "appointment"
      : "standalone";
    const nextApptId = item.appointment_id ?? "";
    const nextDocId = item.doctor_id ?? "";
    const nextMeasuredTime = item.measured_time
      ? item.measured_time.slice(0, 5)
      : "";
    const nextWeightInput =
      item.weight_kg !== null ? String(item.weight_kg).replace(".", ",") : "";
    const nextHeightInput =
      item.height_cm !== null ? String(item.height_cm).replace(".", ",") : "";
    const nextHeightMethod =
      item.height_measurement_method ??
      defaultHeightMethodForAge(babyBirthDate, item.measured_on);
    const nextHeadInput =
      item.head_circumference_cm !== null
        ? String(item.head_circumference_cm).replace(".", ",")
        : "";
    const nextNotes = item.notes ?? "";

    setEditingMeasurement(item);
    setExpectedUpdatedAt(item.updated_at);
    setEntryMode(nextEntryMode);
    setSelectedAppointmentId(nextApptId);
    setSelectedDoctorId(nextDocId);
    setMeasuredOn(item.measured_on);
    setMeasuredTime(nextMeasuredTime);
    setWeightUnit("kg");
    setWeightInput(nextWeightInput);
    setHeightInput(nextHeightInput);
    setHeightMethod(nextHeightMethod);
    setHeadInput(nextHeadInput);
    setNotes(nextNotes);
    setInitialSnapshot(
      buildSnapshot({
        entryMode: nextEntryMode,
        selectedAppointmentId: nextApptId,
        selectedDoctorId: nextDocId,
        measuredOn: item.measured_on,
        measuredTime: nextMeasuredTime,
        weightInput: nextWeightInput,
        weightUnit: "kg",
        heightInput: nextHeightInput,
        heightMethod: nextHeightMethod,
        headInput: nextHeadInput,
        notes: nextNotes,
      }),
    );
    setConfirmDeleteId(null);
    setConfirmDiscardOpen(false);
    setPendingDiscardAction(null);
    setConflictMessage(null);
    setShowForm(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  function requestProtectedTransition(action: () => void) {
    if (showForm && isDirty) {
      setPendingDiscardAction(() => action);
      setConfirmDiscardOpen(true);
      requestAnimationFrame(() => {
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      return;
    }
    action();
  }

  function handleSelectAppointment(appointmentId: string) {
    setSelectedAppointmentId(appointmentId);
    const appt = appointments.find((a) => a.id === appointmentId);
    if (appt) {
      const localDate = getLocalDateKey(appt.scheduled_at, timeZone);
      const localTime = formatTimeBR(appt.scheduled_at, timeZone);
      setMeasuredOn(localDate);
      setMeasuredTime(localTime);
      setHeightMethod(defaultHeightMethodForAge(babyBirthDate, localDate));
      if (appt.doctor_id) {
        setSelectedDoctorId(appt.doctor_id);
      }
    }
  }

  function handleChangeMeasuredOn(nextDate: string) {
    setMeasuredOn(nextDate);
    if (!editingMeasurement || !heightInput.trim()) {
      setHeightMethod(defaultHeightMethodForAge(babyBirthDate, nextDate));
    }
  }

  const previewWeightRaw = parseDecimal(weightInput);
  const previewWeightKg =
    previewWeightRaw !== null
      ? weightUnit === "g"
        ? Number((previewWeightRaw / 1000).toFixed(3))
        : previewWeightRaw
      : null;
  const previewHeightCm = parseDecimal(heightInput);
  const previewHeadCm = parseDecimal(headInput);
  const previewAgeInDays = calculateAgeInDays(babyBirthDate, measuredOn);
  const plausibilityWarnings = checkGrowthPlausibilityWarnings({
    weightKg: previewWeightKg,
    heightCm: previewHeightCm,
    headCircumferenceCm: previewHeadCm,
    ageInDays: previewAgeInDays,
  });

  async function handleReloadLatestFromServer() {
    if (!editingMeasurement) return;
    setReloadingLatest(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase
        .from("baby_growth_measurements")
        .select(
          "id, family_id, baby_id, measured_on, measured_time, weight_kg, height_cm, height_measurement_method, head_circumference_cm, appointment_id, doctor_id, notes, created_by, updated_by, deleted_at, created_at, updated_at, author:profiles!baby_growth_measurements_created_by_fkey(id, full_name), editor:profiles!baby_growth_measurements_updated_by_fkey(id, full_name)",
        )
        .eq("id", editingMeasurement.id)
        .eq("family_id", familyId)
        .is("deleted_at", null)
        .maybeSingle();

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      if (!data) {
        onFeedback(
          "error",
          "Esta medida não está mais disponível (foi removida por outro responsável).",
        );
        resetAndCloseForm();
        router.refresh();
        return;
      }

      const authorRaw = Array.isArray(data.author) ? data.author[0] : data.author;
      const editorRaw = Array.isArray(data.editor) ? data.editor[0] : data.editor;
      const latest: BabyGrowthMeasurementRecord = {
        id: data.id as string,
        family_id: data.family_id as string,
        baby_id: data.baby_id as string,
        measured_on: data.measured_on as string,
        measured_time: (data.measured_time as string | null) ?? null,
        weight_kg:
          data.weight_kg !== null && data.weight_kg !== undefined
            ? Number(data.weight_kg)
            : null,
        height_cm:
          data.height_cm !== null && data.height_cm !== undefined
            ? Number(data.height_cm)
            : null,
        height_measurement_method:
          (data.height_measurement_method as HeightMeasurementMethod | null) ??
          null,
        head_circumference_cm:
          data.head_circumference_cm !== null &&
          data.head_circumference_cm !== undefined
            ? Number(data.head_circumference_cm)
            : null,
        appointment_id: (data.appointment_id as string | null) ?? null,
        appointment_title: editingMeasurement.appointment_title ?? null,
        doctor_id: (data.doctor_id as string | null) ?? null,
        doctor_label: editingMeasurement.doctor_label ?? null,
        notes: (data.notes as string | null) ?? null,
        created_by: data.created_by as string,
        author_name: String(
          (authorRaw as { full_name?: string } | null)?.full_name ||
            editingMeasurement.author_name ||
            "Responsável",
        ),
        updated_by: (data.updated_by as string | null) ?? null,
        editor_name:
          (editorRaw as { full_name?: string } | null)?.full_name ?? null,
        deleted_at: (data.deleted_at as string | null) ?? null,
        created_at: data.created_at as string,
        updated_at: data.updated_at as string,
      };

      populateEditForm(latest);
      onFeedback("success", "Versão mais recente da medida carregada.");
      router.refresh();
    } catch {
      onFeedback("error", "Erro ao recarregar os dados atuais da medida.");
    } finally {
      setReloadingLatest(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (entryMode === "appointment" && !selectedAppointmentId) {
      onFeedback(
        "error",
        "Selecione uma consulta para vincular ou mude para Medição avulsa (data).",
      );
      return;
    }

    const rawWeight = parseDecimal(weightInput);
    const weightKg =
      rawWeight !== null
        ? weightUnit === "g"
          ? Number((rawWeight / 1000).toFixed(3))
          : rawWeight
        : null;
    const heightCm = parseDecimal(heightInput);
    const headCircumferenceCm = parseDecimal(headInput);
    const resolvedAppointmentId =
      entryMode === "appointment" && selectedAppointmentId
        ? selectedAppointmentId
        : null;

    if (editingMeasurement) {
      if (!expectedUpdatedAt) {
        onFeedback("error", "Não foi possível confirmar a versão da medida.");
        return;
      }
      const parsedUpdate = updateGrowthMeasurementSchema.safeParse({
        id: editingMeasurement.id,
        expectedUpdatedAt,
        measuredOn,
        measuredTime: measuredTime || null,
        weightKg,
        heightCm,
        heightMeasurementMethod: heightCm !== null ? heightMethod : null,
        headCircumferenceCm,
        appointmentId: resolvedAppointmentId,
        doctorId: selectedDoctorId || null,
        notes,
      });

      if (!parsedUpdate.success) {
        onFeedback(
          "error",
          parsedUpdate.error.issues[0]?.message ??
            "Verifique as medidas informadas.",
        );
        return;
      }

      setSaving(true);
      setConflictMessage(null);
      try {
        const supabase = createBrowserSupabaseClient();
        const { data: updatedRows, error } = await supabase
          .from("baby_growth_measurements")
          .update({
            measured_on: parsedUpdate.data.measuredOn,
            measured_time: parsedUpdate.data.measuredTime,
            weight_kg: parsedUpdate.data.weightKg ?? null,
            height_cm: parsedUpdate.data.heightCm ?? null,
            height_measurement_method:
              parsedUpdate.data.heightMeasurementMethod,
            head_circumference_cm: parsedUpdate.data.headCircumferenceCm ?? null,
            appointment_id: parsedUpdate.data.appointmentId,
            doctor_id: parsedUpdate.data.doctorId,
            notes: parsedUpdate.data.notes,
            updated_by: userId,
          })
          .eq("id", editingMeasurement.id)
          .eq("family_id", familyId)
          .eq("updated_at", expectedUpdatedAt)
          .is("deleted_at", null)
          .select("id, updated_at");

        if (error) {
          onFeedback("error", translateAuthError(error.message));
          return;
        }

        if (!updatedRows || updatedRows.length === 0) {
          setConflictMessage(
            "Esta medida foi alterada ou removida por outro responsável enquanto você editava. Recarregue a versão mais recente antes de salvar.",
          );
          return;
        }

        resetAndCloseForm();
        onFeedback(
          "success",
          "Medida atualizada! As curvas OMS foram recalculadas.",
        );
        router.refresh();
      } catch {
        onFeedback(
          "error",
          "Erro inesperado ao atualizar a medida. Seus dados foram preservados.",
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const parsed = createGrowthMeasurementSchema.safeParse({
      familyId,
      babyId,
      measuredOn,
      measuredTime: measuredTime || null,
      weightKg,
      heightCm,
      heightMeasurementMethod: heightCm !== null ? heightMethod : null,
      headCircumferenceCm,
      appointmentId: resolvedAppointmentId,
      doctorId: selectedDoctorId || null,
      notes,
      idempotencyKey: crypto.randomUUID(),
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique as medidas informadas.",
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("baby_growth_measurements")
        .insert({
          family_id: parsed.data.familyId,
          baby_id: parsed.data.babyId,
          measured_on: parsed.data.measuredOn,
          measured_time: parsed.data.measuredTime,
          weight_kg: parsed.data.weightKg ?? null,
          height_cm: parsed.data.heightCm ?? null,
          height_measurement_method: parsed.data.heightMeasurementMethod,
          head_circumference_cm: parsed.data.headCircumferenceCm ?? null,
          appointment_id: parsed.data.appointmentId,
          doctor_id: parsed.data.doctorId,
          notes: parsed.data.notes,
          idempotency_key: parsed.data.idempotencyKey,
          created_by: userId,
        });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      resetAndCloseForm();
      onFeedback("success", "Medida de crescimento registrada!");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao salvar a medida.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSoftDelete(id: string) {
    setBusyId(id);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("baby_growth_measurements")
        .update({ deleted_at: new Date().toISOString(), updated_by: userId })
        .eq("id", id)
        .eq("family_id", familyId);
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      if (editingMeasurement?.id === id) {
        resetAndCloseForm();
      }
      setConfirmDeleteId(null);
      onFeedback("success", "Medida removida do histórico (auditoria preservada).");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao remover a medida.");
    } finally {
      setBusyId(null);
    }
  }

  const formCanRender =
    showForm && (editingMeasurement ? canModify(editingMeasurement) : canCreate);

  return (
    <section className="space-y-4">
      <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
              <TrendingUp aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#172554]">
                Crescimento · {babyName}
              </h2>
              <p className="text-xs text-[#64748B]">
                Histórico de peso, altura e perímetro cefálico
              </p>
            </div>
          </div>

          {(canCreate || showForm) && (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  requestProtectedTransition(resetAndCloseForm);
                } else {
                  openCreateForm();
                }
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#6D28D9]"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{showForm ? "Fechar formulário" : "Nova medida"}</span>
            </button>
          )}
        </div>

        {/* Aviso obrigatório não-diagnóstico */}
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-3 text-xs leading-relaxed text-[#0C4A6E]">
          <Info
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]"
          />
          <p>
            <strong>Histórico informativo:</strong> este gráfico exibe apenas as
            medidas registradas pelos responsáveis,{" "}
            <strong>sem classificação de desenvolvimento nem diagnóstico</strong>.
            A avaliação de curvas de crescimento deve ser feita pelo pediatra.
          </p>
        </div>

        {/* Últimas medidas */}
        {measurements.length > 0 && (
          <dl className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-[18px] border border-[#DDD6FE] bg-[#FAF8FF] p-3">
              <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#7C3AED]">
                <Scale aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Peso</span>
              </dt>
              <dd className="mt-1 text-base font-extrabold text-[#172554] tabular-nums">
                {latestWeight?.weight_kg !== null &&
                latestWeight?.weight_kg !== undefined
                  ? formatWeightPtBr(latestWeight.weight_kg)
                  : "—"}
              </dd>
            </div>
            <div className="rounded-[18px] border border-[#A7F3D0] bg-[#ECFDF5] p-3">
              <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#059669]">
                <Ruler aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Altura</span>
              </dt>
              <dd className="mt-1 text-base font-extrabold text-[#172554] tabular-nums">
                {latestHeight?.height_cm !== null &&
                latestHeight?.height_cm !== undefined
                  ? formatCmPtBr(latestHeight.height_cm)
                  : "—"}
              </dd>
            </div>
            <div className="rounded-[18px] border border-[#BAE6FD] bg-[#F0F9FF] p-3">
              <dt className="truncate text-[10px] font-bold uppercase tracking-wide text-[#0284C7]">
                P. cefálico
              </dt>
              <dd className="mt-1 text-base font-extrabold text-[#172554] tabular-nums">
                {latestHead?.head_circumference_cm !== null &&
                latestHead?.head_circumference_cm !== undefined
                  ? formatCmPtBr(latestHead.head_circumference_cm)
                  : "—"}
              </dd>
            </div>
          </dl>
        )}

        {/* Formulário de nova medida ou edição */}
        {formCanRender && (
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="mt-4 space-y-3.5 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-4"
          >
            {editingMeasurement && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD6FE]/70 pb-2.5">
                <div>
                  <h3 className="text-sm font-extrabold text-[#172554]">
                    Editar medida de crescimento
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Registrado por{" "}
                    <strong className="text-[#172554]">
                      {editingMeasurement.author_name}
                    </strong>
                    {editingMeasurement.updated_by &&
                      editingMeasurement.editor_name && (
                        <span className="ml-1.5 text-[#6D28D9]">
                          · Última edição por {editingMeasurement.editor_name}
                        </span>
                      )}
                  </p>
                </div>
              </div>
            )}

            {confirmDiscardOpen && (
              <UnsavedChangesBanner
                onContinue={() => {
                  setConfirmDiscardOpen(false);
                  setPendingDiscardAction(null);
                }}
                onDiscard={() => {
                  const action = pendingDiscardAction;
                  setConfirmDiscardOpen(false);
                  setPendingDiscardAction(null);
                  if (action) {
                    action();
                  } else {
                    resetAndCloseForm();
                  }
                }}
              />
            )}

            {conflictMessage && (
              <ConcurrentEditBanner
                message={conflictMessage}
                reloading={reloadingLatest}
                onReload={() => void handleReloadLatestFromServer()}
                onCloseWithoutOverwrite={resetAndCloseForm}
              />
            )}
            {/* Modo: Medição avulsa vs. Vincular a uma consulta */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ring-1 ring-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setEntryMode("standalone");
                  setSelectedAppointmentId("");
                }}
                className={`min-h-10 cursor-pointer rounded-xl px-2 text-xs font-extrabold transition ${
                  entryMode === "standalone"
                    ? "bg-[#7C3AED] text-white shadow-xs"
                    : "text-[#475569] hover:bg-[#F8FAFC]"
                }`}
              >
                Medição avulsa (data)
              </button>
              <button
                type="button"
                onClick={() => setEntryMode("appointment")}
                className={`min-h-10 cursor-pointer rounded-xl px-2 text-xs font-extrabold transition ${
                  entryMode === "appointment"
                    ? "bg-[#7C3AED] text-white shadow-xs"
                    : "text-[#475569] hover:bg-[#F8FAFC]"
                }`}
              >
                Vincular à consulta
              </button>
            </div>

            {entryMode === "appointment" && (
              <div className="rounded-2xl border border-[#BAE6FD] bg-white p-3">
                <label
                  htmlFor="growth-appointment"
                  className="block text-xs font-extrabold text-[#172554]"
                >
                  Selecione a consulta do bebê
                </label>
                {appointments.length === 0 ? (
                  <p className="mt-1 text-xs text-[#64748B]">
                    Nenhuma consulta cadastrada para {babyName} ainda. Você pode
                    registrar a medida avulsa informando apenas a data.
                  </p>
                ) : (
                  <select
                    id="growth-appointment"
                    value={selectedAppointmentId}
                    onChange={(e) => handleSelectAppointment(e.target.value)}
                    className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                  >
                    <option value="">Escolher consulta...</option>
                    {appointments.map((appt) => (
                      <option key={appt.id} value={appt.id}>
                        {formatDateTimeBR(appt.scheduled_at, timeZone)} ·{" "}
                        {appt.title}
                        {appt.doctor
                          ? ` — ${appt.doctor.full_name}`
                          : appt.professional_name
                            ? ` — ${appt.professional_name}`
                            : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="growth-date"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Data da medição *
                </label>
                <input
                  id="growth-date"
                  type="date"
                  required
                  value={measuredOn}
                  onChange={(e) => handleChangeMeasuredOn(e.target.value)}
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="growth-time"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Hora (opcional)
                </label>
                <input
                  id="growth-time"
                  type="time"
                  value={measuredTime}
                  onChange={(e) => setMeasuredTime(e.target.value)}
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="growth-doctor"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Médico (opcional)
                </label>
                <select
                  id="growth-doctor"
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                >
                  <option value="">Não vincular médico</option>
                  {doctorSelectOptions.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.full_name}
                      {doc.crm_number && doc.crm_state
                        ? ` (CRM ${doc.crm_number}/${doc.crm_state})`
                        : ""}
                      {!doc.is_active ? " (Arquivado)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="growth-weight"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Peso (opcional)
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="growth-weight"
                    type="text"
                    inputMode="decimal"
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                    placeholder={weightUnit === "kg" ? "Ex.: 7,45" : "Ex.: 7450"}
                    className={FORM_INPUT_CLASS}
                  />
                  <div className="flex shrink-0 rounded-xl border border-[#E2E8F0] bg-white p-0.5">
                    {(["kg", "g"] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setWeightUnit(u)}
                        className={`min-h-9 cursor-pointer rounded-lg px-2.5 text-xs font-extrabold transition ${
                          weightUnit === u
                            ? "bg-[#7C3AED] text-white"
                            : "text-[#64748B]"
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="growth-head"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Perímetro cefálico (cm, opcional)
                </label>
                <input
                  id="growth-head"
                  type="text"
                  inputMode="decimal"
                  value={headInput}
                  onChange={(e) => setHeadInput(e.target.value)}
                  placeholder="Ex.: 42,5"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="growth-height"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Comprimento / altura (cm, opcional)
                </label>
                <input
                  id="growth-height"
                  type="text"
                  inputMode="decimal"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  placeholder="Ex.: 66,5"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="growth-height-method"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Técnica de comprimento / altura
                </label>
                <select
                  id="growth-height-method"
                  value={heightMethod}
                  onChange={(e) =>
                    setHeightMethod(e.target.value as HeightMeasurementMethod)
                  }
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                >
                  <option value="recumbent_length">
                    Comprimento deitado (padrão WHO até 2 anos)
                  </option>
                  <option value="standing_height">
                    Altura em pé (padrão WHO a partir de 2 anos)
                  </option>
                </select>
              </div>
            </div>

            {plausibilityWarnings.length > 0 && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] px-3.5 py-2.5 text-xs text-amber-950"
              >
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                />
                <div className="space-y-1">
                  <p className="font-extrabold">
                    Conferência rápida dos valores (sem diagnóstico):
                  </p>
                  {plausibilityWarnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="growth-notes"
                className="block text-xs font-bold text-[#172554]"
              >
                Observação (opcional)
              </label>
              <input
                id="growth-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Medido na consulta de rotina"
                className={`mt-1 ${FORM_INPUT_CLASS}`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={saving || reloadingLatest}
                onClick={() => requestProtectedTransition(resetAndCloseForm)}
                className="min-h-11 cursor-pointer rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-extrabold text-[#172554] transition hover:bg-[#F8FAFC] disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || reloadingLatest}
                className="min-h-11 cursor-pointer rounded-2xl bg-[#10B981] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#059669] disabled:opacity-60"
              >
                {saving
                  ? "Salvando..."
                  : editingMeasurement
                    ? "Salvar alterações"
                    : "Salvar medida"}
              </button>
            </div>
          </form>
        )}

        {/* Gráficos oficiais WHO (Peso, Comprimento/Estatura e Perímetro Cefálico) */}
        <WhoGrowthCharts
          babyId={babyId}
          babyName={babyName}
          babyBirthDate={babyBirthDate}
          whoReferenceSex={whoReferenceSex}
          timeZone={timeZone}
          measurements={measurements}
          onOpenBabyProfile={onOpenBabyProfile}
        />

        {/* Lista de medidas */}
        <div className="mt-4">
          {measurements.length === 0 ? (
            <EmptyState
              title="Nenhuma medida registrada ainda"
              description="Anote peso, altura ou perímetro cefálico para acompanhar a evolução histórica sem diagnóstico."
              icon={<TrendingUp aria-hidden="true" className="h-6 w-6" />}
              actionLabel={
                canCreate && !showForm ? "Registrar primeira medida" : undefined
              }
              onAction={
                canCreate && !showForm ? openCreateForm : undefined
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {measurements.map((item) => {
                const editable = canModify(item);
                const ageDays = calculateAgeInDays(
                  babyBirthDate,
                  item.measured_on,
                );
                const ageLabel =
                  babyBirthDate && ageDays !== null
                    ? formatBabyAgePtBr(
                        babyBirthDate,
                        new Date(`${item.measured_on}T12:00:00Z`),
                        "UTC",
                      )
                    : null;
                const heightLabel = item.height_measurement_method
                  ? HEIGHT_MEASUREMENT_METHOD_LABELS_PT_BR[
                      item.height_measurement_method
                    ]
                  : "Altura";
                const formattedTime = item.measured_time
                  ? item.measured_time.slice(0, 5)
                  : null;

                const weightWho =
                  whoReferenceSex && item.weight_kg !== null
                    ? calculateWhoZScoreAndPercentile({
                        sex: whoReferenceSex,
                        indicator: "weight_for_age",
                        ageInDays: ageDays,
                        value: item.weight_kg,
                      })
                    : null;
                const heightWho =
                  whoReferenceSex && item.height_cm !== null
                    ? calculateWhoZScoreAndPercentile({
                        sex: whoReferenceSex,
                        indicator: "length_height_for_age",
                        ageInDays: ageDays,
                        value: item.height_cm,
                        heightMeasurementMethod: item.height_measurement_method,
                      })
                    : null;
                const headWho =
                  whoReferenceSex && item.head_circumference_cm !== null
                    ? calculateWhoZScoreAndPercentile({
                        sex: whoReferenceSex,
                        indicator: "head_circumference_for_age",
                        ageInDays: ageDays,
                        value: item.head_circumference_cm,
                      })
                    : null;

                return (
                  <li
                    key={item.id}
                    className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#059669] tabular-nums">
                          {formatIsoDateBR(item.measured_on)}
                          {formattedTime ? ` · ${formattedTime}` : ""}
                        </span>
                        {ageLabel && (
                          <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#475569]">
                            {ageLabel}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B]">
                        Registrado por{" "}
                        <strong className="text-[#172554]">
                          {item.author_name}
                        </strong>
                        {item.updated_by && item.editor_name && (
                          <span className="ml-1.5 font-semibold text-[#6D28D9]">
                            · Editado por {item.editor_name} (
                            {formatDateTimeBR(item.updated_at, timeZone)})
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 font-extrabold text-[#172554] tabular-nums">
                      {item.weight_kg !== null && (
                        <span>
                          Peso: {formatWeightPtBr(item.weight_kg)}
                          {weightWho?.status === "ok" && (
                            <span className="ml-1.5 font-semibold text-[#047857]">
                              (z {formatWhoZScorePtBr(weightWho.zScore)} · P
                              {formatWhoPercentilePtBr(weightWho.percentile)})
                            </span>
                          )}
                        </span>
                      )}
                      {item.height_cm !== null && (
                        <span>
                          {heightLabel}: {formatCmPtBr(item.height_cm)}
                          {heightWho?.status === "ok" && (
                            <span className="ml-1.5 font-semibold text-[#047857]">
                              (z {formatWhoZScorePtBr(heightWho.zScore)} · P
                              {formatWhoPercentilePtBr(heightWho.percentile)})
                            </span>
                          )}
                        </span>
                      )}
                      {item.head_circumference_cm !== null && (
                        <span>
                          P. cefálico: {formatCmPtBr(item.head_circumference_cm)}
                          {headWho?.status === "ok" && (
                            <span className="ml-1.5 font-semibold text-[#047857]">
                              (z {formatWhoZScorePtBr(headWho.zScore)} · P
                              {formatWhoPercentilePtBr(headWho.percentile)})
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    {(item.appointment_title || item.doctor_label) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.appointment_title && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                            <Calendar
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0"
                            />
                            <span>Consulta: {item.appointment_title}</span>
                          </span>
                        )}
                        {item.doctor_label && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                            <Stethoscope
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0"
                            />
                            <span>{item.doctor_label}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {item.notes && (
                      <p className="mt-1.5 rounded-xl bg-white px-2.5 py-1.5 text-[#475569]">
                        {item.notes}
                      </p>
                    )}

                    {editable && (
                      <div className="mt-2.5 flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-2">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() =>
                            requestProtectedTransition(() =>
                              populateEditForm(item),
                            )
                          }
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white px-3 py-1 text-xs font-bold text-[#6D28D9] hover:bg-[#FAF8FF] disabled:opacity-60"
                        >
                          <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId(
                              confirmDeleteId === item.id ? null : item.id,
                            )
                          }
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    )}

                    {confirmDeleteId === item.id && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2">
                        <span className="font-bold text-red-800">
                          Confirmar exclusão desta medida?
                        </span>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleSoftDelete(item.id)}
                          className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1 font-bold text-white"
                        >
                          {busyId === item.id ? "Excluindo..." : "Confirmar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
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
        </div>
      </div>
    </section>
  );
}
