import type { HeightMeasurementMethod, WhoReferenceSex } from "@babycare/types";
import { HCFA_BOYS_MS } from "./data/hcfaBoys";
import { HCFA_GIRLS_MS } from "./data/hcfaGirls";
import { LHFA_BOYS_MS } from "./data/lhfaBoys";
import { LHFA_GIRLS_MS } from "./data/lhfaGirls";
import { WFA_BOYS_LMS } from "./data/wfaBoys";
import { WFA_GIRLS_LMS } from "./data/wfaGirls";
import {
  WHO_HEIGHT_METHOD_ADJUSTMENT_CM,
  WHO_MAX_AGE_DAYS,
  WHO_MISSING_SEX_MESSAGE,
  WHO_RECUMBENT_TO_STANDING_DAY,
  type WhoIndicator,
} from "./manifest";

export type WhoZCurveLevel = -3 | -2 | -1 | 0 | 1 | 2 | 3;

export const WHO_Z_CURVE_LEVELS: readonly WhoZCurveLevel[] = [
  -3, -2, -1, 0, 1, 2, 3,
] as const;

export const WHO_INDICATOR_META_PT_BR: Record<
  WhoIndicator,
  {
    title: string;
    shortTitle: string;
    unit: "kg" | "cm";
    whoName: string;
  }
> = {
  weight_for_age: {
    title: "Peso por idade",
    shortTitle: "Peso (kg)",
    unit: "kg",
    whoName: "Weight-for-age",
  },
  length_height_for_age: {
    title: "Comprimento / estatura por idade",
    shortTitle: "Altura (cm)",
    unit: "cm",
    whoName: "Length/height-for-age",
  },
  head_circumference_for_age: {
    title: "Perímetro cefálico por idade",
    shortTitle: "P. cefálico (cm)",
    unit: "cm",
    whoName: "Head circumference-for-age",
  },
};

export interface WhoLmsParams {
  day: number;
  L: number;
  M: number;
  S: number;
}

export type WhoZScoreResult =
  | {
      status: "ok";
      sex: WhoReferenceSex;
      indicator: WhoIndicator;
      ageInDays: number;
      rawValue: number;
      adjustedValue: number;
      methodAdjustmentCm: number;
      lms: WhoLmsParams;
      zScore: number;
      percentile: number;
      referenceLegend: string;
    }
  | {
      status: "unavailable";
      reason:
        | "missing_sex"
        | "missing_age"
        | "age_out_of_range"
        | "invalid_value";
      message: string;
    };

export interface WhoCurvePoint {
  day: number;
  months: number;
  value: number;
}

export interface WhoReferenceCurveSeries {
  level: WhoZCurveLevel;
  label: string;
  points: WhoCurvePoint[];
}

export function getWhoReferenceSexLegendPtBr(sex: WhoReferenceSex): string {
  return sex === "female"
    ? "Referência WHO — meninas"
    : "Referência WHO — meninos";
}

/**
 * Seleciona os parâmetros LMS oficiais WHO 2006 para a combinação exata:
 * sexo de referência + indicador + idade em dias (0 a 1856 = 0 a 60 meses completos).
 *
 * Nunca mistura meninas e meninos, nunca aplica fallback entre sexos e nunca extrapola após 1856 dias.
 */
export function getWhoLmsParams(
  sex: WhoReferenceSex | null | undefined,
  indicator: WhoIndicator,
  ageInDays: number,
): WhoLmsParams | null {
  if (sex !== "female" && sex !== "male") {
    return null;
  }
  if (
    !Number.isInteger(ageInDays) ||
    ageInDays < 0 ||
    ageInDays > WHO_MAX_AGE_DAYS
  ) {
    return null;
  }

  if (indicator === "weight_for_age") {
    const table = sex === "female" ? WFA_GIRLS_LMS : WFA_BOYS_LMS;
    const base = ageInDays * 3;
    const L = table[base];
    const M = table[base + 1];
    const S = table[base + 2];
    if (L === undefined || M === undefined || S === undefined) {
      return null;
    }
    return { day: ageInDays, L, M, S };
  }

  if (indicator === "length_height_for_age") {
    const table = sex === "female" ? LHFA_GIRLS_MS : LHFA_BOYS_MS;
    const base = ageInDays * 2;
    const M = table[base];
    const S = table[base + 1];
    if (M === undefined || S === undefined) {
      return null;
    }
    return { day: ageInDays, L: 1, M, S };
  }

  const table = sex === "female" ? HCFA_GIRLS_MS : HCFA_BOYS_MS;
  const base = ageInDays * 2;
  const M = table[base];
  const S = table[base + 1];
  if (M === undefined || S === undefined) {
    return null;
  }
  return { day: ageInDays, L: 1, M, S };
}

