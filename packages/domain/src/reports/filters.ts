import type { EventType } from "@babycare/types";
import { DEFAULT_TIMEZONE, getLocalDateKey } from "../index";

export const REPORT_MACRO_CATEGORIES: readonly EventType[] = [
  "sleep",
  "feeding",
  "diaper",
  "bath",
  "medication",
  "activity",
  "health_note",
] as const;

export const REPORT_CATEGORY_LABELS_PT_BR: Record<EventType, string> = {
  sleep: "Sono",
  feeding: "Alimentação",
  diaper: "Fraldas",
  bath: "Banho e higiene",
  medication: "Medicação",
  activity: "Atividades e passeios",
  health_note: "Saúde e observações",
};

export type ReportDatePreset =
  | "today"
  | "last_7_days"
  | "last_30_days"
  | "current_month"
  | "previous_month"
  | "custom";

export const REPORT_DATE_PRESET_LABELS_PT_BR: Record<ReportDatePreset, string> =
  {
    today: "Hoje",
    last_7_days: "Últimos 7 dias",
    last_30_days: "Últimos 30 dias",
    current_month: "Mês atual",
    previous_month: "Mês anterior",
    custom: "Personalizado",
  };

export type ReportGrouping = "day" | "week" | "month";

export const REPORT_GROUPING_LABELS_PT_BR: Record<ReportGrouping, string> = {
  day: "Por dia",
  week: "Por semana",
  month: "Por mês",
};

export interface ReportDateRange {
  startDate: string; // AAAA-MM-DD (inclusivo)
  endDate: string; // AAAA-MM-DD (inclusivo)
}

export interface ReportCategorySelection {
  selectAll: boolean;
  selected: EventType[];
}

