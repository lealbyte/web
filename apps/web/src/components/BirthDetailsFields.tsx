"use client";

import { HeartPulse } from "lucide-react";
import {
  DELIVERY_TYPE_LABELS_PT_BR,
  type BabyBirthDetailsRecord,
  type DeliveryType,
} from "@babycare/types";
import { babyBirthDetailsSchema } from "@babycare/validation";
import { formatCmPtBr, formatIsoDateBR, formatWeightPtBr } from "@babycare/domain";
import { FORM_INPUT_CLASS } from "@/components/ui";

export interface BirthDetailsDraft {
  birthTime: string;
  apgar1Min: string;
  apgar5Min: string;
  birthWeightInput: string;
  birthWeightUnit: "g" | "kg";
  birthLengthCm: string;
  birthHeadCircumferenceCm: string;
  deliveryType: DeliveryType | "";
  hospitalDischargeDate: string;
  dischargeWeightInput: string;
  dischargeWeightUnit: "g" | "kg";
  isPremature: boolean;
  gestationalAgeWeeks: string;
  gestationalAgeDays: string;
  notes: string;
}

export function createEmptyBirthDetailsDraft(): BirthDetailsDraft {
  return {
    birthTime: "",
    apgar1Min: "",
    apgar5Min: "",
    birthWeightInput: "",
    birthWeightUnit: "g",
    birthLengthCm: "",
    birthHeadCircumferenceCm: "",
    deliveryType: "",
    hospitalDischargeDate: "",
    dischargeWeightInput: "",
    dischargeWeightUnit: "g",
    isPremature: false,
    gestationalAgeWeeks: "",
    gestationalAgeDays: "",
    notes: "",
  };
}

export function birthDetailsToDraft(
  record?: BabyBirthDetailsRecord | null,
): BirthDetailsDraft {
  if (!record) {
    return createEmptyBirthDetailsDraft();
  }
  return {
    birthTime: record.birth_time ? record.birth_time.slice(0, 5) : "",
    apgar1Min:
      record.apgar_1_min !== null && record.apgar_1_min !== undefined
        ? String(record.apgar_1_min)
        : "",
    apgar5Min:
      record.apgar_5_min !== null && record.apgar_5_min !== undefined
        ? String(record.apgar_5_min)
        : "",
    birthWeightInput:
      record.birth_weight_grams !== null &&
      record.birth_weight_grams !== undefined
        ? String(record.birth_weight_grams)
        : "",
    birthWeightUnit: "g",
    birthLengthCm:
      record.birth_length_cm !== null && record.birth_length_cm !== undefined
        ? String(record.birth_length_cm)
        : "",
    birthHeadCircumferenceCm:
      record.birth_head_circumference_cm !== null &&
      record.birth_head_circumference_cm !== undefined
        ? String(record.birth_head_circumference_cm)
        : "",
    deliveryType: record.delivery_type ?? "",
    hospitalDischargeDate: record.hospital_discharge_date ?? "",
    dischargeWeightInput:
      record.discharge_weight_grams !== null &&
      record.discharge_weight_grams !== undefined
        ? String(record.discharge_weight_grams)
        : "",
    dischargeWeightUnit: "g",
    isPremature: Boolean(record.is_premature),
    gestationalAgeWeeks:
      record.gestational_age_weeks !== null &&
      record.gestational_age_weeks !== undefined
        ? String(record.gestational_age_weeks)
        : "",
    gestationalAgeDays:
      record.gestational_age_days !== null &&
      record.gestational_age_days !== undefined
        ? String(record.gestational_age_days)
        : "",
    notes: record.notes ?? "",
  };
}

