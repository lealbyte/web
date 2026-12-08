"use client";

import {
  AlertTriangle,
  Calendar,
  Info,
  Plus,
  Ruler,
  Scale,
  Stethoscope,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  HEIGHT_MEASUREMENT_METHOD_LABELS_PT_BR,
  type BabyAppointmentRecord,
  type BabyGrowthMeasurementRecord,
  type DoctorRecord,
  type HeightMeasurementMethod,
} from "@babycare/types";
import { createGrowthMeasurementSchema } from "@babycare/validation";
import {
  buildGrowthChartSummary,
  calculateAgeInDays,
  checkGrowthPlausibilityWarnings,
  formatBabyAgePtBr,
  formatCmPtBr,
  formatDateTimeBR,
  formatIsoDateBR,
  formatTimeBR,
  formatWeightPtBr,
  getLocalDateKey,
} from "@babycare/domain";
import { EmptyState, FORM_INPUT_CLASS } from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface GrowthSectionProps {
  familyId: string;
  babyId: string;
  babyName: string;
  babyBirthDate: string | null;
  userId: string;
  timeZone: string;
  isAdmin: boolean;
  canCreate: boolean;
  canEditOwn: boolean;
  canEditAny: boolean;
  appointments: BabyAppointmentRecord[];
  doctors: DoctorRecord[];
  measurements: BabyGrowthMeasurementRecord[];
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
 * Registra peso, comprimento/altura (deitado ou em pé) e perímetro cefálico,
 * vinculados a uma consulta ou avulsos com data.
 * Nunca classifica desenvolvimento nem realiza diagnóstico sem validação profissional.
 */
export function GrowthSection({
  familyId,
  babyId,
  babyName,
  babyBirthDate,
  userId,
  timeZone,
  isAdmin,
  canCreate,
  canEditOwn,
  canEditAny,
  appointments,
  doctors,
  measurements,
  onFeedback,
}: GrowthSectionProps) {
  const router = useRouter();
  const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);
  const activeDoctors = doctors.filter((d) => d.is_active);

  const [showForm, setShowForm] = useState(
    measurements.length === 0 && canCreate,
  );
  const [chartMetric, setChartMetric] = useState<"weight" | "height">("weight");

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

  const chronological = [...measurements].sort((a, b) =>
    a.measured_on.localeCompare(b.measured_on),
  );
  const latestWeight =
    [...chronological].reverse().find((m) => m.weight_kg !== null) ?? null;
  const latestHeight =
    [...chronological].reverse().find((m) => m.height_cm !== null) ?? null;
  const latestHead =
    [...chronological]
      .reverse()
      .find((m) => m.head_circumference_cm !== null) ?? null;

  const chartPoints = chronological
    .map((m) => ({
      id: m.id,
      dateBr: formatIsoDateBR(m.measured_on),
      shortDate: `${m.measured_on.slice(8, 10)}/${m.measured_on.slice(5, 7)}`,
      value: chartMetric === "weight" ? m.weight_kg : m.height_cm,
    }))
    .filter(
      (p): p is { id: string; dateBr: string; shortDate: string; value: number } =>
        p.value !== null && p.value !== undefined,
    );

  const accessibleSummary = buildGrowthChartSummary(measurements);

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
    setHeightMethod(defaultHeightMethodForAge(babyBirthDate, nextDate));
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

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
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

    const parsed = createGrowthMeasurementSchema.safeParse({
      familyId,
      babyId,
      measuredOn,
      measuredTime: measuredTime || null,
      weightKg,
      heightCm,
      heightMeasurementMethod: heightCm !== null ? heightMethod : null,
      headCircumferenceCm,
      appointmentId:
        entryMode === "appointment" && selectedAppointmentId
          ? selectedAppointmentId
          : null,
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

      setSelectedAppointmentId("");
      setSelectedDoctorId("");
      setMeasuredTime("");
      setWeightInput("");
      setHeightInput("");
      setHeadInput("");
      setNotes("");
      setShowForm(false);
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
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id);
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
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

  // Coordenadas do gráfico SVG histórico
  const minVal =
    chartPoints.length > 0
      ? Math.min(...chartPoints.map((p) => p.value))
      : 0;
  const maxVal =
    chartPoints.length > 0
      ? Math.max(...chartPoints.map((p) => p.value))
      : 1;
  const span = Math.max(0.5, maxVal - minVal);
  const svgWidth = 280;
  const svgHeight = 148;
  const padX = 24;
  const padTop = 22;
  const padBottom = 30;
  const usableW = svgWidth - padX * 2;
  const usableH = svgHeight - padTop - padBottom;

  const plottedPoints = chartPoints.map((pt, idx) => {
    const x =
      chartPoints.length === 1
        ? svgWidth / 2
        : padX + (idx / (chartPoints.length - 1)) * usableW;
    const normalized = (pt.value - minVal) / span;
    const y = padTop + usableH - normalized * usableH;
    return { ...pt, x, y };
  });

  const polylineStr = plottedPoints.map((p) => `${p.x},${p.y}`).join(" ");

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

          {canCreate && (
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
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

        {/* Formulário de nova medida */}
        {showForm && canCreate && (
          <form
            onSubmit={handleCreate}
            className="mt-4 space-y-3.5 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-4"
          >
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
                  {activeDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.full_name} (CRM {doc.crm_number}/{doc.crm_state})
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

            <button
              type="submit"
              disabled={saving}
              className="min-h-11 w-full cursor-pointer rounded-2xl bg-[#10B981] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#059669] disabled:opacity-60 sm:w-auto"
            >
              {saving ? "Salvando..." : "Salvar medida"}
            </button>
          </form>
        )}

        {/* Gráfico histórico SVG */}
        {plottedPoints.length > 0 && (
          <div className="mt-4 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-[#172554]">
                Histórico de {chartMetric === "weight" ? "peso" : "altura"}
              </h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  aria-pressed={chartMetric === "weight"}
                  onClick={() => setChartMetric("weight")}
                  className={`min-h-8 cursor-pointer rounded-full px-3 text-[11px] font-bold transition ${
                    chartMetric === "weight"
                      ? "bg-[#7C3AED] text-white"
                      : "border border-[#E2E8F0] bg-white text-[#64748B]"
                  }`}
                >
                  Peso (kg)
                </button>
                <button
                  type="button"
                  aria-pressed={chartMetric === "height"}
                  onClick={() => setChartMetric("height")}
                  className={`min-h-8 cursor-pointer rounded-full px-3 text-[11px] font-bold transition ${
                    chartMetric === "height"
                      ? "bg-[#10B981] text-white"
                      : "border border-[#E2E8F0] bg-white text-[#64748B]"
                  }`}
                >
                  Altura (cm)
                </button>
              </div>
            </div>

            <svg
              role="img"
              aria-label={accessibleSummary}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="mt-2 h-40 w-full"
            >
              <title>Gráfico histórico de crescimento</title>
              <desc>{accessibleSummary}</desc>
              <line
                x1={padX}
                y1={padTop}
                x2={svgWidth - padX}
                y2={padTop}
                stroke="#E2E8F0"
                strokeDasharray="4 4"
              />
              <line
                x1={padX}
                y1={padTop + usableH}
                x2={svgWidth - padX}
                y2={padTop + usableH}
                stroke="#CBD5E1"
              />
              {plottedPoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke={chartMetric === "weight" ? "#7C3AED" : "#10B981"}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylineStr}
                />
              )}
              {plottedPoints.map((pt) => (
                <g key={pt.id}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#FFFFFF"
                    stroke={chartMetric === "weight" ? "#7C3AED" : "#10B981"}
                    strokeWidth="2.5"
                  >
                    <title>
                      {pt.dateBr}:{" "}
                      {chartMetric === "weight"
                        ? formatWeightPtBr(pt.value)
                        : formatCmPtBr(pt.value)}
                    </title>
                  </circle>
                  <text
                    x={pt.x}
                    y={pt.y - 9}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#172554"
                  >
                    {chartMetric === "weight"
                      ? formatWeightPtBr(pt.value)
                      : formatCmPtBr(pt.value)}
                  </text>
                  <text
                    x={pt.x}
                    y={svgHeight - 8}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="600"
                    fill="#64748B"
                  >
                    {pt.shortDate}
                  </text>
                </g>
              ))}
            </svg>

            <p className="mt-2 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#475569]">
              <strong className="text-[#172554]">Resumo textual:</strong>{" "}
              {accessibleSummary}
            </p>
          </div>
        )}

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
                canCreate && !showForm ? () => setShowForm(true) : undefined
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
                        Por <strong className="text-[#172554]">{item.author_name}</strong>
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-extrabold text-[#172554] tabular-nums">
                      {item.weight_kg !== null && (
                        <span>Peso: {formatWeightPtBr(item.weight_kg)}</span>
                      )}
                      {item.height_cm !== null && (
                        <span>
                          {heightLabel}: {formatCmPtBr(item.height_cm)}
                        </span>
                      )}
                      {item.head_circumference_cm !== null && (
                        <span>
                          P. cefálico: {formatCmPtBr(item.head_circumference_cm)}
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
                      <div className="mt-2.5 flex justify-end border-t border-[#E2E8F0] pt-2">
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