function rawLmsValueAtZ(L: number, M: number, S: number, z: number): number {
  if (Math.abs(L) < 1e-12) {
    return M * Math.exp(S * z);
  }
  return M * Math.pow(1 + L * S * z, 1 / L);
}

/**
 * Calcula o valor correspondente a um z-score na metodologia oficial WHO 2006.
 * Para peso por idade (restricted tail), aplica extrapolação linear oficial para |z| > 3.
 */
export function valueAtWhoZScore(
  lms: WhoLmsParams,
  z: number,
  useRestrictedTail: boolean,
): number {
  if (!useRestrictedTail || Math.abs(z) <= 3) {
    return rawLmsValueAtZ(lms.L, lms.M, lms.S, z);
  }
  if (z > 3) {
    const sd3 = rawLmsValueAtZ(lms.L, lms.M, lms.S, 3);
    const sd2 = rawLmsValueAtZ(lms.L, lms.M, lms.S, 2);
    return sd3 + (z - 3) * (sd3 - sd2);
  }
  const sd3neg = rawLmsValueAtZ(lms.L, lms.M, lms.S, -3);
  const sd2neg = rawLmsValueAtZ(lms.L, lms.M, lms.S, -2);
  return sd3neg + (z + 3) * (sd2neg - sd3neg);
}

/**
 * Calcula o z-score oficial WHO 2006 a partir de (L, M, S) e do valor observado.
 * Para peso por idade, aplica a correção oficial de cauda (restricted tail) quando |z| > 3.
 */
export function zScoreFromWhoLms(
  lms: WhoLmsParams,
  value: number,
  useRestrictedTail: boolean,
): number {
  const { L, M, S } = lms;
  const rawZ =
    Math.abs(L) < 1e-12
      ? Math.log(value / M) / S
      : (Math.pow(value / M, L) - 1) / (L * S);

  if (!useRestrictedTail || Math.abs(rawZ) <= 3) {
    return rawZ;
  }

  if (rawZ > 3) {
    const sd3 = rawLmsValueAtZ(L, M, S, 3);
    const sd2 = rawLmsValueAtZ(L, M, S, 2);
    return 3 + (value - sd3) / (sd3 - sd2);
  }

  const sd3neg = rawLmsValueAtZ(L, M, S, -3);
  const sd2neg = rawLmsValueAtZ(L, M, S, -2);
  return -3 + (value - sd3neg) / (sd2neg - sd3neg);
}

/**
 * Função de distribuição acumulada normal padrão Φ(z), via aproximação de erf
 * (Abramowitz & Stegun 7.1.26, erro máximo < 1,5e-7).
 */
export function standardNormalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

/**
 * Aplica a correção metodológica oficial WHO 2006 (0,7 cm) quando a técnica medida
 * (comprimento deitado vs. altura em pé) difere da referência padrão para a idade:
 * - Até 730 dias (0–24 meses): padrão WHO é comprimento deitado; se medido em pé, soma +0,7 cm.
 * - A partir de 731 dias (24–60 meses): padrão WHO é altura em pé; se medido deitado, subtrai -0,7 cm.
 *
 * Nunca altera o valor bruto salvo no banco.
 */
