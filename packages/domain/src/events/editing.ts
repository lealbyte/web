import {
  ACTIVITY_SUBTYPE_OPTIONS_PT_BR,
  BABY_MOOD_LABELS_PT_BR,
  BATH_SUBTYPE_OPTIONS_PT_BR,
  BREAST_SIDE_LABELS_PT_BR,
  DIAPER_KIND_LABELS_PT_BR,
  EVENT_TYPE_LABELS_PT_BR,
  FEEDING_ACCEPTANCE_LABELS_PT_BR,
  FEEDING_TYPE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  SLEEP_TYPE_LABELS_PT_BR,
  STOOL_CONSISTENCY_OPTIONS_PT_BR,
  type BabyMood,
  type BreastSide,
  type DiaperKind,
  type EventRevisionRecord,
  type EventType,
  type FamilyPermissions,
  type FeedingAcceptance,
  type FeedingType,
  type FeedingUnit,
  type SleepType,
  type TimelineEventRecord,
} from "@babycare/types";
import { formatDateTimeBR } from "../index";

export interface EditEventPermissionInput {
  isAdmin: boolean;
  userId: string;
  permissions: Pick<
    FamilyPermissions,
    "canEditAnyEvent" | "canEditOwnEvents" | "canViewHealthNotes"
  >;
  event: Pick<TimelineEventRecord, "created_by" | "event_type">;
}

/**
 * Espelha exatamente no cliente a política de permissão de edição aplicada no RLS/RPC do banco.
 * Nunca amplia permissões: cuidadores só editam os próprios eventos (salvo `canEditAnyEvent`),
 * viewer é sempre bloqueado e eventos de saúde/medicamento exigem `canViewHealthNotes`.
 */
export function canUserEditEvent({
  isAdmin,
  userId,
  permissions,
  event,
}: EditEventPermissionInput): boolean {
  const isHealthSensitive =
    event.event_type === "health_note" || event.event_type === "medication";
  if (isHealthSensitive && !isAdmin && !permissions.canViewHealthNotes) {
    return false;
  }
  if (isAdmin || permissions.canEditAnyEvent) {
    return true;
  }
  return event.created_by === userId && permissions.canEditOwnEvents;
}

export const EVENT_FIELD_LABELS_PT_BR: Record<string, string> = {
  event_type: "Categoria",
  occurred_at: "Data/horário",
  ended_at: "Término",
  subtype: "Tipo",
  notes: "Observações",
  "sleep.sleep_type": "Tipo de sono",
  "sleep.location": "Local do sono",
  "feeding.feeding_type": "Tipo de alimentação",
  "feeding.amount": "Quantidade",
  "feeding.unit": "Unidade",
  "feeding.breast_side": "Lado da mamada",
  "feeding.left_duration_sec": "Duração lado esquerdo",
  "feeding.right_duration_sec": "Duração lado direito",
  "feeding.acceptance": "Aceitação",
  "feeding.food_description": "Alimento",
  "diaper.diaper_kind": "Ocorrência da fralda",
  "diaper.consistency": "Característica das fezes",
  "diaper.color": "Cor das fezes",
  "diaper.rash_observed": "Assadura observada",
  "medication.medication_name": "Medicamento",
  "medication.dose_value": "Dose",
  "medication.dose_unit": "Unidade da dose",
  "medication.scheduled_at": "Horário previsto",
  "medication.administered_at": "Horário administrado",
  "medication.guidance_note": "Orientação informada",
  "health.temperature_celsius": "Temperatura",
  "health.symptoms": "Sintomas observados",
  "health.mood": "Humor / comportamento",
};

export interface RevisionFieldDiff {
  fieldKey: string;
  label: string;
  beforeLabel: string;
  afterLabel: string;
}

function readSnapshotField(
  snapshot: Record<string, unknown>,
  fieldKey: string,
): unknown {
  if (!fieldKey.includes(".")) {
    return snapshot[fieldKey];
  }
  const [group, key] = fieldKey.split(".");
  if (!group || !key) return undefined;
  const nested = snapshot[group];
  if (!nested || typeof nested !== "object") return undefined;
  return (nested as Record<string, unknown>)[key];
}