export function hasAnyBirthDetail(draft: BirthDetailsDraft): boolean {
  return Boolean(
    draft.birthTime.trim() ||
      draft.apgar1Min.trim() ||
      draft.apgar5Min.trim() ||
      draft.birthWeightInput.trim() ||
      draft.birthLengthCm.trim() ||
      draft.birthHeadCircumferenceCm.trim() ||
      draft.deliveryType ||
      draft.hospitalDischargeDate.trim() ||
      draft.dischargeWeightInput.trim() ||
      draft.isPremature ||
      draft.gestationalAgeWeeks.trim() ||
      draft.gestationalAgeDays.trim() ||
      draft.notes.trim(),
  );
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isNaN(num) ? NaN : num;
}

function parseOptionalDecimal(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isNaN(num) ? NaN : num;
}

function parseWeightToGrams(raw: string, unit: "g" | "kg"): number | null {
  const dec = parseOptionalDecimal(raw);
  if (dec === null) return null;
  if (Number.isNaN(dec)) return NaN;
  return unit === "kg" ? Math.round(dec * 1000) : Math.round(dec);
}

export function parseBirthDetailsDraft(
  draft: BirthDetailsDraft,
  familyId: string,
  babyId: string,
  birthDate: string | null,
) {
  return babyBirthDetailsSchema.safeParse({
    familyId,
    babyId,
    birthDate,
    birthTime: draft.birthTime || null,
    apgar1Min: parseOptionalInt(draft.apgar1Min),
    apgar5Min: parseOptionalInt(draft.apgar5Min),
    birthWeightGrams: parseWeightToGrams(
      draft.birthWeightInput,
      draft.birthWeightUnit,
    ),
    birthLengthCm: parseOptionalDecimal(draft.birthLengthCm),
    birthHeadCircumferenceCm: parseOptionalDecimal(
      draft.birthHeadCircumferenceCm,
    ),
    deliveryType: draft.deliveryType || null,
    hospitalDischargeDate: draft.hospitalDischargeDate || null,
    dischargeWeightGrams: parseWeightToGrams(
      draft.dischargeWeightInput,
      draft.dischargeWeightUnit,
    ),
    isPremature: draft.isPremature,
    gestationalAgeWeeks: draft.isPremature
      ? parseOptionalInt(draft.gestationalAgeWeeks)
      : null,
    gestationalAgeDays: draft.isPremature
      ? parseOptionalInt(draft.gestationalAgeDays)
      : null,
    notes: draft.notes,
  });
}

interface BirthDetailsFieldsProps {
  prefix: string;
  draft: BirthDetailsDraft;
  onChange: (next: BirthDetailsDraft) => void;
}