export function applyWhoHeightMethodAdjustment(
  heightCm: number,
  ageInDays: number,
  method: HeightMeasurementMethod | null | undefined,
): { adjustedCm: number; adjustmentCm: number } {
  if (!method) {
    return { adjustedCm: heightCm, adjustmentCm: 0 };
  }
  if (
    ageInDays < WHO_RECUMBENT_TO_STANDING_DAY &&
    method === "standing_height"
  ) {
    return {
      adjustedCm: Number((heightCm + WHO_HEIGHT_METHOD_ADJUSTMENT_CM).toFixed(2)),
      adjustmentCm: WHO_HEIGHT_METHOD_ADJUSTMENT_CM,
    };
  }
  if (
    ageInDays >= WHO_RECUMBENT_TO_STANDING_DAY &&
    method === "recumbent_length"
  ) {
    return {
      adjustedCm: Number((heightCm - WHO_HEIGHT_METHOD_ADJUSTMENT_CM).toFixed(2)),
      adjustmentCm: -WHO_HEIGHT_METHOD_ADJUSTMENT_CM,
    };
  }
  return { adjustedCm: heightCm, adjustmentCm: 0 };
}

/**
 * Calcula z-score e percentil oficiais WHO 2006 para uma medição individual.
 */
export function calculateWhoZScoreAndPercentile(params: {
  sex: WhoReferenceSex | null | undefined;
  indicator: WhoIndicator;
  ageInDays: number | null | undefined;
  value: number | null | undefined;
  heightMeasurementMethod?: HeightMeasurementMethod | null;
}): WhoZScoreResult {
  const { sex, indicator, ageInDays, value, heightMeasurementMethod } = params;

  if (sex !== "female" && sex !== "male") {
    return {
      status: "unavailable",
      reason: "missing_sex",
      message: WHO_MISSING_SEX_MESSAGE,
    };
  }

  if (ageInDays === null || ageInDays === undefined) {
    return {
      status: "unavailable",
      reason: "missing_age",
      message:
        "Informe a data de nascimento do bebê para calcular a idade exata nas curvas WHO.",
    };
  }

  if (
    !Number.isInteger(ageInDays) ||
    ageInDays < 0 ||
    ageInDays > WHO_MAX_AGE_DAYS
  ) {
    return {
      status: "unavailable",
      reason: "age_out_of_range",
      message:
        "Os padrões WHO disponíveis neste módulo cobrem de 0 a 60 meses completos (0 a 1856 dias) e não extrapolam além dessa faixa.",
    };
  }

  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return {
      status: "unavailable",
      reason: "invalid_value",
      message: "Valor de medição ausente ou inválido para cálculo WHO.",
    };
  }

  const lms = getWhoLmsParams(sex, indicator, ageInDays);
  if (!lms) {
    return {
      status: "unavailable",
      reason: "age_out_of_range",
      message: "Tabela WHO oficial indisponível para a idade informada.",
    };
  }

  const { adjustedCm, adjustmentCm } =
    indicator === "length_height_for_age"
      ? applyWhoHeightMethodAdjustment(value, ageInDays, heightMeasurementMethod)
      : { adjustedCm: value, adjustmentCm: 0 };

  const useRestrictedTail = indicator === "weight_for_age";
  const zScore = zScoreFromWhoLms(lms, adjustedCm, useRestrictedTail);
  const percentile = standardNormalCdf(zScore) * 100;

  return {
    status: "ok",
    sex,
    indicator,
    ageInDays,
    rawValue: value,
    adjustedValue: adjustedCm,
    methodAdjustmentCm: adjustmentCm,
    lms,
    zScore: Number(zScore.toFixed(2)),
    percentile: Number(percentile.toFixed(1)),
    referenceLegend: getWhoReferenceSexLegendPtBr(sex),
  };
}

/**
 * Converte um marco inteiro em meses (0..60) para o dia correspondente na escala WHO 2006 (0..1856).
 * Preserva 0 -> 0, 24 -> 730 (limite de comprimento deitado) e 60 -> 1856 (60 meses completos).
 */
export function whoMonthToDay(month: number): number {
  const clamped = Math.max(0, Math.min(60, Math.round(month)));
  if (clamped === 0) return 0;
  if (clamped === 24) return 730;
  if (clamped === 60) return WHO_MAX_AGE_DAYS;
  return Math.min(WHO_MAX_AGE_DAYS, Math.round(clamped * 30.4375));
}