export interface ReportFilterValidationResult {
  valid: boolean;
  daysCount: number;
  errorMessage: string | null;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDateParts(isoDate: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const m = ISO_DATE_RE.exec(isoDate);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Conta o número exato de dias-calendário entre startDate e endDate (ambos inclusos).
 * Retorna 0 se o intervalo for inválido ou invertido.
 */
export function countCalendarDaysInclusive(
  startDate: string,
  endDate: string,
): number {
  const s = parseIsoDateParts(startDate);
  const e = parseIsoDateParts(endDate);
  if (!s || !e) return 0;
  const startUtc = Date.UTC(s.year, s.month - 1, s.day);
  const endUtc = Date.UTC(e.year, e.month - 1, e.day);
  if (endUtc < startUtc) return 0;
  return Math.floor((endUtc - startUtc) / 86_400_000) + 1;
}

/**
 * Gera todas as chaves de data civil (AAAA-MM-DD) ordenadas crescentemente entre startDate e endDate (inclusivo).
 */
export function enumerateCalendarDateKeys(
  startDate: string,
  endDate: string,
): string[] {
  const days = countCalendarDaysInclusive(startDate, endDate);
  if (days <= 0) return [];
  const keys: string[] = [];
  for (let i = 0; i < days; i += 1) {
    keys.push(shiftIsoDate(startDate, i));
  }
  return keys;
}

/**
 * Valida o intervalo de datas inclusivo do relatório (início <= fim e limite máximo de 366 dias).
 */
export function validateReportDateRange(
  startDate: string,
  endDate: string,
  maxDays = 366,
): ReportFilterValidationResult {
  const s = parseIsoDateParts(startDate);
  const e = parseIsoDateParts(endDate);
  if (!s || !e) {
    return {
      valid: false,
      daysCount: 0,
      errorMessage: "Informe datas inicial e final válidas.",
    };
  }
  const daysCount = countCalendarDaysInclusive(startDate, endDate);
  if (daysCount <= 0) {
    return {
      valid: false,
      daysCount: 0,
      errorMessage:
        "A data inicial não pode ser posterior à data final. Ajuste o período.",
    };
  }
  if (daysCount > maxDays) {
    return {
      valid: false,
      daysCount,
      errorMessage: `Selecione um período de até ${maxDays} dias por consulta.`,
    };
  }
  return { valid: true, daysCount, errorMessage: null };
}

/**
 * Resolve atalhos de período no fuso horário da família (sem deslocamento por UTC).
 */
export function resolveReportDatePreset(
  preset: Exclude<ReportDatePreset, "custom">,
  timeZone: string = DEFAULT_TIMEZONE,
  referenceDate: Date = new Date(),
): ReportDateRange {
  const todayKey = getLocalDateKey(referenceDate.toISOString(), timeZone);
  const todayParts = parseIsoDateParts(todayKey)!;
  const pad = (n: number) => String(n).padStart(2, "0");

  switch (preset) {
    case "today":
      return { startDate: todayKey, endDate: todayKey };
    case "last_7_days":
      return { startDate: shiftIsoDate(todayKey, -6), endDate: todayKey };
    case "last_30_days":
      return { startDate: shiftIsoDate(todayKey, -29), endDate: todayKey };
    case "current_month": {
      const start = `${todayParts.year}-${pad(todayParts.month)}-01`;
      return { startDate: start, endDate: todayKey };
    }
    case "previous_month": {
      const prevYear =
        todayParts.month === 1 ? todayParts.year - 1 : todayParts.year;
      const prevMonth = todayParts.month === 1 ? 12 : todayParts.month - 1;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      return {
        startDate: `${prevYear}-${pad(prevMonth)}-01`,
        endDate: `${prevYear}-${pad(prevMonth)}-${pad(lastDay)}`,
      };
    }
  }
}

/**
 * Calcula o período anterior imediatamente contíguo com a mesma duração em dias-calendário.
 * Ex.: 02/12 a 08/12 (7 dias) -> 25/11 a 01/12 (7 dias).
 */
export function computePreviousEquivalentPeriod(
  startDate: string,
  endDate: string,
): ReportDateRange | null {
  const days = countCalendarDaysInclusive(startDate, endDate);
  if (days <= 0) return null;
  return {
    startDate: shiftIsoDate(startDate, -days),
    endDate: shiftIsoDate(startDate, -1),
  };
}

/**
 * Cria o estado inicial de seleção de categorias ("Todas" ativo, englobando as 7 macrocategorias).
 */
export function createAllCategoriesSelection(): ReportCategorySelection {
  return {
    selectAll: true,
    selected: [...REPORT_MACRO_CATEGORIES],
  };
}

/**
 * Regra oficial de multisseleção de categorias (RELATORIOS-FILTROS-GRAFICOS-MEDIAS.md):
 * - Marcar "Todas" seleciona todas as 7 macrocategorias e limpa seleções individuais.
 * - Marcar qualquer categoria individual enquanto "Todas" está ativo desmarca "Todas" e seleciona apenas essa categoria.
 * - Com "Todas" desmarcado, permite qualquer combinação (1 a 6 categorias); se o usuário desmarcar a última ou marcar todas as 7, retorna coerentemente para "Todas".
 */
export function toggleReportCategorySelection(
  current: ReportCategorySelection,
  target: "all" | EventType,
): ReportCategorySelection {
  if (target === "all") {
    return createAllCategoriesSelection();
  }

  if (current.selectAll) {
    return {
      selectAll: false,
      selected: [target],
    };
  }

  const exists = current.selected.includes(target);
  const next = exists
    ? current.selected.filter((c) => c !== target)
    : [...current.selected, target];

  if (next.length === 0 || next.length === REPORT_MACRO_CATEGORIES.length) {
    return createAllCategoriesSelection();
  }

  // Mantém ordem canônica das 7 macrocategorias
  const ordered = REPORT_MACRO_CATEGORIES.filter((c) => next.includes(c));
  return {
    selectAll: false,
    selected: [...ordered],
  };
}

/**
 * Retorna a lista efetiva de categorias ativas (sempre pelo menos 1; todas as 7 quando selectAll === true).
 */
export function getEffectiveSelectedCategories(
  selection: ReportCategorySelection,
): EventType[] {
  if (selection.selectAll || selection.selected.length === 0) {
    return [...REPORT_MACRO_CATEGORIES];
  }
  return [...selection.selected];
}
