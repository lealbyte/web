"use client";

import { CheckCircle2, Clock, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ACTIVITY_SUBTYPE_OPTIONS_PT_BR,
  BABY_MOOD_LABELS_PT_BR,
  BATH_SUBTYPE_OPTIONS_PT_BR,
  type BabyMood,
  type BabyRecord,
  type BreastSide,
  type DiaperKind,
  type EventType,
  type FeedingAcceptance,
  type FeedingType,
  type FeedingUnit,
  type SleepType,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  recordDiaperSchema,
  recordFeedingSchema,
  recordHealthNoteSchema,
  recordMedicationSchema,
  recordSimpleEventSchema,
  recordSleepSchema,
} from "@babycare/validation";
import {
  buildPrivateEventPhotoPath,
  formatTimeBR,
  getLocalDateKey,
  localDateTimeToUtcIso,
} from "@babycare/domain";
import { CATEGORY_TOKENS } from "@/design-system/tokens";
import { DiaperFormSection } from "@/components/forms/DiaperFormSection";
import { FeedingFormSection } from "@/components/forms/FeedingFormSection";
import {
  ActiveSleepSection,
  SleepFormSection,
} from "@/components/forms/SleepFormSection";
import {
  CategoryIcon,
  FORM_INPUT_CLASS,
  PhotoUploader,
} from "@/components/ui";
import {
  PRIVATE_MEDIA_BUCKET,
  preparePrivateImageForUpload,
} from "@/lib/imagePrep";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface QuickEventSheetProps {
  familyId: string;
  baby: BabyRecord;
  userId: string;
  canUploadPhotos: boolean;
  category: EventType;
  timeZone: string;
  activeSleep: TimelineEventRecord | null;
  todaySleepEvents?: TimelineEventRecord[];
  onClose: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

function getDefaultLocalDateTime(timeZone: string, offsetMinutes = 0): string {
  const iso = new Date(Date.now() + offsetMinutes * 60_000).toISOString();
  const datePart = getLocalDateKey(iso, timeZone);
  const timePart = formatTimeBR(iso, timeZone);
  return `${datePart}T${timePart}`;
}

export function QuickEventSheet({
  familyId,
  baby,
  userId,
  canUploadPhotos,
  category,
  timeZone,
  activeSleep,
  todaySleepEvents = [],
  onClose,
  onFeedback,
}: QuickEventSheetProps) {
  const router = useRouter();
  const token = CATEGORY_TOKENS[category];

  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [occurredAtLocal, setOccurredAtLocal] = useState(() =>
    getDefaultLocalDateTime(timeZone, 0),
  );
  const [notes, setNotes] = useState("");
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);

  // Sono
  const [sleepMode, setSleepMode] = useState<"now" | "retro">("now");
  const [sleepType, setSleepType] = useState<SleepType>("nap");
  const [sleepLocation, setSleepLocation] = useState("");
  const [sleepStartLocal, setSleepStartLocal] = useState(() =>
    getDefaultLocalDateTime(timeZone, -60),
  );
  const [sleepEndLocal, setSleepEndLocal] = useState(() =>
    getDefaultLocalDateTime(timeZone, 0),
  );

  // Alimentação
  const [feedingType, setFeedingType] = useState<FeedingType>("bottle_formula");
  const [feedingAmount, setFeedingAmount] = useState("");
  const [feedingUnit, setFeedingUnit] = useState<FeedingUnit>("ml");
  const [breastSide, setBreastSide] = useState<BreastSide>("both");
  const [leftMin, setLeftMin] = useState("");
  const [rightMin, setRightMin] = useState("");
  const [acceptance, setAcceptance] = useState<FeedingAcceptance>("good");
  const [foodDescription, setFoodDescription] = useState("");

  // Fralda
  const [diaperKind, setDiaperKind] = useState<DiaperKind>("wet");
  const [stoolConsistency, setStoolConsistency] = useState("");
  const [rashObserved, setRashObserved] = useState(false);

  // Banho / Atividade
  const [bathSubtype, setBathSubtype] = useState("banheira");
  const [activitySubtype, setActivitySubtype] = useState("brincadeira");

  // Medicamento
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [medUnit, setMedUnit] = useState("gotas");
  const [medGuidance, setMedGuidance] = useState("");

  // Saúde / Observação
  const [temperature, setTemperature] = useState("");
  const [mood, setMood] = useState<BabyMood | "">("tranquilo");
  const [symptomsText, setSymptomsText] = useState("");

  function parseOccurredIso(localVal: string): string | null {
    try {
      return localDateTimeToUtcIso(localVal, timeZone);
    } catch {
      setLocalError("Informe uma data e horário válidos.");
      return null;
    }
  }

  async function handleFinishActiveSleep() {
    if (!activeSleep) return;
    setLocalError(null);
    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("finish_sleep_event", {
        p_event_id: activeSleep.id,
        p_ended_at: new Date().toISOString(),
        p_notes: notes.trim() ? notes.trim() : null,
      });
      if (error) {
        setLocalError(translateAuthError(error.message));
        return;
      }
      onFeedback("success", `Sono de ${baby.name} encerrado e salvo!`);
      onClose();
      router.refresh();
    } catch {
      setLocalError("Erro inesperado ao encerrar o sono.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadAttachedPhotoIfAny(eventId: string | null) {
    if (!selectedPhotoFile || !eventId || !canUploadPhotos) return;
    const prepared = await preparePrivateImageForUpload(selectedPhotoFile);
    const photoId = crypto.randomUUID();
    const storagePath = buildPrivateEventPhotoPath({
      familyId,
      babyId: baby.id,
      eventId,
      photoId,
      extension: prepared.extension,
    });

    const supabase = createBrowserSupabaseClient();
    const { error: uploadError } = await supabase.storage
      .from(PRIVATE_MEDIA_BUCKET)
      .upload(storagePath, prepared.blob, {
        contentType: prepared.mimeType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(translateAuthError(uploadError.message));
    }

    const { error: metaError } = await supabase.from("event_photos").insert({
      id: photoId,
      event_id: eventId,
      family_id: familyId,
      baby_id: baby.id,
      storage_bucket: PRIVATE_MEDIA_BUCKET,
      storage_path: storagePath,
      mime_type: prepared.mimeType,
      size_bytes: prepared.sizeBytes,
      exif_stripped: prepared.exifStripped,
      uploaded_by: userId,
    });

    if (metaError) {
      throw new Error(translateAuthError(metaError.message));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    const supabase = createBrowserSupabaseClient();
    const idempotencyKey = crypto.randomUUID();

    if (category === "sleep") {
      const startedAtIso =
        sleepMode === "now"
          ? new Date().toISOString()
          : parseOccurredIso(sleepStartLocal);
      if (!startedAtIso) return;

      const endedAtIso =
        sleepMode === "now" ? null : parseOccurredIso(sleepEndLocal);
      if (sleepMode === "retro" && !endedAtIso) return;

      const parsed = recordSleepSchema.safeParse({
        familyId,
        babyId: baby.id,
        startedAt: startedAtIso,
        endedAt: endedAtIso,
        sleepType,
        location: sleepLocation,
        notes,
        idempotencyKey,
      });
      if (!parsed.success) {
        setLocalError(parsed.error.issues[0]?.message ?? "Verifique os dados do sono.");
        return;
      }

      setSaving(true);
      try {
        const { data: createdEventId, error } = await supabase.rpc(
          "record_sleep_event",
          {
            p_family_id: parsed.data.familyId,
            p_baby_id: parsed.data.babyId,
            p_started_at: parsed.data.startedAt,
            p_ended_at: parsed.data.endedAt ?? null,
            p_sleep_type: parsed.data.sleepType,
            p_location: parsed.data.location,
            p_notes: parsed.data.notes,
            p_idempotency_key: parsed.data.idempotencyKey,
          },
        );
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        await uploadAttachedPhotoIfAny(createdEventId as string | null);
        onFeedback(
          "success",
          sleepMode === "now"
            ? `Sono iniciado para ${baby.name}.`
            : `Sono concluído registrado para ${baby.name}.`,
        );
        onClose();
        router.refresh();
      } catch (err) {
        setLocalError(
          err instanceof Error
            ? err.message
            : "Erro inesperado ao salvar sono.",
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const occurredAtIso = parseOccurredIso(occurredAtLocal);
    if (!occurredAtIso) return;

    setSaving(true);
    try {
      let createdEventId: string | null = null;

      if (category === "feeding") {
        const amountNum = feedingAmount.trim() ? Number(feedingAmount) : null;
        const leftSec = leftMin.trim() ? Math.round(Number(leftMin) * 60) : null;
        const rightSec = rightMin.trim() ? Math.round(Number(rightMin) * 60) : null;

        const parsed = recordFeedingSchema.safeParse({
          familyId,
          babyId: baby.id,
          occurredAt: occurredAtIso,
          feedingType,
          amount: amountNum,
          unit: amountNum !== null ? feedingUnit : null,
          breastSide: feedingType === "breastfeeding" ? breastSide : null,
          leftDurationSec: feedingType === "breastfeeding" ? leftSec : null,
          rightDurationSec: feedingType === "breastfeeding" ? rightSec : null,
          acceptance,
          foodDescription,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(parsed.error.issues[0]?.message ?? "Verifique os dados da alimentação.");
          return;
        }

        const { data, error } = await supabase.rpc("record_feeding_event", {
          p_family_id: parsed.data.familyId,
          p_baby_id: parsed.data.babyId,
          p_occurred_at: parsed.data.occurredAt,
          p_feeding_type: parsed.data.feedingType,
          p_amount: parsed.data.amount ?? null,
          p_unit: parsed.data.unit ?? null,
          p_breast_side: parsed.data.breastSide ?? null,
          p_left_duration_sec: parsed.data.leftDurationSec ?? null,
          p_right_duration_sec: parsed.data.rightDurationSec ?? null,
          p_acceptance: parsed.data.acceptance ?? null,
          p_food_description: parsed.data.foodDescription,
          p_notes: parsed.data.notes,
          p_idempotency_key: parsed.data.idempotencyKey,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      } else if (category === "diaper") {
        const parsed = recordDiaperSchema.safeParse({
          familyId,
          babyId: baby.id,
          occurredAt: occurredAtIso,
          diaperKind,
          consistency:
            diaperKind === "dirty" || diaperKind === "both"
              ? stoolConsistency
              : null,
          rashObserved,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(parsed.error.issues[0]?.message ?? "Verifique os dados da fralda.");
          return;
        }
        const { data, error } = await supabase.rpc("record_diaper_event", {
          p_family_id: parsed.data.familyId,
          p_baby_id: parsed.data.babyId,
          p_occurred_at: parsed.data.occurredAt,
          p_diaper_kind: parsed.data.diaperKind,
          p_consistency: parsed.data.consistency,
          p_color: null,
          p_rash_observed: parsed.data.rashObserved,
          p_notes: parsed.data.notes,
          p_idempotency_key: parsed.data.idempotencyKey,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      } else if (category === "bath" || category === "activity") {
        const subtype = category === "bath" ? bathSubtype : activitySubtype;
        const parsed = recordSimpleEventSchema.safeParse({
          familyId,
          babyId: baby.id,
          eventType: category,
          occurredAt: occurredAtIso,
          subtype,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(parsed.error.issues[0]?.message ?? "Verifique os campos.");
          return;
        }
        const { data, error } = await supabase.rpc("record_simple_event", {
          p_family_id: parsed.data.familyId,
          p_baby_id: parsed.data.babyId,
          p_event_type: parsed.data.eventType,
          p_occurred_at: parsed.data.occurredAt,
          p_subtype: parsed.data.subtype,
          p_notes: parsed.data.notes,
          p_idempotency_key: parsed.data.idempotencyKey,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      } else if (category === "medication") {
        const doseNum = medDose.trim() ? Number(medDose) : null;
        const parsed = recordMedicationSchema.safeParse({
          familyId,
          babyId: baby.id,
          occurredAt: occurredAtIso,
          medicationName: medName,
          doseValue: doseNum,
          doseUnit: medUnit,
          scheduledAt: null,
          administeredAt: occurredAtIso,
          guidanceNote: medGuidance,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(parsed.error.issues[0]?.message ?? "Verifique o medicamento.");
          return;
        }
        const { data, error } = await supabase.rpc("record_medication_event", {
          p_family_id: parsed.data.familyId,
          p_baby_id: parsed.data.babyId,
          p_occurred_at: parsed.data.occurredAt,
          p_medication_name: parsed.data.medicationName,
          p_dose_value: parsed.data.doseValue ?? null,
          p_dose_unit: parsed.data.doseUnit,
          p_scheduled_at: null,
          p_administered_at: parsed.data.administeredAt ?? parsed.data.occurredAt,
          p_guidance_note: parsed.data.guidanceNote,
          p_notes: parsed.data.notes,
          p_idempotency_key: parsed.data.idempotencyKey,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      } else if (category === "health_note") {
        const tempNum = temperature.trim()
          ? Number(temperature.replace(",", "."))
          : null;
        const symptoms = symptomsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

        const parsed = recordHealthNoteSchema.safeParse({
          familyId,
          babyId: baby.id,
          occurredAt: occurredAtIso,
          temperatureCelsius: tempNum,
          symptoms,
          mood: mood || null,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(parsed.error.issues[0]?.message ?? "Verifique os dados informados.");
          return;
        }
        const { data, error } = await supabase.rpc("record_health_note_event", {
          p_family_id: parsed.data.familyId,
          p_baby_id: parsed.data.babyId,
          p_occurred_at: parsed.data.occurredAt,
          p_temperature_celsius: parsed.data.temperatureCelsius ?? null,
          p_symptoms: parsed.data.symptoms,
          p_mood: parsed.data.mood ?? null,
          p_notes: parsed.data.notes,
          p_idempotency_key: parsed.data.idempotencyKey,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      }

      await uploadAttachedPhotoIfAny(createdEventId);
      onFeedback("success", `${token.label} salvo(a) na linha do tempo!`);
      onClose();
      router.refresh();
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao salvar o registro. Tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  const submitLabel =
    category === "sleep"
      ? sleepMode === "now"
        ? "Começar sono agora"
        : "Salvar sono"
      : category === "feeding"
        ? "Salvar registro"
        : category === "diaper"
          ? "Salvar troca de fralda"
          : `Salvar ${token.label}`;

  const submitButtonClass =
    category === "feeding"
      ? "bg-[#10B981] hover:bg-[#059669]"
      : "bg-[#7C3AED] hover:bg-[#6D28D9]";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-sheet-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172554]/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[#E2E8F0] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
      >
        {/* Cabeçalho do formulário Colorido Premium */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${token.iconBgClass} ${token.iconColorClass}`}
            >
              <CategoryIcon type={category} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="quick-sheet-title"
                className="truncate text-lg font-extrabold tracking-tight text-[#172554]"
              >
                {category === "sleep"
                  ? "Sono"
                  : category === "feeding"
                    ? "Alimentação"
                    : category === "diaper"
                      ? "Fralda"
                      : `Registrar ${token.label}`}
              </h2>
              <p className="truncate text-xs font-medium text-[#64748B]">
                Bebê:{" "}
                <strong className="text-[#7C3AED]">
                  {baby.nickname || baby.name}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar formulário"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172554]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {localError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
          >
            {localError}
          </div>
        )}

        {/* Tela 08 (Modo Finalizar): sono já em andamento */}
        {category === "sleep" && activeSleep ? (
          <ActiveSleepSection
            babyName={baby.nickname || baby.name}
            activeSleep={activeSleep}
            todaySleepEvents={todaySleepEvents}
            timeZone={timeZone}
            notes={notes}
            saving={saving}
            onNotesChange={setNotes}
            onFinishSleep={handleFinishActiveSleep}
          />
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {/* TELA 08 — SONO (Iniciar agora / Registro manual) */}
            {category === "sleep" && (
              <SleepFormSection
                sleepMode={sleepMode}
                sleepType={sleepType}
                sleepLocation={sleepLocation}
                sleepStartLocal={sleepStartLocal}
                sleepEndLocal={sleepEndLocal}
                timeZone={timeZone}
                todaySleepEvents={todaySleepEvents}
                onSleepModeChange={setSleepMode}
                onSleepTypeChange={setSleepType}
                onSleepLocationChange={setSleepLocation}
                onSleepStartLocalChange={setSleepStartLocal}
                onSleepEndLocalChange={setSleepEndLocal}
              />
            )}

            {/* TELA 09 — ALIMENTAÇÃO */}
            {category === "feeding" && (
              <FeedingFormSection
                feedingType={feedingType}
                feedingAmount={feedingAmount}
                feedingUnit={feedingUnit}
                breastSide={breastSide}
                leftMin={leftMin}
                rightMin={rightMin}
                acceptance={acceptance}
                foodDescription={foodDescription}
                onFeedingTypeChange={setFeedingType}
                onFeedingAmountChange={setFeedingAmount}
                onFeedingUnitChange={setFeedingUnit}
                onBreastSideChange={setBreastSide}
                onLeftMinChange={setLeftMin}
                onRightMinChange={setRightMin}
                onAcceptanceChange={setAcceptance}
                onFoodDescriptionChange={setFoodDescription}
              />
            )}

            {/* TELA 10 — FRALDA */}
            {category === "diaper" && (
              <DiaperFormSection
                diaperKind={diaperKind}
                stoolConsistency={stoolConsistency}
                rashObserved={rashObserved}
                onDiaperKindChange={setDiaperKind}
                onStoolConsistencyChange={setStoolConsistency}
                onRashObservedChange={setRashObserved}
              />
            )}

            {/* BANHO (refinamento visual dedicado na Fase E) */}
            {category === "bath" && (
              <div>
                <label className="block text-xs font-bold text-[#172554]">
                  Tipo de banho
                </label>
                <select
                  value={bathSubtype}
                  onChange={(e) => setBathSubtype(e.target.value)}
                  className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                >
                  {BATH_SUBTYPE_OPTIONS_PT_BR.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* ATIVIDADE (refinamento visual dedicado na Fase E) */}
            {category === "activity" && (
              <div>
                <label className="block text-xs font-bold text-[#172554]">
                  Tipo de atividade ou passeio
                </label>
                <select
                  value={activitySubtype}
                  onChange={(e) => setActivitySubtype(e.target.value)}
                  className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                >
                  {ACTIVITY_SUBTYPE_OPTIONS_PT_BR.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* MEDICAMENTO (refinamento visual dedicado na Fase E) */}
            {category === "medication" && (
              <>
                <p className="rounded-2xl border border-[#F5D0FE] bg-[#FDF4FF] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#701A75]">
                  <strong>Aviso:</strong> registre apenas medicamentos e doses
                  conforme orientação recebida pelos responsáveis ou pediatra. O
                  BabyCare não prescreve nem recomenda dosagens.
                </p>
                <div>
                  <label className="block text-xs font-bold text-[#172554]">
                    Nome do medicamento *
                  </label>
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="Ex.: Vitamina D"
                    className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#172554]">
                      Dose (opcional)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={medDose}
                      onChange={(e) => setMedDose(e.target.value)}
                      placeholder="Ex.: 2"
                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#172554]">
                      Unidade
                    </label>
                    <input
                      type="text"
                      value={medUnit}
                      onChange={(e) => setMedUnit(e.target.value)}
                      placeholder="gotas, ml, mg..."
                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#172554]">
                    Orientação informada pelos responsáveis (opcional)
                  </label>
                  <input
                    type="text"
                    value={medGuidance}
                    onChange={(e) => setMedGuidance(e.target.value)}
                    placeholder="Ex.: Após a primeira mamada da manhã"
                    className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                  />
                </div>
              </>
            )}

            {/* SAÚDE / OBSERVAÇÃO (refinamento visual dedicado na Fase E) */}
            {category === "health_note" && (
              <>
                <p className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#0C4A6E]">
                  <strong>Aviso:</strong> registro informativo para
                  acompanhamento familiar. Não constitui diagnóstico ou avaliação
                  médica.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#172554]">
                      Temperatura (°C, opcional)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={temperature}
                      onChange={(e) => setTemperature(e.target.value)}
                      placeholder="Ex.: 36,6"
                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#172554]">
                      Humor / comportamento
                    </label>
                    <select
                      value={mood}
                      onChange={(e) => setMood(e.target.value as BabyMood | "")}
                      className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                    >
                      <option value="">Não informar</option>
                      {(Object.keys(BABY_MOOD_LABELS_PT_BR) as BabyMood[]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {BABY_MOOD_LABELS_PT_BR[k]}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#172554]">
                    Sintomas observados (separados por vírgula, opcional)
                  </label>
                  <input
                    type="text"
                    value={symptomsText}
                    onChange={(e) => setSymptomsText(e.target.value)}
                    placeholder="Ex.: coriza leve, irritação"
                    className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                  />
                </div>
              </>
            )}

            {/* DATA E HORÁRIO (para categorias que não são sono) */}
            {category !== "sleep" && (
              <div>
                <label
                  htmlFor="sheet-occurred-at"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172554]"
                >
                  <Clock
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#7C3AED]"
                  />
                  <span>Data e horário da ocorrência</span>
                </label>
                <input
                  id="sheet-occurred-at"
                  type="datetime-local"
                  required
                  value={occurredAtLocal}
                  onChange={(e) => setOccurredAtLocal(e.target.value)}
                  className={`mt-1.5 ${FORM_INPUT_CLASS}`}
                />
              </div>
            )}

            {/* OBSERVAÇÃO GERAL */}
            <div>
              <label
                htmlFor="sheet-general-notes"
                className="block text-xs font-bold text-[#172554]"
              >
                Observações (opcional)
              </label>
              <input
                id="sheet-general-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  category === "feeding"
                    ? "Ex.: Tomou bem, sem intercorrências."
                    : category === "diaper"
                      ? "Ex.: Troca antes da soneca."
                      : "Detalhes extras para os outros responsáveis..."
                }
                className={`mt-1.5 ${FORM_INPUT_CLASS}`}
              />
            </div>

            {/* FOTO PRIVADA OPCIONAL (4:3 + remoção EXIF/GPS) */}
            {canUploadPhotos && (
              <PhotoUploader
                id="sheet-private-photo"
                file={selectedPhotoFile}
                onChange={setSelectedPhotoFile}
                disabled={saving}
                label="Foto privada (opcional)"
              />
            )}

            <button
              type="submit"
              disabled={saving}
              className={`flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold text-white shadow-sm transition disabled:opacity-60 ${submitButtonClass}`}
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
              <span>{saving ? "Salvando..." : submitLabel}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
