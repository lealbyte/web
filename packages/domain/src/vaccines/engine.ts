import type {
  BabyVaccineRecord,
  VaccineDoseCode,
  VaccineScheduleSource,
} from "@babycare/types";
import { getVaccineCatalogItem, type VaccineCatalogItem } from "./catalog";
import {
  VACCINE_SCHEDULE_METADATA,
  type VaccineScheduleMetadata,
} from "./manifest";
import { getRulesForSchedule, type VaccineDoseRule } from "./schedules";

export type VaccineSlotStatus =
  | "applied"
  | "in_window"
  | "upcoming"
  | "pending"
  | "overdue_review"
  | "needs_review"
  | "not_in_schedule";

export const VACCINE_SLOT_STATUS_LABELS_PT_BR: Record<
  VaccineSlotStatus,
  string
> = {
  applied: "Aplicada",
  in_window: "No período",
  upcoming: "Próxima",
  pending: "Pendente",
  overdue_review: "Data recomendada passou — conferir atualização do esquema",
  needs_review: "Revisão necessária",
  not_in_schedule: "Não prevista neste calendário",
};

export interface EvaluatedVaccineSlot {
  rule: VaccineDoseRule;
  catalogItem: VaccineCatalogItem | null;
  status: VaccineSlotStatus;
  statusLabel: string;
  recommendedDateIso: string | null;
  windowEndDateIso: string | null;
  appliedRecord: BabyVaccineRecord | null;
  reviewMessages: string[];
}

export interface EvaluatedVaccinePhase {
  phaseOrder: number;
  phaseLabel: string;
  slots: EvaluatedVaccineSlot[];
}

export interface VaccinationScheduleSummary {
  applied: number;
  inWindow: number;
  upcoming: number;
  pending: number;
  overdueReview: number;
  needsReview: number;
  totalRoutine: number;
}

export interface EvaluatedVaccinationPlan {
  metadata: VaccineScheduleMetadata;
  birthDate: string | null;
  childAgeInDays: number | null;
  phases: EvaluatedVaccinePhase[];
  slots: EvaluatedVaccineSlot[];
  summary: VaccinationScheduleSummary;
  nextExpectedSlot: EvaluatedVaccineSlot | null;
  /**
   * Registros aplicados que não casaram diretamente com um slot do calendário ativo
   * (ex.: vacina de outro calendário, dose extra/anual, ou registro antigo em texto livre).
   */
  unmatchedRecords: BabyVaccineRecord[];
  /**
   * Verdadeiro quando a criança tem idade >= 4 meses mas apresenta histórico ausente ou incompleto.
   */
  hasIncompleteHistory: boolean;
}

function parseIsoDateUtc(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDateIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysToIsoDate(iso: string, days: number): string | null {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return null;
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDateIso(dt);
}

export function addMonthsToIsoDate(iso: string, months: number): string | null {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return null;
  const origDay = dt.getUTCDate();
  dt.setUTCMonth(dt.getUTCMonth() + months, 1);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0),
  ).getUTCDate();
  dt.setUTCDate(Math.min(origDay, lastDayOfTargetMonth));
  return formatUtcDateIso(dt);
}