function formatSnapshotFieldValue(
  fieldKey: string,
  value: unknown,
  snapshot: Record<string, unknown>,
  timeZone: string,
): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (
    fieldKey === "occurred_at" ||
    fieldKey === "ended_at" ||
    fieldKey === "medication.scheduled_at" ||
    fieldKey === "medication.administered_at"
  ) {
    try {
      return formatDateTimeBR(String(value), timeZone);
    } catch {
      return String(value);
    }
  }

  if (fieldKey === "event_type") {
    const key = String(value) as EventType;
    return EVENT_TYPE_LABELS_PT_BR[key] ?? String(value);
  }

  if (fieldKey === "subtype") {
    const evType = String(snapshot.event_type ?? "");
    if (evType === "bath") {
      return (
        BATH_SUBTYPE_OPTIONS_PT_BR.find((o) => o.value === value)?.label ??
        String(value)
      );
    }
    if (evType === "activity") {
      return (
        ACTIVITY_SUBTYPE_OPTIONS_PT_BR.find((o) => o.value === value)?.label ??
        String(value)
      );
    }
    return String(value);
  }

  if (fieldKey === "sleep.sleep_type") {
    return SLEEP_TYPE_LABELS_PT_BR[String(value) as SleepType] ?? String(value);
  }

  if (fieldKey === "feeding.feeding_type") {
    return (
      FEEDING_TYPE_LABELS_PT_BR[String(value) as FeedingType] ?? String(value)
    );
  }

  if (fieldKey === "feeding.unit") {
    return (
      FEEDING_UNIT_LABELS_PT_BR[String(value) as FeedingUnit] ?? String(value)
    );
  }

  if (fieldKey === "feeding.breast_side") {
    return (
      BREAST_SIDE_LABELS_PT_BR[String(value) as BreastSide] ?? String(value)
    );
  }

  if (
    fieldKey === "feeding.left_duration_sec" ||
    fieldKey === "feeding.right_duration_sec"
  ) {
    const sec = Number(value);
    if (!Number.isFinite(sec)) return String(value);
    return `${Math.round(sec / 60)} min`;
  }

  if (fieldKey === "feeding.acceptance") {
    return (
      FEEDING_ACCEPTANCE_LABELS_PT_BR[String(value) as FeedingAcceptance] ??
      String(value)
    );
  }

  if (fieldKey === "diaper.diaper_kind") {
    return (
      DIAPER_KIND_LABELS_PT_BR[String(value) as DiaperKind] ?? String(value)
    );
  }

  if (fieldKey === "diaper.consistency") {
    return (
      STOOL_CONSISTENCY_OPTIONS_PT_BR.find((o) => o.value === value)?.label ??
      String(value)
    );
  }

  if (fieldKey === "diaper.rash_observed") {
    return value === true ? "Sim" : "Não";
  }

  if (fieldKey === "health.temperature_celsius") {
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value);
    return `${num.toFixed(1).replace(".", ",")} °C`;
  }

  if (fieldKey === "health.mood") {
    return BABY_MOOD_LABELS_PT_BR[String(value) as BabyMood] ?? String(value);
  }

  if (fieldKey === "health.symptoms") {
    if (Array.isArray(value)) {
      return value.length > 0 ? value.join(", ") : "—";
    }
    return String(value);
  }

  if (typeof value === "number") {
    return String(value).replace(".", ",");
  }

  return String(value);
}

/**
 * Converte uma revisão salva no banco em lista legível (antes → depois) em pt-BR.
 */
export function formatRevisionFieldDiffs(
  revision: Pick<
    EventRevisionRecord,
    "changed_fields" | "before_snapshot" | "after_snapshot"
  >,
  timeZone: string,
): RevisionFieldDiff[] {
  return (revision.changed_fields ?? []).map((fieldKey) => {
    const beforeVal = readSnapshotField(revision.before_snapshot, fieldKey);
    const afterVal = readSnapshotField(revision.after_snapshot, fieldKey);
    return {
      fieldKey,
      label: EVENT_FIELD_LABELS_PT_BR[fieldKey] ?? fieldKey,
      beforeLabel: formatSnapshotFieldValue(
        fieldKey,
        beforeVal,
        revision.before_snapshot,
        timeZone,
      ),
      afterLabel: formatSnapshotFieldValue(
        fieldKey,
        afterVal,
        revision.after_snapshot,
        timeZone,
      ),
    };
  });
}

function stableNormalize(value: unknown): unknown {
  if (value === undefined) return null;
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = stableNormalize(obj[key]);
    }
    return sorted;
  }
  if (typeof value === "string") {
    return value.trim();
  }
  return value;
}

/**
 * Detecta de forma determinística se houve qualquer alteração no formulário aberto,
 * evitando falso positivo ao comparar objetos equivalentes com chaves em ordem diferente.
 */
export function hasUnsavedChanges(
  initialSnapshot: unknown,
  currentSnapshot: unknown,
): boolean {
  return (
    JSON.stringify(stableNormalize(initialSnapshot)) !==
    JSON.stringify(stableNormalize(currentSnapshot))
  );
}

/**
 * Identifica erro de conflito otimista de edição concorrente retornado pela RPC.
 */
export function isConcurrentEditConflictError(
  message: string | null | undefined,
): boolean {
  if (!message) return false;
  const upper = message.toUpperCase();
  return (
    upper.includes("CONCURRENT_EDIT_CONFLICT") ||
    upper.includes("SQLSTATE 40001") ||
    upper.includes("40001")
  );
}
