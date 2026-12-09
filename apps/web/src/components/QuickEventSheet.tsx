"use client";

import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  EVENT_TYPE_LABELS_PT_BR,
  type BabyMood,
  type BabyRecord,
  type BreastSide,
  type DiaperKind,
  type EventPhotoView,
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
  updateDiaperSchema,
  updateFeedingSchema,
  updateHealthNoteSchema,
  updateMedicationSchema,
  updateSimpleEventSchema,
  updateSleepSchema,
} from "@babycare/validation";
import {
  buildPrivateEventPhotoPath,
  formatTimeBR,
  getLocalDateKey,
  hasUnsavedChanges,
  isConcurrentEditConflictError,
  localDateTimeToUtcIso,
} from "@babycare/domain";
import { CATEGORY_TOKENS, ORDERED_CATEGORY_TYPES } from "@/design-system/tokens";
import { ActivityFormSection } from "@/components/forms/ActivityFormSection";
import { BathFormSection } from "@/components/forms/BathFormSection";
import { DiaperFormSection } from "@/components/forms/DiaperFormSection";
import { FeedingFormSection } from "@/components/forms/FeedingFormSection";
import { HealthNoteFormSection } from "@/components/forms/HealthNoteFormSection";
import { MedicationFormSection } from "@/components/forms/MedicationFormSection";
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
  SIGNED_URL_TTL_SECONDS,
  preparePrivateImageForUpload,
} from "@/lib/imagePrep";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface QuickEventSheetProps {
  familyId: string;
  baby: BabyRecord;
  userId: string;
  canUploadPhotos: boolean;
  isAdmin?: boolean;
  category: EventType;
  permittedCategories?: EventType[];
  editingEvent?: TimelineEventRecord | null;
  timeZone: string;
  activeSleep: TimelineEventRecord | null;
  todaySleepEvents?: TimelineEventRecord[];
  onClose: () => void;
  onSaved?: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

function getDefaultLocalDateTime(timeZone: string, offsetMinutes = 0): string {
  const iso = new Date(Date.now() + offsetMinutes * 60_000).toISOString();
  const datePart = getLocalDateKey(iso, timeZone);
  const timePart = formatTimeBR(iso, timeZone);
  return `${datePart}T${timePart}`;
}

function utcIsoToLocalDateTime(utcIso: string, timeZone: string): string {
  try {
    const datePart = getLocalDateKey(utcIso, timeZone);
    const timePart = formatTimeBR(utcIso, timeZone);
    return `${datePart}T${timePart}`;
  } catch {
    return getDefaultLocalDateTime(timeZone, 0);
  }
}

interface FormStateSeed {
  activeCategory: EventType;
  occurredAtLocal: string;
  notes: string;
  sleepMode: "now" | "retro";
  sleepType: SleepType;
  sleepLocation: string;
  sleepStartLocal: string;
  sleepEndLocal: string;
  feedingType: FeedingType;
  feedingAmount: string;
  feedingUnit: FeedingUnit;
  breastSide: BreastSide;
  leftMin: string;
  rightMin: string;
  acceptance: FeedingAcceptance;
  foodDescription: string;
  diaperKind: DiaperKind;
  stoolConsistency: string;
  rashObserved: boolean;
  bathSubtype: string;
  activitySubtype: string;
  medName: string;
  medDose: string;
  medUnit: string;
  medScheduledLocal: string;
  medGuidance: string;
  medConfirmed: boolean;
  temperature: string;
  mood: BabyMood | "";
  symptomsText: string;
}

function buildInitialSeed(
  category: EventType,
  editingEvent: TimelineEventRecord | null | undefined,
  timeZone: string,
): FormStateSeed {
  const defaultNow = getDefaultLocalDateTime(timeZone, 0);
  const defaultOneHourAgo = getDefaultLocalDateTime(timeZone, -60);

  if (!editingEvent) {
    return {
      activeCategory: category,
      occurredAtLocal: defaultNow,
      notes: "",
      sleepMode: "now",
      sleepType: "nap",
      sleepLocation: "",
      sleepStartLocal: defaultOneHourAgo,
      sleepEndLocal: defaultNow,
      feedingType: "bottle_formula",
      feedingAmount: "",
      feedingUnit: "ml",
      breastSide: "both",
      leftMin: "",
      rightMin: "",
      acceptance: "good",
      foodDescription: "",
      diaperKind: "wet",
      stoolConsistency: "",
      rashObserved: false,
      bathSubtype: "banheira",
      activitySubtype: "brincadeira",
      medName: "",
      medDose: "",
      medUnit: "gotas",
      medScheduledLocal: "",
      medGuidance: "",
      medConfirmed: false,
      temperature: "",
      mood: "tranquilo",
      symptomsText: "",
    };
  }

  const sleepStartIso = editingEvent.sleep?.started_at ?? editingEvent.occurred_at;
  const sleepEndedIso = editingEvent.sleep?.ended_at ?? editingEvent.ended_at;

  return {
    activeCategory: editingEvent.event_type,
    occurredAtLocal: utcIsoToLocalDateTime(editingEvent.occurred_at, timeZone),
    notes: editingEvent.notes ?? "",
    sleepMode: sleepEndedIso ? "retro" : "now",
    sleepType: editingEvent.sleep?.sleep_type ?? "nap",
    sleepLocation: editingEvent.sleep?.location ?? "",
    sleepStartLocal: utcIsoToLocalDateTime(sleepStartIso, timeZone),
    sleepEndLocal: sleepEndedIso
      ? utcIsoToLocalDateTime(sleepEndedIso, timeZone)
      : defaultNow,
    feedingType: editingEvent.feeding?.feeding_type ?? "bottle_formula",
    feedingAmount:
      editingEvent.feeding?.amount !== null &&
      editingEvent.feeding?.amount !== undefined
        ? String(editingEvent.feeding.amount)
        : "",
    feedingUnit: editingEvent.feeding?.unit ?? "ml",
    breastSide: editingEvent.feeding?.breast_side ?? "both",
    leftMin: editingEvent.feeding?.left_duration_sec
      ? String(Math.round(editingEvent.feeding.left_duration_sec / 60))
      : "",
    rightMin: editingEvent.feeding?.right_duration_sec
      ? String(Math.round(editingEvent.feeding.right_duration_sec / 60))
      : "",
    acceptance: editingEvent.feeding?.acceptance ?? "good",
    foodDescription: editingEvent.feeding?.food_description ?? "",
    diaperKind: editingEvent.diaper?.diaper_kind ?? "wet",
    stoolConsistency: editingEvent.diaper?.consistency ?? "",
    rashObserved: Boolean(editingEvent.diaper?.rash_observed),
    bathSubtype:
      editingEvent.event_type === "bath" && editingEvent.subtype
        ? editingEvent.subtype
        : "banheira",
    activitySubtype:
      editingEvent.event_type === "activity" && editingEvent.subtype
        ? editingEvent.subtype
        : "brincadeira",
    medName: editingEvent.medication?.medication_name ?? "",
    medDose:
      editingEvent.medication?.dose_value !== null &&
      editingEvent.medication?.dose_value !== undefined
        ? String(editingEvent.medication.dose_value)
        : "",
    medUnit: editingEvent.medication?.dose_unit ?? "gotas",
    medScheduledLocal: editingEvent.medication?.scheduled_at
      ? utcIsoToLocalDateTime(editingEvent.medication.scheduled_at, timeZone)
      : "",
    medGuidance: editingEvent.medication?.guidance_note ?? "",
    medConfirmed: editingEvent.event_type === "medication",
    temperature:
      editingEvent.health?.temperature_celsius !== null &&
      editingEvent.health?.temperature_celsius !== undefined
        ? String(editingEvent.health.temperature_celsius).replace(".", ",")
        : "",
    mood:
      editingEvent.event_type === "health_note"
        ? (editingEvent.health?.mood ?? "")
        : "tranquilo",
    symptomsText: editingEvent.health?.symptoms
      ? editingEvent.health.symptoms.join(", ")
      : "",
  };
}

function firstOrNull<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function QuickEventSheet({
  familyId,
  baby,
  userId,
  canUploadPhotos,
  isAdmin = false,
  category,
  permittedCategories = ORDERED_CATEGORY_TYPES,
  editingEvent = null,
  timeZone,
  activeSleep,
  todaySleepEvents = [],
  onClose,
  onSaved,
  onFeedback,
}: QuickEventSheetProps) {
  const router = useRouter();
  const isEditing = Boolean(editingEvent);

  const [initialSeed, setInitialSeed] = useState<FormStateSeed>(() =>
    buildInitialSeed(category, editingEvent, timeZone),
  );
  const [originalIsoRefs, setOriginalIsoRefs] = useState<{
    occurredAtIso: string | null;
    endedAtIso: string | null;
    scheduledAtIso: string | null;
    administeredAtIso: string | null;
  }>(() => ({
    occurredAtIso: editingEvent
      ? (editingEvent.sleep?.started_at ?? editingEvent.occurred_at)
      : null,
    endedAtIso: editingEvent
      ? (editingEvent.sleep?.ended_at ?? editingEvent.ended_at ?? null)
      : null,
    scheduledAtIso: editingEvent?.medication?.scheduled_at ?? null,
    administeredAtIso: editingEvent?.medication?.administered_at ?? null,
  }));

  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string>(
    () => editingEvent?.updated_at ?? editingEvent?.created_at ?? "",
  );
  const [activeCategory, setActiveCategory] = useState<EventType>(
    () => initialSeed.activeCategory,
  );
  const [showCategorySwitcher, setShowCategorySwitcher] = useState(false);

  const token = CATEGORY_TOKENS[activeCategory];

  const [saving, setSaving] = useState(false);
  const [reloadingLatest, setReloadingLatest] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const [occurredAtLocal, setOccurredAtLocal] = useState(
    () => initialSeed.occurredAtLocal,
  );
  const [notes, setNotes] = useState(() => initialSeed.notes);
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [existingPhotos, setExistingPhotos] = useState<EventPhotoView[]>(
    () => editingEvent?.photos ?? [],
  );
  const [photosMarkedForRemoval, setPhotosMarkedForRemoval] = useState<
    string[]
  >([]);

  // Sono
  const [sleepMode, setSleepMode] = useState<"now" | "retro">(
    () => initialSeed.sleepMode,
  );
  const [sleepType, setSleepType] = useState<SleepType>(
    () => initialSeed.sleepType,
  );
  const [sleepLocation, setSleepLocation] = useState(
    () => initialSeed.sleepLocation,
  );
  const [sleepStartLocal, setSleepStartLocal] = useState(
    () => initialSeed.sleepStartLocal,
  );
  const [sleepEndLocal, setSleepEndLocal] = useState(
    () => initialSeed.sleepEndLocal,
  );

  // Alimentação
  const [feedingType, setFeedingType] = useState<FeedingType>(
    () => initialSeed.feedingType,
  );
  const [feedingAmount, setFeedingAmount] = useState(
    () => initialSeed.feedingAmount,
  );
  const [feedingUnit, setFeedingUnit] = useState<FeedingUnit>(
    () => initialSeed.feedingUnit,
  );
  const [breastSide, setBreastSide] = useState<BreastSide>(
    () => initialSeed.breastSide,
  );
  const [leftMin, setLeftMin] = useState(() => initialSeed.leftMin);
  const [rightMin, setRightMin] = useState(() => initialSeed.rightMin);
  const [acceptance, setAcceptance] = useState<FeedingAcceptance>(
    () => initialSeed.acceptance,
  );
  const [foodDescription, setFoodDescription] = useState(
    () => initialSeed.foodDescription,
  );

  // Fralda
  const [diaperKind, setDiaperKind] = useState<DiaperKind>(
    () => initialSeed.diaperKind,
  );
  const [stoolConsistency, setStoolConsistency] = useState(
    () => initialSeed.stoolConsistency,
  );
  const [rashObserved, setRashObserved] = useState(
    () => initialSeed.rashObserved,
  );

  // Banho / Atividade
  const [bathSubtype, setBathSubtype] = useState(
    () => initialSeed.bathSubtype,
  );
  const [activitySubtype, setActivitySubtype] = useState(
    () => initialSeed.activitySubtype,
  );

  // Medicamento
  const [medName, setMedName] = useState(() => initialSeed.medName);
  const [medDose, setMedDose] = useState(() => initialSeed.medDose);
  const [medUnit, setMedUnit] = useState(() => initialSeed.medUnit);
  const [medScheduledLocal, setMedScheduledLocal] = useState(
    () => initialSeed.medScheduledLocal,
  );
  const [medGuidance, setMedGuidance] = useState(() => initialSeed.medGuidance);
  const [medConfirmed, setMedConfirmed] = useState(
    () => initialSeed.medConfirmed,
  );

  // Saúde / Observação
  const [temperature, setTemperature] = useState(() => initialSeed.temperature);
  const [mood, setMood] = useState<BabyMood | "">(() => initialSeed.mood);
  const [symptomsText, setSymptomsText] = useState(
    () => initialSeed.symptomsText,
  );

  // Carrega fotos privadas existentes caso o formulário de edição tenha sido aberto a partir de Relatórios
  useEffect(() => {
    if (!editingEvent) return;
    if (editingEvent.photos && editingEvent.photos.length > 0) return;

    let cancelled = false;
    async function loadPhotosForEvent() {
      const supabase = createBrowserSupabaseClient();
      const { data: rows } = await supabase
        .from("event_photos")
        .select(
          "id, event_id, storage_path, mime_type, size_bytes, uploaded_by, created_at",
        )
        .eq("event_id", editingEvent!.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });

      if (cancelled || !rows || rows.length === 0) return;

      const paths = rows.map((r) => r.storage_path as string);
      const { data: signed } = await supabase.storage
        .from(PRIVATE_MEDIA_BUCKET)
        .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);

      if (cancelled) return;
      const signedMap = new Map<string, string>();
      for (const s of signed ?? []) {
        if (s.path && s.signedUrl) signedMap.set(s.path, s.signedUrl);
      }

      setExistingPhotos(
        rows.map((r) => ({
          id: r.id as string,
          event_id: r.event_id as string,
          storage_path: r.storage_path as string,
          signed_url: signedMap.get(r.storage_path as string) ?? null,
          mime_type: r.mime_type as string,
          size_bytes: Number(r.size_bytes),
          uploaded_by: r.uploaded_by as string,
          created_at: r.created_at as string,
        })),
      );
    }

    void loadPhotosForEvent();
    return () => {
      cancelled = true;
    };
  }, [editingEvent]);

  const currentSnapshot = useMemo(
    () => ({
      activeCategory,
      occurredAtLocal,
      notes,
      hasNewPhoto: Boolean(selectedPhotoFile),
      photosMarkedForRemoval: [...photosMarkedForRemoval].sort(),
      sleepMode,
      sleepType,
      sleepLocation,
      sleepStartLocal,
      sleepEndLocal,
      feedingType,
      feedingAmount,
      feedingUnit,
      breastSide,
      leftMin,
      rightMin,
      acceptance,
      foodDescription,
      diaperKind,
      stoolConsistency,
      rashObserved,
      bathSubtype,
      activitySubtype,
      medName,
      medDose,
      medUnit,
      medScheduledLocal,
      medGuidance,
      medConfirmed,
      temperature,
      mood,
      symptomsText,
    }),
    [
      activeCategory,
      occurredAtLocal,
      notes,
      selectedPhotoFile,
      photosMarkedForRemoval,
      sleepMode,
      sleepType,
      sleepLocation,
      sleepStartLocal,
      sleepEndLocal,
      feedingType,
      feedingAmount,
      feedingUnit,
      breastSide,
      leftMin,
      rightMin,
      acceptance,
      foodDescription,
      diaperKind,
      stoolConsistency,
      rashObserved,
      bathSubtype,
      activitySubtype,
      medName,
      medDose,
      medUnit,
      medScheduledLocal,
      medGuidance,
      medConfirmed,
      temperature,
      mood,
      symptomsText,
    ],
  );

  const initialDirtyBaseline = useMemo(
    () => ({
      ...initialSeed,
      hasNewPhoto: false,
      photosMarkedForRemoval: [] as string[],
    }),
    [initialSeed],
  );

  const isDirty = useMemo(
    () => hasUnsavedChanges(initialDirtyBaseline, currentSnapshot),
    [initialDirtyBaseline, currentSnapshot],
  );

  function requestClose() {
    if (saving || reloadingLatest) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
        } else if (!saving && !reloadingLatest) {
          if (isDirty) {
            setConfirmDiscardOpen(true);
          } else {
            onClose();
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmDiscardOpen, isDirty, onClose, reloadingLatest, saving]);

  function applySeedToState(seed: FormStateSeed) {
    setActiveCategory(seed.activeCategory);
    setOccurredAtLocal(seed.occurredAtLocal);
    setNotes(seed.notes);
    setSleepMode(seed.sleepMode);
    setSleepType(seed.sleepType);
    setSleepLocation(seed.sleepLocation);
    setSleepStartLocal(seed.sleepStartLocal);
    setSleepEndLocal(seed.sleepEndLocal);
    setFeedingType(seed.feedingType);
    setFeedingAmount(seed.feedingAmount);
    setFeedingUnit(seed.feedingUnit);
    setBreastSide(seed.breastSide);
    setLeftMin(seed.leftMin);
    setRightMin(seed.rightMin);
    setAcceptance(seed.acceptance);
    setFoodDescription(seed.foodDescription);
    setDiaperKind(seed.diaperKind);
    setStoolConsistency(seed.stoolConsistency);
    setRashObserved(seed.rashObserved);
    setBathSubtype(seed.bathSubtype);
    setActivitySubtype(seed.activitySubtype);
    setMedName(seed.medName);
    setMedDose(seed.medDose);
    setMedUnit(seed.medUnit);
    setMedScheduledLocal(seed.medScheduledLocal);
    setMedGuidance(seed.medGuidance);
    setMedConfirmed(seed.medConfirmed);
    setTemperature(seed.temperature);
    setMood(seed.mood);
    setSymptomsText(seed.symptomsText);
    setSelectedPhotoFile(null);
    setPhotosMarkedForRemoval([]);
  }

  async function handleReloadLatestFromServer() {
    if (!editingEvent) return;
    setReloadingLatest(true);
    setLocalError(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data: row, error } = await supabase
        .from("baby_events")
        .select(
          "id, family_id, baby_id, event_type, occurred_at, ended_at, created_at, updated_at, created_by, updated_by, subtype, notes, sleep:sleep_sessions(started_at, ended_at, sleep_type, location, duration_seconds), feeding:feeding_details(feeding_type, amount, unit, breast_side, left_duration_sec, right_duration_sec, acceptance, food_description), diaper:diaper_details(diaper_kind, consistency, color, rash_observed), medication:medication_details(medication_name, dose_value, dose_unit, scheduled_at, administered_at, guidance_note), health:health_note_details(temperature_celsius, symptoms, mood)",
        )
        .eq("id", editingEvent.id)
        .eq("status", "active")
        .maybeSingle();

      if (error) {
        setLocalError(translateAuthError(error.message));
        return;
      }
      if (!row) {
        setLocalError(
          "Este registro foi excluído em outra sessão e não está mais disponível.",
        );
        onSaved?.();
        router.refresh();
        return;
      }

      const sleep = firstOrNull(row.sleep) as TimelineEventRecord["sleep"];
      const feeding = firstOrNull(
        row.feeding,
      ) as TimelineEventRecord["feeding"];
      const diaper = firstOrNull(row.diaper) as TimelineEventRecord["diaper"];
      const medication = firstOrNull(
        row.medication,
      ) as TimelineEventRecord["medication"];
      const health = firstOrNull(row.health) as TimelineEventRecord["health"];

      const refreshedRecord: TimelineEventRecord = {
        ...editingEvent,
        event_type: row.event_type as EventType,
        occurred_at: row.occurred_at as string,
        ended_at: (sleep?.ended_at ?? row.ended_at ?? null) as string | null,
        updated_at: row.updated_at as string,
        updated_by: (row.updated_by as string | null) ?? null,
        subtype: (row.subtype as string | null) ?? null,
        notes: (row.notes as string | null) ?? null,
        sleep: sleep
          ? {
              ...sleep,
              duration_seconds:
                sleep.duration_seconds !== null &&
                sleep.duration_seconds !== undefined
                  ? Number(sleep.duration_seconds)
                  : null,
            }
          : null,
        feeding: feeding
          ? {
              ...feeding,
              amount:
                feeding.amount !== null && feeding.amount !== undefined
                  ? Number(feeding.amount)
                  : null,
              left_duration_sec:
                feeding.left_duration_sec !== null &&
                feeding.left_duration_sec !== undefined
                  ? Number(feeding.left_duration_sec)
                  : null,
              right_duration_sec:
                feeding.right_duration_sec !== null &&
                feeding.right_duration_sec !== undefined
                  ? Number(feeding.right_duration_sec)
                  : null,
            }
          : null,
        diaper,
        medication: medication
          ? {
              ...medication,
              dose_value:
                medication.dose_value !== null &&
                medication.dose_value !== undefined
                  ? Number(medication.dose_value)
                  : null,
            }
          : null,
        health: health
          ? {
              ...health,
              temperature_celsius:
                health.temperature_celsius !== null &&
                health.temperature_celsius !== undefined
                  ? Number(health.temperature_celsius)
                  : null,
            }
          : null,
      };

      const nextSeed = buildInitialSeed(
        refreshedRecord.event_type,
        refreshedRecord,
        timeZone,
      );
      setInitialSeed(nextSeed);
      applySeedToState(nextSeed);
      setExpectedUpdatedAt(
        refreshedRecord.updated_at ?? refreshedRecord.created_at,
      );
      setOriginalIsoRefs({
        occurredAtIso:
          refreshedRecord.sleep?.started_at ?? refreshedRecord.occurred_at,
        endedAtIso:
          refreshedRecord.sleep?.ended_at ?? refreshedRecord.ended_at ?? null,
        scheduledAtIso: refreshedRecord.medication?.scheduled_at ?? null,
        administeredAtIso: refreshedRecord.medication?.administered_at ?? null,
      });
      setConflictMessage(null);
      setShowCategorySwitcher(false);
      onSaved?.();
      router.refresh();
    } catch {
      setLocalError(
        "Não foi possível recarregar a versão mais recente do servidor.",
      );
    } finally {
      setReloadingLatest(false);
    }
  }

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
      onSaved?.();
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

  async function applyMarkedPhotoRemovalsIfAny() {
    if (photosMarkedForRemoval.length === 0) return;
    const supabase = createBrowserSupabaseClient();
    for (const photoId of photosMarkedForRemoval) {
      const { error } = await supabase.rpc("soft_delete_event_photo", {
        p_photo_id: photoId,
      });
      if (error) {
        throw new Error(translateAuthError(error.message));
      }
    }
  }

  async function handleEditSubmit() {
    if (!editingEvent) return;
    setLocalError(null);
    setConflictMessage(null);

    const supabase = createBrowserSupabaseClient();
    let pOccurredAt = "";
    let pEndedAt: string | null = null;
    let pSubtype: string | null = null;
    let pNotes: string | null = null;
    let pDetails: Record<string, unknown> = {};

    if (activeCategory === "sleep") {
      const startedAtIso =
        editingEvent.event_type === "sleep" &&
        sleepStartLocal === initialSeed.sleepStartLocal &&
        originalIsoRefs.occurredAtIso
          ? originalIsoRefs.occurredAtIso
          : parseOccurredIso(sleepStartLocal);
      if (!startedAtIso) return;

      let endedAtIso: string | null = null;
      if (sleepMode === "retro") {
        if (
          editingEvent.event_type === "sleep" &&
          initialSeed.sleepMode === "retro" &&
          sleepEndLocal === initialSeed.sleepEndLocal &&
          originalIsoRefs.endedAtIso
        ) {
          endedAtIso = originalIsoRefs.endedAtIso;
        } else {
          endedAtIso = parseOccurredIso(sleepEndLocal);
          if (!endedAtIso) return;
        }
      }

      const parsed = updateSleepSchema.safeParse({
        eventId: editingEvent.id,
        expectedUpdatedAt,
        startedAt: startedAtIso,
        endedAt: endedAtIso,
        sleepType,
        location: sleepLocation,
        notes,
      });
      if (!parsed.success) {
        setLocalError(
          parsed.error.issues[0]?.message ?? "Verifique os dados do sono.",
        );
        return;
      }

      pOccurredAt = parsed.data.startedAt;
      pEndedAt = parsed.data.endedAt ?? null;
      pNotes = parsed.data.notes;
      pDetails = {
        sleep_type: parsed.data.sleepType,
        location: parsed.data.location,
      };
    } else {
      const occurredAtIso =
        occurredAtLocal === initialSeed.occurredAtLocal &&
        originalIsoRefs.occurredAtIso
          ? originalIsoRefs.occurredAtIso
          : parseOccurredIso(occurredAtLocal);
      if (!occurredAtIso) return;

      if (activeCategory === "feeding") {
        const amountNum = feedingAmount.trim() ? Number(feedingAmount) : null;
        const leftSec = leftMin.trim() ? Math.round(Number(leftMin) * 60) : null;
        const rightSec = rightMin.trim()
          ? Math.round(Number(rightMin) * 60)
          : null;

        const parsed = updateFeedingSchema.safeParse({
          eventId: editingEvent.id,
          expectedUpdatedAt,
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
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ??
              "Verifique os dados da alimentação.",
          );
          return;
        }

        pOccurredAt = parsed.data.occurredAt;
        pNotes = parsed.data.notes;
        pDetails = {
          feeding_type: parsed.data.feedingType,
          amount: parsed.data.amount ?? null,
          unit: parsed.data.unit ?? null,
          breast_side: parsed.data.breastSide ?? null,
          left_duration_sec: parsed.data.leftDurationSec ?? null,
          right_duration_sec: parsed.data.rightDurationSec ?? null,
          acceptance: parsed.data.acceptance ?? null,
          food_description: parsed.data.foodDescription,
        };
      } else if (activeCategory === "diaper") {
        const parsed = updateDiaperSchema.safeParse({
          eventId: editingEvent.id,
          expectedUpdatedAt,
          occurredAt: occurredAtIso,
          diaperKind,
          consistency:
            diaperKind === "dirty" || diaperKind === "both"
              ? stoolConsistency
              : null,
          color: editingEvent.diaper?.color ?? null,
          rashObserved,
          notes,
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ?? "Verifique os dados da fralda.",
          );
          return;
        }

        pOccurredAt = parsed.data.occurredAt;
        pNotes = parsed.data.notes;
        pDetails = {
          diaper_kind: parsed.data.diaperKind,
          consistency: parsed.data.consistency,
          color: parsed.data.color,
          rash_observed: parsed.data.rashObserved,
        };
      } else if (activeCategory === "bath" || activeCategory === "activity") {
        const subtype =
          activeCategory === "bath" ? bathSubtype : activitySubtype;
        const parsed = updateSimpleEventSchema.safeParse({
          eventId: editingEvent.id,
          expectedUpdatedAt,
          eventType: activeCategory,
          occurredAt: occurredAtIso,
          subtype,
          notes,
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ?? "Verifique os campos.",
          );
          return;
        }

        pOccurredAt = parsed.data.occurredAt;
        pSubtype = parsed.data.subtype;
        pNotes = parsed.data.notes;
      } else if (activeCategory === "medication") {
        if (!medConfirmed) {
          setLocalError(
            "Marque a confirmação de administração antes de salvar o medicamento.",
          );
          return;
        }
        let scheduledAtIso: string | null = null;
        if (medScheduledLocal.trim()) {
          if (
            medScheduledLocal === initialSeed.medScheduledLocal &&
            originalIsoRefs.scheduledAtIso
          ) {
            scheduledAtIso = originalIsoRefs.scheduledAtIso;
          } else {
            scheduledAtIso = parseOccurredIso(medScheduledLocal);
            if (!scheduledAtIso) return;
          }
        }
        const administeredAtIso =
          editingEvent.event_type === "medication" &&
          occurredAtLocal === initialSeed.occurredAtLocal &&
          originalIsoRefs.administeredAtIso
            ? originalIsoRefs.administeredAtIso
            : occurredAtIso;

        const doseNum = medDose.trim() ? Number(medDose) : null;
        const parsed = updateMedicationSchema.safeParse({
          eventId: editingEvent.id,
          expectedUpdatedAt,
          occurredAt: occurredAtIso,
          medicationName: medName,
          doseValue: doseNum,
          doseUnit: medUnit,
          scheduledAt: scheduledAtIso,
          administeredAt: administeredAtIso,
          guidanceNote: medGuidance,
          notes,
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ?? "Verifique o medicamento.",
          );
          return;
        }

        pOccurredAt = parsed.data.occurredAt;
        pNotes = parsed.data.notes;
        pDetails = {
          medication_name: parsed.data.medicationName,
          dose_value: parsed.data.doseValue ?? null,
          dose_unit: parsed.data.doseUnit,
          scheduled_at: parsed.data.scheduledAt ?? null,
          administered_at:
            parsed.data.administeredAt ?? parsed.data.occurredAt,
          guidance_note: parsed.data.guidanceNote,
        };
      } else if (activeCategory === "health_note") {
        const tempNum = temperature.trim()
          ? Number(temperature.replace(",", "."))
          : null;
        const symptoms = symptomsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

        const parsed = updateHealthNoteSchema.safeParse({
          eventId: editingEvent.id,
          expectedUpdatedAt,
          occurredAt: occurredAtIso,
          temperatureCelsius: tempNum,
          symptoms,
          mood: mood || null,
          notes,
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ??
              "Verifique os dados informados.",
          );
          return;
        }

        pOccurredAt = parsed.data.occurredAt;
        pNotes = parsed.data.notes;
        pDetails = {
          temperature_celsius: parsed.data.temperatureCelsius ?? null,
          symptoms: parsed.data.symptoms,
          mood: parsed.data.mood ?? null,
        };
      }
    }

    setSaving(true);
    try {
      const { data: rpcResult, error } = await supabase.rpc(
        "update_baby_event",
        {
          p_event_id: editingEvent.id,
          p_expected_updated_at: expectedUpdatedAt,
          p_event_type: activeCategory,
          p_occurred_at: pOccurredAt,
          p_ended_at: pEndedAt,
          p_subtype: pSubtype,
          p_notes: pNotes,
          p_details: pDetails,
        },
      );

      if (error) {
        if (
          error.code === "40001" ||
          isConcurrentEditConflictError(error.message)
        ) {
          setConflictMessage(translateAuthError(error.message));
          return;
        }
        setLocalError(translateAuthError(error.message));
        return;
      }

      await uploadAttachedPhotoIfAny(editingEvent.id);
      await applyMarkedPhotoRemovalsIfAny();

      const noEventChanges =
        Boolean((rpcResult as { no_changes?: boolean } | null)?.no_changes) &&
        !selectedPhotoFile &&
        photosMarkedForRemoval.length === 0;

      onFeedback(
        "success",
        noEventChanges
          ? "Nenhuma alteração foi necessária; registro mantido."
          : `Alterações em ${token.label} salvas com histórico preservado!`,
      );
      onSaved?.();
      onClose();
      router.refresh();
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao salvar alterações. Seus dados digitados foram preservados.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isEditing) {
      await handleEditSubmit();
      return;
    }
    setLocalError(null);

    const supabase = createBrowserSupabaseClient();
    const idempotencyKey = crypto.randomUUID();

    if (activeCategory === "sleep") {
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
        setLocalError(
          parsed.error.issues[0]?.message ?? "Verifique os dados do sono.",
        );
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
        onSaved?.();
        onClose();
        router.refresh();
      } catch (err) {
        setLocalError(
          err instanceof Error ? err.message : "Erro inesperado ao salvar sono.",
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

      if (activeCategory === "feeding") {
        const amountNum = feedingAmount.trim() ? Number(feedingAmount) : null;
        const leftSec = leftMin.trim() ? Math.round(Number(leftMin) * 60) : null;
        const rightSec = rightMin.trim()
          ? Math.round(Number(rightMin) * 60)
          : null;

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
          setLocalError(
            parsed.error.issues[0]?.message ??
              "Verifique os dados da alimentação.",
          );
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
      } else if (activeCategory === "diaper") {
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
          setLocalError(
            parsed.error.issues[0]?.message ?? "Verifique os dados da fralda.",
          );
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
      } else if (activeCategory === "bath" || activeCategory === "activity") {
        const subtype =
          activeCategory === "bath" ? bathSubtype : activitySubtype;
        const parsed = recordSimpleEventSchema.safeParse({
          familyId,
          babyId: baby.id,
          eventType: activeCategory,
          occurredAt: occurredAtIso,
          subtype,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ?? "Verifique os campos.",
          );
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
      } else if (activeCategory === "medication") {
        if (!medConfirmed) {
          setLocalError(
            "Marque a confirmação de administração antes de salvar o medicamento.",
          );
          return;
        }
        let scheduledAtIso: string | null = null;
        if (medScheduledLocal.trim()) {
          scheduledAtIso = parseOccurredIso(medScheduledLocal);
          if (!scheduledAtIso) return;
        }
        const doseNum = medDose.trim() ? Number(medDose) : null;
        const parsed = recordMedicationSchema.safeParse({
          familyId,
          babyId: baby.id,
          occurredAt: occurredAtIso,
          medicationName: medName,
          doseValue: doseNum,
          doseUnit: medUnit,
          scheduledAt: scheduledAtIso,
          administeredAt: occurredAtIso,
          guidanceNote: medGuidance,
          notes,
          idempotencyKey,
        });
        if (!parsed.success) {
          setLocalError(
            parsed.error.issues[0]?.message ?? "Verifique o medicamento.",
          );
          return;
        }
        const { data, error } = await supabase.rpc("record_medication_event", {
          p_family_id: parsed.data.familyId,
          p_baby_id: parsed.data.babyId,
          p_occurred_at: parsed.data.occurredAt,
          p_medication_name: parsed.data.medicationName,
          p_dose_value: parsed.data.doseValue ?? null,
          p_dose_unit: parsed.data.doseUnit,
          p_scheduled_at: parsed.data.scheduledAt ?? null,
          p_administered_at:
            parsed.data.administeredAt ?? parsed.data.occurredAt,
          p_guidance_note: parsed.data.guidanceNote,
          p_notes: parsed.data.notes,
          p_idempotency_key: parsed.data.idempotencyKey,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      } else if (activeCategory === "health_note") {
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
          setLocalError(
            parsed.error.issues[0]?.message ??
              "Verifique os dados informados.",
          );
          return;
        }
        const { data, error } = await supabase.rpc(
          "record_health_note_event",
          {
            p_family_id: parsed.data.familyId,
            p_baby_id: parsed.data.babyId,
            p_occurred_at: parsed.data.occurredAt,
            p_temperature_celsius: parsed.data.temperatureCelsius ?? null,
            p_symptoms: parsed.data.symptoms,
            p_mood: parsed.data.mood ?? null,
            p_notes: parsed.data.notes,
            p_idempotency_key: parsed.data.idempotencyKey,
          },
        );
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        createdEventId = data as string | null;
      }

      await uploadAttachedPhotoIfAny(createdEventId);
      onFeedback("success", `${token.label} salvo(a) na linha do tempo!`);
      onSaved?.();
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

  const submitLabel = isEditing
    ? "Salvar alterações"
    : activeCategory === "sleep"
      ? sleepMode === "now"
        ? "Começar sono agora"
        : "Salvar sono"
      : activeCategory === "feeding"
        ? "Salvar registro"
        : activeCategory === "diaper"
          ? "Salvar troca de fralda"
          : activeCategory === "bath"
            ? "Salvar banho"
            : activeCategory === "medication"
              ? "Confirmar e salvar medicamento"
              : activeCategory === "activity"
                ? "Salvar atividade"
                : "Salvar observação";

  const submitButtonClass =
    activeCategory === "feeding"
      ? "bg-[#10B981] hover:bg-[#059669]"
      : activeCategory === "medication"
        ? "bg-[#C026D3] hover:bg-[#A21CAF]"
        : "bg-[#7C3AED] hover:bg-[#6D28D9]";

  const baseCategoryTitle =
    activeCategory === "sleep"
      ? "Sono"
      : activeCategory === "feeding"
        ? "Alimentação"
        : activeCategory === "diaper"
          ? "Fralda"
          : activeCategory === "bath"
            ? "Banho"
            : activeCategory === "medication"
              ? "Medicamento"
              : activeCategory === "activity"
                ? "Atividade / Passeio"
                : "Saúde / Observação";

  const sheetTitle = isEditing
    ? `Editar · ${baseCategoryTitle}`
    : baseCategoryTitle;

  const authorDisplay = editingEvent
    ? editingEvent.author_relationship
      ? `${editingEvent.author_relationship} (${editingEvent.author_name})`
      : editingEvent.author_name
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-sheet-title"
      onClick={requestClose}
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
              <CategoryIcon type={activeCategory} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="quick-sheet-title"
                className="truncate text-lg font-extrabold tracking-tight text-[#172554]"
              >
                {sheetTitle}
              </h2>
              <p className="truncate text-xs font-medium text-[#64748B]">
                Bebê:{" "}
                <strong className="text-[#7C3AED]">
                  {baby.nickname || baby.name}
                </strong>
                {authorDisplay ? ` · Registrado por ${authorDisplay}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar formulário"
            onClick={requestClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172554]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {/* Seletor opcional de categoria no modo edição (sem excluir/recriar registro) */}
        {isEditing && permittedCategories.length > 1 && (
          <div className="mt-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#64748B]">
                Categoria atual:{" "}
                <strong className="text-[#172554]">
                  {EVENT_TYPE_LABELS_PT_BR[activeCategory]}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setShowCategorySwitcher((prev) => !prev)}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-[#DDD6FE] bg-white px-2.5 text-[11px] font-bold text-[#7C3AED] hover:bg-[#FAF8FF]"
              >
                <ArrowRightLeft aria-hidden="true" className="h-3 w-3" />
                <span>
                  {showCategorySwitcher
                    ? "Fechar seletor"
                    : "Alterar categoria"}
                </span>
              </button>
            </div>
            {showCategorySwitcher && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#E2E8F0] pt-2.5">
                {permittedCategories.map((cat) => {
                  const catToken = CATEGORY_TOKENS[cat];
                  const selected = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveCategory(cat)}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition ${
                        selected
                          ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                          : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#C4B5FD]"
                      }`}
                    >
                      <CategoryIcon type={cat} className="h-3.5 w-3.5" />
                      <span>{catToken.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Confirmação explícita antes de descartar alterações não salvas */}
        {confirmDiscardOpen && (
          <div
            role="alertdialog"
            aria-label="Confirmar descarte de alterações"
            className="mt-4 space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              />
              <div>
                <p className="font-extrabold">
                  Você tem alterações não salvas. Deseja descartar?
                </p>
                <p className="mt-0.5 text-[11px] text-amber-900">
                  Se fechar agora, as modificações digitadas neste formulário
                  serão perdidas e o registro original permanecerá intacto.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="min-h-9 cursor-pointer rounded-xl bg-white px-3 py-1.5 font-bold text-[#172554] ring-1 ring-amber-300 hover:bg-amber-100/50"
              >
                Continuar editando
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1.5 font-bold text-white hover:bg-red-800"
              >
                Descartar alterações
              </button>
            </div>
          </div>
        )}

        {/* Aviso destacado de edição simultânea (lock otimista) */}
        {conflictMessage && (
          <div
            role="alert"
            className="mt-4 space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              />
              <div>
                <p className="font-extrabold">Edição simultânea detectada</p>
                <p className="mt-0.5 leading-relaxed">{conflictMessage}</p>
                <p className="mt-1 text-[11px] text-amber-900">
                  Suas alterações digitadas ainda estão preservadas abaixo para
                  que você possa conferir antes de recarregar.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={reloadingLatest}
                onClick={() => void handleReloadLatestFromServer()}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${reloadingLatest ? "animate-spin" : ""}`}
                />
                <span>
                  {reloadingLatest
                    ? "Recarregando..."
                    : "Recarregar versão atual"}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-9 cursor-pointer rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-bold text-[#172554] hover:bg-amber-100/50"
              >
                Fechar sem sobrescrever
              </button>
            </div>
          </div>
        )}

        {localError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
          >
            {localError}
          </div>
        )}

        {/* Tela 08 (Modo Finalizar rápido apenas na inclusão quando já há sono aberto) */}
        {!isEditing && activeCategory === "sleep" && activeSleep ? (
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
            {/* TELA 08 — SONO */}
            {activeCategory === "sleep" && (
              <SleepFormSection
                sleepMode={sleepMode}
                sleepType={sleepType}
                sleepLocation={sleepLocation}
                sleepStartLocal={sleepStartLocal}
                sleepEndLocal={sleepEndLocal}
                timeZone={timeZone}
                todaySleepEvents={todaySleepEvents}
                isEditing={isEditing}
                onSleepModeChange={setSleepMode}
                onSleepTypeChange={setSleepType}
                onSleepLocationChange={setSleepLocation}
                onSleepStartLocalChange={setSleepStartLocal}
                onSleepEndLocalChange={setSleepEndLocal}
              />
            )}

            {/* TELA 09 — ALIMENTAÇÃO */}
            {activeCategory === "feeding" && (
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
            {activeCategory === "diaper" && (
              <DiaperFormSection
                diaperKind={diaperKind}
                stoolConsistency={stoolConsistency}
                rashObserved={rashObserved}
                onDiaperKindChange={setDiaperKind}
                onStoolConsistencyChange={setStoolConsistency}
                onRashObservedChange={setRashObserved}
              />
            )}

            {/* TELA 11 — BANHO */}
            {activeCategory === "bath" && (
              <BathFormSection
                bathSubtype={bathSubtype}
                onBathSubtypeChange={setBathSubtype}
              />
            )}

            {/* TELA 13 — ATIVIDADE / PASSEIO */}
            {activeCategory === "activity" && (
              <ActivityFormSection
                activitySubtype={activitySubtype}
                onActivitySubtypeChange={setActivitySubtype}
              />
            )}

            {/* TELA 12 — MEDICAMENTO */}
            {activeCategory === "medication" && (
              <MedicationFormSection
                medName={medName}
                medDose={medDose}
                medUnit={medUnit}
                medScheduledLocal={medScheduledLocal}
                medGuidance={medGuidance}
                medConfirmed={medConfirmed}
                onMedNameChange={setMedName}
                onMedDoseChange={setMedDose}
                onMedUnitChange={setMedUnit}
                onMedScheduledLocalChange={setMedScheduledLocal}
                onMedGuidanceChange={setMedGuidance}
                onMedConfirmedChange={setMedConfirmed}
              />
            )}

            {/* TELA 14 — SAÚDE / OBSERVAÇÃO */}
            {activeCategory === "health_note" && (
              <HealthNoteFormSection
                temperature={temperature}
                mood={mood}
                symptomsText={symptomsText}
                onTemperatureChange={setTemperature}
                onMoodChange={setMood}
                onSymptomsTextChange={setSymptomsText}
              />
            )}

            {/* DATA E HORÁRIO (para categorias que não são sono) */}
            {activeCategory !== "sleep" && (
              <div>
                <label
                  htmlFor="sheet-occurred-at"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172554]"
                >
                  <Clock
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#7C3AED]"
                  />
                  <span>
                    {activeCategory === "medication"
                      ? "Data e horário administrado"
                      : "Data e horário da ocorrência"}
                  </span>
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
                  activeCategory === "feeding"
                    ? "Ex.: Tomou bem, sem intercorrências."
                    : activeCategory === "diaper"
                      ? "Ex.: Troca antes da soneca."
                      : "Detalhes extras para os outros responsáveis..."
                }
                className={`mt-1.5 ${FORM_INPUT_CLASS}`}
              />
            </div>

            {/* FOTOS PRIVADAS EXISTENTES NO MODO EDIÇÃO */}
            {isEditing && existingPhotos.length > 0 && (
              <div className="space-y-2 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#172554]">
                    Fotos privadas anexadas ({existingPhotos.length})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                    <ShieldCheck
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-[#10B981]"
                    />
                    <span>Link temporário</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {existingPhotos.map((photo) => {
                    const marked = photosMarkedForRemoval.includes(photo.id);
                    const canRemovePhoto =
                      isAdmin || photo.uploaded_by === userId;
                    return (
                      <div
                        key={photo.id}
                        className={`overflow-hidden rounded-2xl border bg-white p-1.5 transition ${
                          marked
                            ? "border-red-300 opacity-60"
                            : "border-[#E2E8F0]"
                        }`}
                      >
                        <div className="aspect-[4/3] overflow-hidden rounded-xl bg-[#F1F5F9]">
                          {photo.signed_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={photo.signed_url}
                              alt="Foto privada anexada"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[10px] text-[#64748B]">
                              Sem prévia
                            </div>
                          )}
                        </div>
                        {canRemovePhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotosMarkedForRemoval((prev) =>
                                prev.includes(photo.id)
                                  ? prev.filter((id) => id !== photo.id)
                                  : [...prev, photo.id],
                              )
                            }
                            className={`mt-1.5 flex min-h-8 w-full cursor-pointer items-center justify-center gap-1 rounded-xl text-[11px] font-bold transition ${
                              marked
                                ? "bg-[#F3EEFF] text-[#6D28D9] hover:bg-[#EDE9FE]"
                                : "border border-red-200 bg-white text-red-700 hover:bg-red-50"
                            }`}
                          >
                            {marked ? (
                              <>
                                <Undo2
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                                <span>Desfazer</span>
                              </>
                            ) : (
                              <>
                                <Trash2
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                                <span>Remover</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* FOTO PRIVADA OPCIONAL (4:3 + remoção EXIF/GPS) */}
            {canUploadPhotos && (
              <PhotoUploader
                id="sheet-private-photo"
                file={selectedPhotoFile}
                onChange={setSelectedPhotoFile}
                disabled={saving}
                label={
                  isEditing
                    ? "Adicionar nova foto privada (opcional)"
                    : "Foto privada (opcional)"
                }
              />
            )}

            <div
              className={`grid gap-2.5 pt-1 ${isEditing ? "grid-cols-2" : "grid-cols-1"}`}
            >
              {isEditing && (
                <button
                  type="button"
                  disabled={saving || reloadingLatest}
                  onClick={requestClose}
                  className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-extrabold text-[#172554] transition hover:bg-[#F8FAFC] disabled:opacity-60"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={saving || reloadingLatest}
                className={`flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold text-white shadow-sm transition disabled:opacity-60 ${submitButtonClass}`}
              >
                <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                <span>{saving ? "Salvando..." : submitLabel}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