function diffDaysIso(startIso: string, endIso: string): number | null {
  const a = parseIsoDateUtc(startIso);
  const b = parseIsoDateUtc(endIso);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

function todayIsoInTimeZone(referenceDate: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function doseCodeMatchesRule(
  recordDose: VaccineDoseCode | null | undefined,
  ruleDose: VaccineDoseCode,
): boolean {
  if (!recordDose) return false;
  if (recordDose === ruleDose) return true;
  // Febre amarela 4 anos pode ser lançada como dose_2 (SBIm) ou booster_1 (PNI)
  if (
    (recordDose === "dose_2" && ruleDose === "booster_1") ||
    (recordDose === "booster_1" && ruleDose === "dose_2")
  ) {
    return true;
  }
  // Hepatite A dose única (PNI) ou 1ª dose (SBIm)
  if (
    (recordDose === "unique" && ruleDose === "dose_1") ||
    (recordDose === "dose_1" && ruleDose === "unique")
  ) {
    return true;
  }
  return false;
}

/**
 * Detecta possível duplicidade antes de gravar nova aplicação (mesma vacina, dose e data próxima <= 7 dias).
 * Não bloqueia o registro histórico, mas alerta para revisão.
 */
export function detectPotentialDuplicateVaccineRecord(params: {
  vaccineCode: string | null | undefined;
  vaccineName: string;
  doseCode: VaccineDoseCode | null | undefined;
  administeredOn: string;
  existingRecords: readonly BabyVaccineRecord[];
  ignoreRecordId?: string;
}): BabyVaccineRecord | null {
  const targetName = params.vaccineName.trim().toLowerCase();
  for (const rec of params.existingRecords) {
    if (rec.deleted_at) continue;
    if (params.ignoreRecordId && rec.id === params.ignoreRecordId) continue;

    const sameVaccine =
      (params.vaccineCode &&
        rec.vaccine_code &&
        rec.vaccine_code === params.vaccineCode) ||
      rec.vaccine_name.trim().toLowerCase() === targetName;
    if (!sameVaccine) continue;

    const gap = diffDaysIso(rec.administered_on, params.administeredOn);
    const closeDate = gap !== null && Math.abs(gap) <= 7;
    const sameDose =
      Boolean(params.doseCode && rec.dose_code && params.doseCode === rec.dose_code);

    if (closeDate || (sameDose && rec.administered_on === params.administeredOn)) {
      return rec;
    }
  }
  return null;
}

/**
 * Verifica possíveis conflitos de idade mínima/máxima ou intervalo mínimo oficial.
 * Nunca diagnostica nem bloqueia o histórico — devolve mensagens claras para revisão.
 */
export function checkVaccineEntryConflicts(params: {
  birthDate: string | null | undefined;
  vaccineCode: string | null | undefined;
  doseCode: VaccineDoseCode | null | undefined;
  administeredOn: string;
  scheduleSource: VaccineScheduleSource;
  existingRecords: readonly BabyVaccineRecord[];
}): string[] {
  const warnings: string[] = [];
  if (!params.birthDate || !params.vaccineCode || !params.doseCode) {
    return warnings;
  }

  const ageAtDoseDays = diffDaysIso(params.birthDate, params.administeredOn);
  if (ageAtDoseDays === null) return warnings;

  if (ageAtDoseDays < 0) {
    warnings.push(
      "A data da aplicação é anterior à data de nascimento cadastrada para a criança. Confira a data antes de confirmar.",
    );
    return warnings;
  }

  const rules = getRulesForSchedule(params.scheduleSource);
  const matchingRule = rules.find(
    (r) =>
      r.acceptedVaccineCodes.includes(params.vaccineCode!) &&
      doseCodeMatchesRule(params.doseCode, r.doseCode),
  );

  if (!matchingRule) {
    return warnings;
  }

  if (ageAtDoseDays < matchingRule.minAgeDays) {
    warnings.push(
      `Aplicação registrada abaixo da idade mínima usual deste calendário (${matchingRule.minAgeDays} dias). Recomendada revisão com o pediatra ou sala de vacina.`,
    );
  }

  if (
    matchingRule.maxAgeDays !== undefined &&
    ageAtDoseDays > matchingRule.maxAgeDays
  ) {
    warnings.push(
      `Aplicação registrada após a idade máxima normativa usual desta dose (${matchingRule.maxAgeDays} dias). Conferir orientação profissional.`,
    );
  }

  if (matchingRule.previousRuleId && matchingRule.minIntervalDays) {
    const prevRule = rules.find((r) => r.id === matchingRule.previousRuleId);
    if (prevRule) {
      const prevRec = params.existingRecords.find(
        (rec) =>
          !rec.deleted_at &&
          rec.vaccine_code &&
          prevRule.acceptedVaccineCodes.includes(rec.vaccine_code) &&
          doseCodeMatchesRule(rec.dose_code, prevRule.doseCode),
      );
      if (prevRec) {
        const interval = diffDaysIso(
          prevRec.administered_on,
          params.administeredOn,
        );
        if (interval !== null && interval >= 0 && interval < matchingRule.minIntervalDays) {
          warnings.push(
            `Intervalo de ${interval} dias em relação à dose anterior é inferior ao intervalo mínimo oficial (${matchingRule.minIntervalDays} dias). Marcado para revisão.`,
          );
        }
      }
    }
  }

  return warnings;
}

/**
 * Sugere a próxima dose esperada para uma vacina escolhida no formulário guiado,
 * considerando o calendário ativo e o histórico já aplicado.
 */
export function suggestNextDoseForVaccine(params: {
  vaccineCode: string | null | undefined;
  scheduleSource: VaccineScheduleSource;
  existingRecords: readonly BabyVaccineRecord[];
}): {
  suggestedDoseCode: VaccineDoseCode;
  suggestedRule: VaccineDoseRule | null;
  availableDoseCodes: VaccineDoseCode[];
} {
  const catalogItem = getVaccineCatalogItem(params.vaccineCode);
  const availableDoseCodes: VaccineDoseCode[] = catalogItem
    ? [...catalogItem.allowedDoses]
    : [
        "unique",
        "dose_1",
        "dose_2",
        "dose_3",
        "booster_1",
        "booster_2",
        "annual",
        "additional_other",
      ];

  if (!params.vaccineCode) {
    return {
      suggestedDoseCode: "dose_1",
      suggestedRule: null,
      availableDoseCodes,
    };
  }

  const rules = getRulesForSchedule(params.scheduleSource).filter((r) =>
    r.acceptedVaccineCodes.includes(params.vaccineCode!),
  );

  for (const rule of rules) {
    const alreadyApplied = params.existingRecords.some(
      (rec) =>
        !rec.deleted_at &&
        rec.vaccine_code &&
        rule.acceptedVaccineCodes.includes(rec.vaccine_code) &&
        doseCodeMatchesRule(rec.dose_code, rule.doseCode),
    );
    if (!alreadyApplied) {
      return {
        suggestedDoseCode: rule.doseCode,
        suggestedRule: rule,
        availableDoseCodes,
      };
    }
  }

  return {
    suggestedDoseCode: availableDoseCodes[0] ?? "additional_other",
    suggestedRule: rules[rules.length - 1] ?? null,
    availableDoseCodes,
  };
}

/**
 * Avalia o calendário vacinal completo da criança a partir da data de nascimento
 * e das aplicações confirmadas no histórico, mantendo PNI e SBIm 100% separados.
 */
export function evaluateBabyVaccinationSchedule(params: {
  birthDate: string | null | undefined;
  scheduleSource: VaccineScheduleSource;
  records: readonly BabyVaccineRecord[];
  referenceDate?: Date;
  timeZone?: string;
}): EvaluatedVaccinationPlan {
  const {
    birthDate,
    scheduleSource,
    records,
    referenceDate = new Date(),
    timeZone = "America/Sao_Paulo",
  } = params;

  const metadata = VACCINE_SCHEDULE_METADATA[scheduleSource];
  const rules = getRulesForSchedule(scheduleSource);
  const activeRecords = records
    .filter((r) => !r.deleted_at)
    .sort((a, b) => a.administered_on.localeCompare(b.administered_on));

  const todayIso = todayIsoInTimeZone(referenceDate, timeZone);
  const childAgeInDays = birthDate ? diffDaysIso(birthDate, todayIso) : null;

  const matchedRecordIds = new Set<string>();
  const recordByRuleId = new Map<string, BabyVaccineRecord>();

  // 1ª passagem: associa registros confirmados aos slots correspondentes
  for (const rule of rules) {
    const match = activeRecords.find(
      (rec) =>
        rec.vaccine_code &&
        rule.acceptedVaccineCodes.includes(rec.vaccine_code) &&
        doseCodeMatchesRule(rec.dose_code, rule.doseCode),
    );
    if (match) {
      matchedRecordIds.add(match.id);
      recordByRuleId.set(rule.id, match);
    }
  }

  // 2ª passagem: calcula datas previstas, status e mensagens de revisão
  const slots: EvaluatedVaccineSlot[] = rules.map((rule) => {
    const catalogItem = getVaccineCatalogItem(rule.vaccineCode);
    const appliedRecord = recordByRuleId.get(rule.id) ?? null;

    const recommendedDateIso = birthDate
      ? rule.recommendedAgeMonths === 0
        ? birthDate
        : addMonthsToIsoDate(birthDate, rule.recommendedAgeMonths)
      : null;

    const windowEndDateIso = birthDate
      ? addMonthsToIsoDate(birthDate, rule.recommendedWindowEndMonths)
      : null;

    const reviewMessages: string[] = [];

    if (appliedRecord) {
      if (appliedRecord.needs_review) {
        reviewMessages.push(
          appliedRecord.review_reason ||
            "Registro marcado manualmente para revisão profissional.",
        );
      }
      if (birthDate) {
        const ageAtDose = diffDaysIso(birthDate, appliedRecord.administered_on);
        if (ageAtDose !== null && ageAtDose < rule.minAgeDays) {
          reviewMessages.push(
            `Aplicada antes da idade mínima usual (${rule.minAgeDays} dias). Conferir validade da dose com profissional.`,
          );
        }
        if (
          ageAtDose !== null &&
          rule.maxAgeDays !== undefined &&
          ageAtDose > rule.maxAgeDays
        ) {
          reviewMessages.push(
            `Aplicada após a janela máxima usual (${rule.maxAgeDays} dias). Conferir esquema com profissional.`,
          );
        }
      }
      if (rule.previousRuleId && rule.minIntervalDays) {
        const prevRec = recordByRuleId.get(rule.previousRuleId);
        if (prevRec) {
          const interval = diffDaysIso(
            prevRec.administered_on,
            appliedRecord.administered_on,
          );
          if (interval !== null && interval < rule.minIntervalDays) {
            reviewMessages.push(
              `Intervalo (${interval}d) menor que o mínimo oficial (${rule.minIntervalDays}d) desde a dose anterior.`,
            );
          }
        }
      }

      const status: VaccineSlotStatus =
        reviewMessages.length > 0 ? "needs_review" : "applied";
      return {
        rule,
        catalogItem,
        status,
        statusLabel: VACCINE_SLOT_STATUS_LABELS_PT_BR[status],
        recommendedDateIso,
        windowEndDateIso,
        appliedRecord,
        reviewMessages,
      };
    }

    // Slot ainda NÃO aplicado
    if (!birthDate || childAgeInDays === null || childAgeInDays < 0 || !recommendedDateIso) {
      return {
        rule,
        catalogItem,
        status: "pending",
        statusLabel: VACCINE_SLOT_STATUS_LABELS_PT_BR.pending,
        recommendedDateIso,
        windowEndDateIso,
        appliedRecord: null,
        reviewMessages,
      };
    }

    // Doses condicionais (ex.: Nirsevimabe VSR, 3ª dose Rotavírus RV5) nunca viram "em atraso" automaticamente
    if (rule.isConditional) {
      const daysUntil = diffDaysIso(todayIso, recommendedDateIso) ?? 0;
      const status: VaccineSlotStatus =
        daysUntil <= 0 && (!windowEndDateIso || (diffDaysIso(todayIso, windowEndDateIso) ?? 0) >= 0)
          ? "in_window"
          : daysUntil > 0 && daysUntil <= 45
            ? "upcoming"
            : "pending";
      return {
        rule,
        catalogItem,
        status,
        statusLabel:
          status === "in_window"
            ? "Avaliar com pediatra (no período)"
            : status === "upcoming"
              ? "Opcional / avaliar em breve"
              : "Condicional (avaliar com pediatra)",
        recommendedDateIso,
        windowEndDateIso,
        appliedRecord: null,
        reviewMessages,
      };
    }

    const daysUntilRecommended = diffDaysIso(todayIso, recommendedDateIso) ?? 0;
    const daysUntilWindowEnd = windowEndDateIso
      ? (diffDaysIso(todayIso, windowEndDateIso) ?? 0)
      : 0;

    let status: VaccineSlotStatus;
    if (daysUntilWindowEnd < 0) {
      status = "overdue_review";
    } else if (daysUntilRecommended <= 0) {
      status = "in_window";
    } else if (daysUntilRecommended <= 45) {
      status = "upcoming";
    } else {
      status = "pending";
    }

    return {
      rule,
      catalogItem,
      status,
      statusLabel: VACCINE_SLOT_STATUS_LABELS_PT_BR[status],
      recommendedDateIso,
      windowEndDateIso,
      appliedRecord: null,
      reviewMessages,
    };
  });

  // Agrupamento por fase/idade
  const phaseMap = new Map<string, EvaluatedVaccinePhase>();
  for (const slot of slots) {
    const key = `${slot.rule.phaseOrder}:${slot.rule.phaseLabel}`;
    const existing = phaseMap.get(key);
    if (existing) {
      existing.slots.push(slot);
    } else {
      phaseMap.set(key, {
        phaseOrder: slot.rule.phaseOrder,
        phaseLabel: slot.rule.phaseLabel,
        slots: [slot],
      });
    }
  }
  const phases = [...phaseMap.values()].sort(
    (a, b) => a.phaseOrder - b.phaseOrder,
  );

  const summary: VaccinationScheduleSummary = {
    applied: 0,
    inWindow: 0,
    upcoming: 0,
    pending: 0,
    overdueReview: 0,
    needsReview: 0,
    totalRoutine: 0,
  };

  for (const slot of slots) {
    if (!slot.rule.isConditional) {
      summary.totalRoutine += 1;
    }
    if (slot.status === "applied") summary.applied += 1;
    else if (slot.status === "needs_review") summary.needsReview += 1;
    else if (slot.rule.isConditional) continue;
    else if (slot.status === "in_window") summary.inWindow += 1;
    else if (slot.status === "upcoming") summary.upcoming += 1;
    else if (slot.status === "overdue_review") summary.overdueReview += 1;
    else if (slot.status === "pending") summary.pending += 1;
  }

  // Próxima dose prevista: prioriza "No período", depois "Próxima", depois "Pendente" mais próxima
  const nextExpectedSlot =
    slots.find((s) => !s.rule.isConditional && s.status === "in_window") ??
    slots.find((s) => !s.rule.isConditional && s.status === "upcoming") ??
    slots.find((s) => !s.rule.isConditional && s.status === "pending") ??
    slots.find((s) => !s.rule.isConditional && s.status === "overdue_review") ??
    null;

  const unmatchedRecords = activeRecords.filter(
    (rec) => !matchedRecordIds.has(rec.id),
  );

  // Histórico incompleto: criança >= 4 meses com doses antigas em atraso sem registros ou registros posteriores sem anteriores
  const hasIncompleteHistory =
    childAgeInDays !== null &&
    childAgeInDays >= 120 &&
    (activeRecords.length === 0 ||
      (summary.overdueReview >= 3 && summary.applied <= 1));

  return {
    metadata,
    birthDate: birthDate ?? null,
    childAgeInDays,
    phases,
    slots,
    summary,
    nextExpectedSlot,
    unmatchedRecords,
    hasIncompleteHistory,
  };
}