export function BirthDetailsFields({
  prefix,
  draft,
  onChange,
}: BirthDetailsFieldsProps) {
  const update = <K extends keyof BirthDetailsDraft>(
    key: K,
    value: BirthDetailsDraft[K],
  ) => onChange({ ...draft, [key]: value });

  return (
    <div className="space-y-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2]/40 p-4 sm:col-span-2">
      <div className="flex items-center gap-2">
        <HeartPulse
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[#E11D48]"
        />
        <div>
          <p className="text-xs font-extrabold text-[#172554]">
            Dados do nascimento (opcional)
          </p>
          <p className="text-[11px] text-[#64748B]">
            Preencha apenas o que tiver na certidão ou alta da maternidade.
            Protegido pela permissão de saúde da família.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`${prefix}-birth-time`}
            className="block text-xs font-bold text-[#172554]"
          >
            Hora do nascimento
          </label>
          <input
            id={`${prefix}-birth-time`}
            type="time"
            value={draft.birthTime}
            onChange={(e) => update("birthTime", e.target.value)}
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-apgar1`}
            className="block text-xs font-bold text-[#172554]"
          >
            Apgar 1º min (0–10)
          </label>
          <input
            id={`${prefix}-apgar1`}
            type="number"
            min={0}
            max={10}
            step={1}
            inputMode="numeric"
            value={draft.apgar1Min}
            onChange={(e) => update("apgar1Min", e.target.value)}
            placeholder="Ex.: 9"
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-apgar5`}
            className="block text-xs font-bold text-[#172554]"
          >
            Apgar 5º min (0–10)
          </label>
          <input
            id={`${prefix}-apgar5`}
            type="number"
            min={0}
            max={10}
            step={1}
            inputMode="numeric"
            value={draft.apgar5Min}
            onChange={(e) => update("apgar5Min", e.target.value)}
            placeholder="Ex.: 10"
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <div className="flex items-center justify-between gap-1">
            <label
              htmlFor={`${prefix}-birth-weight`}
              className="text-xs font-bold text-[#172554]"
            >
              Peso ao nascer
            </label>
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-[10px] font-extrabold">
              {(["g", "kg"] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => update("birthWeightUnit", unit)}
                  className={`cursor-pointer rounded-md px-1.5 py-0.5 ${
                    draft.birthWeightUnit === unit
                      ? "bg-[#7C3AED] text-white"
                      : "text-[#64748B]"
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>
          <input
            id={`${prefix}-birth-weight`}
            type="text"
            inputMode="decimal"
            value={draft.birthWeightInput}
            onChange={(e) => update("birthWeightInput", e.target.value)}
            placeholder={
              draft.birthWeightUnit === "g" ? "Ex.: 3280" : "Ex.: 3,28"
            }
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-birth-length`}
            className="block text-xs font-bold text-[#172554]"
          >
            Comprimento ao nascer (cm)
          </label>
          <input
            id={`${prefix}-birth-length`}
            type="text"
            inputMode="decimal"
            value={draft.birthLengthCm}
            onChange={(e) => update("birthLengthCm", e.target.value)}
            placeholder="Ex.: 49,5"
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-birth-head`}
            className="block text-xs font-bold text-[#172554]"
          >
            Perímetro cefálico (cm)
          </label>
          <input
            id={`${prefix}-birth-head`}
            type="text"
            inputMode="decimal"
            value={draft.birthHeadCircumferenceCm}
            onChange={(e) =>
              update("birthHeadCircumferenceCm", e.target.value)
            }
            placeholder="Ex.: 34,2"
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`${prefix}-delivery-type`}
            className="block text-xs font-bold text-[#172554]"
          >
            Via de parto
          </label>
          <select
            id={`${prefix}-delivery-type`}
            value={draft.deliveryType}
            onChange={(e) =>
              update("deliveryType", e.target.value as DeliveryType | "")
            }
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          >
            <option value="">Selecionar...</option>
            {(Object.keys(DELIVERY_TYPE_LABELS_PT_BR) as DeliveryType[]).map(
              (key) => (
                <option key={key} value={key}>
                  {DELIVERY_TYPE_LABELS_PT_BR[key]}
                </option>
              ),
            )}
          </select>
        </div>

        <div>
          <label
            htmlFor={`${prefix}-discharge-date`}
            className="block text-xs font-bold text-[#172554]"
          >
            Dia da alta hospitalar
          </label>
          <input
            id={`${prefix}-discharge-date`}
            type="date"
            value={draft.hospitalDischargeDate}
            onChange={(e) => update("hospitalDischargeDate", e.target.value)}
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-1">
            <label
              htmlFor={`${prefix}-discharge-weight`}
              className="text-xs font-bold text-[#172554]"
            >
              Peso na alta
            </label>
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-[10px] font-extrabold">
              {(["g", "kg"] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => update("dischargeWeightUnit", unit)}
                  className={`cursor-pointer rounded-md px-1.5 py-0.5 ${
                    draft.dischargeWeightUnit === unit
                      ? "bg-[#7C3AED] text-white"
                      : "text-[#64748B]"
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>
          <input
            id={`${prefix}-discharge-weight`}
            type="text"
            inputMode="decimal"
            value={draft.dischargeWeightInput}
            onChange={(e) => update("dischargeWeightInput", e.target.value)}
            placeholder={
              draft.dischargeWeightUnit === "g" ? "Ex.: 3120" : "Ex.: 3,12"
            }
            className={`mt-1 ${FORM_INPUT_CLASS}`}
          />
        </div>
      </div>

      {/* Prematuridade (informativo, sem correção automática de idade) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#172554]">
          <input
            type="checkbox"
            checked={draft.isPremature}
            onChange={(e) => update("isPremature", e.target.checked)}
            className="h-4 w-4 accent-[#7C3AED]"
          />
          <span>Nascimento prematuro (registrar idade gestacional)</span>
        </label>

        {draft.isPremature && (
          <div className="mt-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={`${prefix}-ga-weeks`}
                  className="block text-[11px] font-bold text-[#172554]"
                >
                  Semanas (20–44)
                </label>
                <input
                  id={`${prefix}-ga-weeks`}
                  type="number"
                  min={20}
                  max={44}
                  step={1}
                  inputMode="numeric"
                  value={draft.gestationalAgeWeeks}
                  onChange={(e) =>
                    update("gestationalAgeWeeks", e.target.value)
                  }
                  placeholder="Ex.: 35"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
              <div>
                <label
                  htmlFor={`${prefix}-ga-days`}
                  className="block text-[11px] font-bold text-[#172554]"
                >
                  Dias (0–6)
                </label>
                <input
                  id={`${prefix}-ga-days`}
                  type="number"
                  min={0}
                  max={6}
                  step={1}
                  inputMode="numeric"
                  value={draft.gestationalAgeDays}
                  onChange={(e) => update("gestationalAgeDays", e.target.value)}
                  placeholder="Ex.: 4"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>
            <p className="text-[11px] text-[#64748B]">
              Registro informativo: os gráficos exibem a idade cronológica e não
              aplicam idade corrigida automaticamente sem orientação do pediatra.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function BirthDetailsSummary({
  details,
}: {
  details?: BabyBirthDetailsRecord | null;
}) {
  if (!details) return null;

  const chips: string[] = [];
  if (details.birth_time) chips.push(`Hora ${details.birth_time.slice(0, 5)}`);
  if (details.apgar_1_min !== null || details.apgar_5_min !== null) {
    chips.push(
      `Apgar ${details.apgar_1_min ?? "–"}/${details.apgar_5_min ?? "–"}`,
    );
  }
  if (details.birth_weight_grams !== null) {
    chips.push(
      `Peso nasc. ${formatWeightPtBr(details.birth_weight_grams / 1000)} (${details.birth_weight_grams} g)`,
    );
  }
  if (details.birth_length_cm !== null) {
    chips.push(`Comp. ${formatCmPtBr(details.birth_length_cm)}`);
  }
  if (details.birth_head_circumference_cm !== null) {
    chips.push(`PC ${formatCmPtBr(details.birth_head_circumference_cm)}`);
  }
  if (details.delivery_type) {
    chips.push(DELIVERY_TYPE_LABELS_PT_BR[details.delivery_type]);
  }
  if (details.hospital_discharge_date) {
    chips.push(
      `Alta ${formatIsoDateBR(details.hospital_discharge_date)}${
        details.discharge_weight_grams !== null
          ? ` (${details.discharge_weight_grams} g)`
          : ""
      }`,
    );
  }
  if (details.is_premature) {
    const ga =
      details.gestational_age_weeks !== null
        ? ` ${details.gestational_age_weeks}s${
            details.gestational_age_days !== null
              ? `+${details.gestational_age_days}d`
              : ""
          }`
        : "";
    chips.push(`Prematuro${ga}`);
  }

  if (chips.length === 0) return null;

  return (
    <div className="mt-2 rounded-2xl border border-[#FECDD3] bg-white/85 px-3 py-2 text-[11px] text-[#475569]">
      <p className="font-extrabold text-[#9F1239]">Dados do nascimento</p>
      <p className="mt-0.5 leading-relaxed">{chips.join(" · ")}</p>
    </div>
  );
}