/**
 * Calcula o intervalo padrão inicial para o gráfico WHO:
 * mês inicial = 0 e mês final = (idade atual em meses completos + 1), limitado entre 1 e 60 meses.
 */
export function calculateDefaultWhoMonthRange(
  birthDateIso: string | null | undefined,
  referenceDate: Date = new Date(),
  timeZone: string = "America/Sao_Paulo",
): { minMonths: number; maxMonths: number } {
  if (!birthDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso)) {
    return { minMonths: 0, maxMonths: 24 };
  }
  const [bY, bM, bD] = birthDateIso.split("-").map(Number);
  if (!bY || !bM || !bD) {
    return { minMonths: 0, maxMonths: 24 };
  }

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(referenceDate);
  const rY = Number(parts.find((p) => p.type === "year")?.value ?? bY);
  const rM = Number(parts.find((p) => p.type === "month")?.value ?? bM);
  const rD = Number(parts.find((p) => p.type === "day")?.value ?? bD);

  let totalMonths = (rY - bY) * 12 + (rM - bM);
  if (rD < bD) {
    totalMonths -= 1;
  }
  const completedMonths = Math.max(0, totalMonths);
  const maxMonths = Math.max(1, Math.min(60, completedMonths + 1));
  return { minMonths: 0, maxMonths };
}

/**
 * Gera os pontos oficiais das 7 curvas de referência (-3, -2, -1, 0, +1, +2, +3)
 * para um sexo, indicador e intervalo de meses (0 a 60) específicos.
 *
 * Preserva os dias exatos 730 e 731 quando o recorte cruza os 24 meses na altura
 * para refletir fielmente a transição metodológica WHO de comprimento deitado para altura em pé.
 */
export function buildWhoReferenceCurveSeries(params: {
  sex: WhoReferenceSex | null | undefined;
  indicator: WhoIndicator;
  minMonths?: number;
  maxMonths: number;
}): WhoReferenceCurveSeries[] {
  const { sex, indicator } = params;
  if (sex !== "female" && sex !== "male") {
    return [];
  }

  const minMonths = Math.max(0, Math.min(59, Math.floor(params.minMonths ?? 0)));
  const maxMonths = Math.max(
    minMonths + 1,
    Math.min(60, Math.ceil(params.maxMonths)),
  );
  const minDay = whoMonthToDay(minMonths);
  const maxDay = whoMonthToDay(maxMonths);
  const spanDays = Math.max(1, maxDay - minDay);
  const step =
    spanDays <= 180 ? 3 : spanDays <= 400 ? 7 : spanDays <= 800 ? 10 : 20;

  const sampleDaysSet = new Set<number>([minDay, maxDay]);
  for (let d = minDay; d <= maxDay; d += step) {
    sampleDaysSet.add(d);
  }
  if (
    indicator === "length_height_for_age" &&
    minDay <= 730 &&
    maxDay >= 731
  ) {
    sampleDaysSet.add(730);
    sampleDaysSet.add(731);
  }
  const sampleDays = [...sampleDaysSet].sort((a, b) => a - b);
  const useRestrictedTail = indicator === "weight_for_age";

  return WHO_Z_CURVE_LEVELS.map((level) => {
    const label = level > 0 ? `+${level}` : `${level}`;
    const points: WhoCurvePoint[] = [];
    for (const day of sampleDays) {
      const lms = getWhoLmsParams(sex, indicator, day);
      if (!lms) continue;
      points.push({
        day,
        months: Number((day / 30.4375).toFixed(2)),
        value: Number(valueAtWhoZScore(lms, level, useRestrictedTail).toFixed(3)),
      });
    }
    return { level, label, points };
  });
}

export function formatWhoZScorePtBr(zScore: number): string {
  const sign = zScore > 0 ? "+" : "";
  return `${sign}${zScore.toFixed(2).replace(".", ",")}`;
}

export function formatWhoPercentilePtBr(percentile: number): string {
  if (percentile < 0.1) return "< 0,1%";
  if (percentile > 99.9) return "> 99,9%";
  return `${percentile.toFixed(1).replace(".", ",")}%`;
}
