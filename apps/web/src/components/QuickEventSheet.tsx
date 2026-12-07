"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ACTIVITY_SUBTYPE_OPTIONS_PT_BR,
  BABY_MOOD_LABELS_PT_BR,
  BATH_SUBTYPE_OPTIONS_PT_BR,
  BREAST_SIDE_LABELS_PT_BR,
  DIAPER_KIND_LABELS_PT_BR,
  FEEDING_ACCEPTANCE_LABELS_PT_BR,
  FEEDING_TYPE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  STOOL_CONSISTENCY_OPTIONS_PT_BR,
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
import { EVENT_CATEGORY_META } from "@/components/categoryMeta";
import { CategoryIcon } from "@/components/ui";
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
  onClose,
  onFeedback,
}: QuickEventSheetProps) {
  const router = useRouter();
  const meta = EVENT_CATEGORY_META[category];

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
      onFeedback("success", `${meta.label} salvo(a) na linha do tempo!`);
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-2 sm:items-center sm:p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${meta.badgeBgClass} ${meta.badgeTextClass}`}
            >
              <CategoryIcon type={category} className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="quick-sheet-title"
                className="text-base font-bold text-[#1c2731]"
              >
                Registrar {meta.label}
              </h2>
              <p className="text-xs text-[#5a6772]">
                Bebê: <strong className="text-[#1c2731]">{baby.name}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-[#e9e2d8] bg-[#faf7f2] px-3 py-1.5 text-xs font-semibold text-[#1c2731] hover:bg-[#f1ebe2]"
          >
            Fechar
          </button>
        </div>

        {localError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            {localError}
          </div>
        )}

        {/* Caso especial: sono já em andamento */}
        {category === "sleep" && activeSleep ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950">
              <p className="font-bold">Sono em andamento</p>
              <p className="mt-1">
                Iniciado às{" "}
                <strong>{formatTimeBR(activeSleep.occurred_at, timeZone)}</strong>{" "}
                por {activeSleep.author_name}. Encerre este sono antes de iniciar
                outro.
              </p>
            </div>
            <div>
              <label
                htmlFor="sheet-wake-notes"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Observação ao acordar (opcional)
              </label>
              <input
                id="sheet-wake-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Acordou bem disposto(a)"
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleFinishActiveSleep}
              className="w-full cursor-pointer rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? "Encerrando..." : "Acordou — Encerrar sono agora"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* SONO */}
            {category === "sleep" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSleepMode("now")}
                    className={`cursor-pointer rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                      sleepMode === "now"
                        ? "border-[#2e6f6d] bg-[#e6f2f1] text-[#2e6f6d]"
                        : "border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                    }`}
                  >
                    Começou agora
                  </button>
                  <button
                    type="button"
                    onClick={() => setSleepMode("retro")}
                    className={`cursor-pointer rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                      sleepMode === "retro"
                        ? "border-[#2e6f6d] bg-[#e6f2f1] text-[#2e6f6d]"
                        : "border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                    }`}
                  >
                    Já concluído
                  </button>
                </div>

                {sleepMode === "retro" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#1c2731]">
                        Início *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={sleepStartLocal}
                        onChange={(e) => setSleepStartLocal(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1c2731]">
                        Término *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={sleepEndLocal}
                        onChange={(e) => setSleepEndLocal(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Tipo de sono
                    </label>
                    <select
                      value={sleepType}
                      onChange={(e) => setSleepType(e.target.value as SleepType)}
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="nap">Soneca</option>
                      <option value="night">Sono noturno</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Local (opcional)
                    </label>
                    <input
                      type="text"
                      value={sleepLocation}
                      onChange={(e) => setSleepLocation(e.target.value)}
                      placeholder="Berço, carrinho, colo..."
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>
              </>
            )}

            {/* HORÁRIO PARA OS DEMAIS EVENTOS */}
            {category !== "sleep" && (
              <div>
                <label className="block text-xs font-semibold text-[#1c2731]">
                  Data e horário da ocorrência
                </label>
                <input
                  type="datetime-local"
                  required
                  value={occurredAtLocal}
                  onChange={(e) => setOccurredAtLocal(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                />
              </div>
            )}

            {/* ALIMENTAÇÃO */}
            {category === "feeding" && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#1c2731]">
                    Tipo de alimentação
                  </label>
                  <select
                    value={feedingType}
                    onChange={(e) =>
                      setFeedingType(e.target.value as FeedingType)
                    }
                    className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
                  >
                    {(Object.keys(FEEDING_TYPE_LABELS_PT_BR) as FeedingType[]).map(
                      (key) => (
                        <option key={key} value={key}>
                          {FEEDING_TYPE_LABELS_PT_BR[key]}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                {feedingType === "breastfeeding" ? (
                  <div className="space-y-3 rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#1c2731]">
                        Lado da amamentação
                      </label>
                      <select
                        value={breastSide}
                        onChange={(e) =>
                          setBreastSide(e.target.value as BreastSide)
                        }
                        className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2 text-sm"
                      >
                        {(Object.keys(BREAST_SIDE_LABELS_PT_BR) as BreastSide[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {BREAST_SIDE_LABELS_PT_BR[k]}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#5a6772]">
                          Esq. (minutos)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="180"
                          value={leftMin}
                          onChange={(e) => setLeftMin(e.target.value)}
                          placeholder="Ex.: 10"
                          className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#5a6772]">
                          Dir. (minutos)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="180"
                          value={rightMin}
                          onChange={(e) => setRightMin(e.target.value)}
                          placeholder="Ex.: 10"
                          className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#1c2731]">
                          Quantidade (opcional)
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={feedingAmount}
                          onChange={(e) => setFeedingAmount(e.target.value)}
                          placeholder="Ex.: 180"
                          className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1c2731]">
                          Unidade
                        </label>
                        <select
                          value={feedingUnit}
                          onChange={(e) =>
                            setFeedingUnit(e.target.value as FeedingUnit)
                          }
                          className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
                        >
                          {(Object.keys(FEEDING_UNIT_LABELS_PT_BR) as FeedingUnit[]).map(
                            (k) => (
                              <option key={k} value={k}>
                                {FEEDING_UNIT_LABELS_PT_BR[k]}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1c2731]">
                        Descrição do alimento (opcional)
                      </label>
                      <input
                        type="text"
                        value={foodDescription}
                        onChange={(e) => setFoodDescription(e.target.value)}
                        placeholder="Ex.: Banana amassada, papinha de abóbora..."
                        className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#1c2731]">
                    Aceitação
                  </label>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {(
                      Object.keys(
                        FEEDING_ACCEPTANCE_LABELS_PT_BR,
                      ) as FeedingAcceptance[]
                    ).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setAcceptance(k)}
                        className={`cursor-pointer rounded-xl border py-2 text-xs font-semibold transition ${
                          acceptance === k
                            ? "border-[#2e6f6d] bg-[#e6f2f1] text-[#2e6f6d]"
                            : "border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                        }`}
                      >
                        {FEEDING_ACCEPTANCE_LABELS_PT_BR[k]}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* FRALDA */}
            {category === "diaper" && (
              <>
                <div>
                  <span className="block text-xs font-semibold text-[#1c2731]">
                    Tipo de ocorrência
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(Object.keys(DIAPER_KIND_LABELS_PT_BR) as DiaperKind[]).map(
                      (kind) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => setDiaperKind(kind)}
                          className={`cursor-pointer rounded-2xl border px-3 py-2.5 text-xs font-semibold transition ${
                            diaperKind === kind
                              ? "border-teal-600 bg-teal-50 text-teal-900"
                              : "border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                          }`}
                        >
                          {DIAPER_KIND_LABELS_PT_BR[kind]}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {(diaperKind === "dirty" || diaperKind === "both") && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Característica das fezes (opcional, informativo)
                    </label>
                    <select
                      value={stoolConsistency}
                      onChange={(e) => setStoolConsistency(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="">Não informar</option>
                      {STOOL_CONSISTENCY_OPTIONS_PT_BR.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-[#1c2731]">
                  <input
                    type="checkbox"
                    checked={rashObserved}
                    onChange={(e) => setRashObserved(e.target.checked)}
                  />
                  Assadura / vermelhidão observada
                </label>
              </>
            )}

            {/* BANHO */}
            {category === "bath" && (
              <div>
                <label className="block text-xs font-semibold text-[#1c2731]">
                  Tipo de banho
                </label>
                <select
                  value={bathSubtype}
                  onChange={(e) => setBathSubtype(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
                >
                  {BATH_SUBTYPE_OPTIONS_PT_BR.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* ATIVIDADE */}
            {category === "activity" && (
              <div>
                <label className="block text-xs font-semibold text-[#1c2731]">
                  Tipo de atividade ou passeio
                </label>
                <select
                  value={activitySubtype}
                  onChange={(e) => setActivitySubtype(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
                >
                  {ACTIVITY_SUBTYPE_OPTIONS_PT_BR.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* MEDICAMENTO */}
            {category === "medication" && (
              <>
                <p className="rounded-2xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-rose-900">
                  <strong>Aviso:</strong> registre apenas medicamentos e doses
                  conforme orientação recebida pelos responsáveis ou pediatra. O
                  BabyCare não prescreve nem recomenda dosagens.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#1c2731]">
                    Nome do medicamento *
                  </label>
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="Ex.: Vitamina D"
                    className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Dose (opcional)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={medDose}
                      onChange={(e) => setMedDose(e.target.value)}
                      placeholder="Ex.: 2"
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Unidade
                    </label>
                    <input
                      type="text"
                      value={medUnit}
                      onChange={(e) => setMedUnit(e.target.value)}
                      placeholder="gotas, ml, mg..."
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1c2731]">
                    Orientação informada pelos responsáveis (opcional)
                  </label>
                  <input
                    type="text"
                    value={medGuidance}
                    onChange={(e) => setMedGuidance(e.target.value)}
                    placeholder="Ex.: Após a primeira mamada da manhã"
                    className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                  />
                </div>
              </>
            )}

            {/* SAÚDE / OBSERVAÇÃO */}
            {category === "health_note" && (
              <>
                <p className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-700">
                  <strong>Aviso:</strong> registro informativo para
                  acompanhamento familiar. Não constitui diagnóstico ou avaliação
                  médica.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Temperatura (°C, opcional)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={temperature}
                      onChange={(e) => setTemperature(e.target.value)}
                      placeholder="Ex.: 36,6"
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2731]">
                      Humor / comportamento
                    </label>
                    <select
                      value={mood}
                      onChange={(e) => setMood(e.target.value as BabyMood | "")}
                      className="mt-1 w-full rounded-xl border border-[#dcd4c8] bg-white px-3 py-2.5 text-sm"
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
                  <label className="block text-xs font-semibold text-[#1c2731]">
                    Sintomas observados (separados por vírgula, opcional)
                  </label>
                  <input
                    type="text"
                    value={symptomsText}
                    onChange={(e) => setSymptomsText(e.target.value)}
                    placeholder="Ex.: coriza leve, irritação"
                    className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3 py-2.5 text-sm"
                  />
                </div>
              </>
            )}

            {/* OBSERVAÇÃO GERAL */}
            <div>
              <label className="block text-xs font-semibold text-[#1c2731]">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalhes extras para os outros responsáveis..."
                className="mt-1 w-full rounded-xl border border-[#dcd4c8] px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            {/* FOTO PRIVADA OPCIONAL */}
            {canUploadPhotos && (
              <div className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5">
                <label
                  htmlFor="sheet-private-photo"
                  className="block text-xs font-semibold text-[#1c2731]"
                >
                  Anexar foto privada (opcional · máx. 5 MB)
                </label>
                <p className="mt-0.5 text-[11px] text-[#5a6772]">
                  Metadados GPS/EXIF são removidos automaticamente e a imagem
                  fica restrita à sua família.
                </p>
                <input
                  id="sheet-private-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) =>
                    setSelectedPhotoFile(e.target.files?.[0] ?? null)
                  }
                  className="mt-2 block w-full text-xs text-[#5a6772] file:mr-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-[#e6f2f1] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#2e6f6d]"
                />
                {selectedPhotoFile && (
                  <p className="mt-1.5 text-[11px] font-medium text-[#2e6f6d]">
                    Selecionada: {selectedPhotoFile.name}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full cursor-pointer rounded-2xl bg-[#2e6f6d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#235957] disabled:opacity-60"
            >
              {saving ? "Salvando..." : `Salvar ${meta.label}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
