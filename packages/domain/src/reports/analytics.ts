import {
  FEEDING_UNIT_LABELS_PT_BR,
  type EventType,
  type FeedingUnit,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  DEFAULT_TIMEZONE,
  calculateCompletedSleepSeconds,
  formatDateTimeBR,
  formatIsoDateBR,
  formatTimeBR,
  getLocalDateKey,
  localDateTimeToUtcIso,
} from "../index";
import {
  REPORT_CATEGORY_LABELS_PT_BR,
  REPORT_MACRO_CATEGORIES,
  computePreviousEquivalentPeriod,
  countCalendarDaysInclusive,
  enumerateCalendarDateKeys,
  shiftIsoDate,
  type ReportGrouping,
} from "./filters";

export interface CategoryTotalRow {
  category: EventType;
  label: string;
  count: number;
  dailyAverage: number;
  daysWithRecords: number;
}

export interface SubtypeBreakdownRow {
  key: string;
  label: string;
  count: number;
  dailyAverage: number;
  totalDurationSeconds?: number;
}

export interface DiaperAnalytics {
  totalChanges: number;
  totalPerDay: number;
  dirtyCount: number;
  dirtyPerDay: number;
  wetCount: number;
  wetPerDay: number;
  bothCount: number;
  bothPerDay: number;
  dryChangeCount: number;
  dryChangePerDay: number;
  rashObservedCount: number;
  daysWithRecords: number;
  daysWithoutRecords: number;
}

export interface LiquidFeedingBreakdown {
  count: number;
  countPerDay: number;
  volumeRecordsCount: number;
  totalMl: number;
  avgMlPerDay: number;
}

export interface FeedingAnalytics {
  totalEvents: number;
  totalEventsPerDay: number;
  daysWithRecords: number;
  bottleFormula: LiquidFeedingBreakdown;
  bottleBreastmilk: LiquidFeedingBreakdown;
  water: LiquidFeedingBreakdown;
  breast: {
    count: number;
    countPerDay: number;
    timedSessionsCount: number;
    totalDurationSeconds: number;
    avgDurationPerSessionSeconds: number | null;
    avgMinutesPerDay: number;
  };
  solidsAndFruits: {
    count: number;
    countPerDay: number;
    fruitCount: number;
    pureeCount: number;
    solidMealCount: number;
    totalsByUnit: Partial<Record<FeedingUnit, number>>;
  };
  other: {
    count: number;
    countPerDay: number;
    totalsByUnit: Partial<Record<FeedingUnit, number>>;
  };
  /**
   * Totais estritamente separados por unidade (nunca soma ml com g, oz, porções ou minutos).
   */
  totalsByUnit: Array<{
    unit: FeedingUnit;
    unitLabel: string;
    total: number;
    dailyAverage: number;
    recordsCount: number;
  }>;
}

export interface SleepAnalytics {
  totalEventsInPeriod: number;
  completedSessionsCount: number;
  completedSessionsPerDay: number;
  inProgressCount: number;
  /**
   * Duração total alocada aos dias-calendário dentro do intervalo selecionado (rateando sessões de meia-noite).
   */
  totalAllocatedSeconds: number;
  avgHoursPerDay: number;
  avgSecondsPerDay: number;
  avgSessionSeconds: number | null;
  napCount: number;
  napSeconds: number;
  nightCount: number;
  nightSeconds: number;
  midnightCrossingCount: number;
  daysWithSleep: number;
}

export interface BathAnalytics {
  totalCount: number;
  dailyAverage: number;
  bySubtype: SubtypeBreakdownRow[];
}

export interface MedicationItemBreakdown {
  name: string;
  count: number;
  dailyAverage: number;
  recordedDoses: string[];
}

export interface MedicationAnalytics {
  totalCount: number;
  dailyAverage: number;
  byMedication: MedicationItemBreakdown[];
}

export interface ActivityAnalytics {
  totalCount: number;
  dailyAverage: number;
  timedCount: number;
  totalDurationSeconds: number;
  avgDurationSeconds: number | null;
  bySubtype: SubtypeBreakdownRow[];
}

export interface TemperatureReadingPoint {
  eventId: string;
  occurredAt: string;
  dateKey: string;
  dateBr: string;
  timeBr: string;
  dateTimeBr: string;
  valueCelsius: number;
  notes: string | null;
  authorName: string;
}

export interface HealthNoteAnalytics {
  totalCount: number;
  dailyAverage: number;
  byMood: SubtypeBreakdownRow[];
  bySymptom: SubtypeBreakdownRow[];
  temperaturePoints: TemperatureReadingPoint[];
  temperatureSummary: {
    count: number;
    minCelsius: number;
    maxCelsius: number;
    avgCelsius: number;
  } | null;
}

export interface ReportSeriesBucket {
  key: string;
  shortLabel: string;
  fullLabel: string;
  dateKeys: string[];
  hasAnyRecord: boolean;
  totalEvents: number;
  countsByCategory: Record<EventType, number>;
  sleepMinutes: number;
  sleepHours: number;
  formulaMl: number;
  breastmilkMl: number;
  waterMl: number;
  diaperTotal: number;
  diaperWet: number;
  diaperDirty: number;
  diaperBoth: number;
  diaperDry: number;
  feedingCount: number;
  bathCount: number;
  medicationCount: number;
  activityCount: number;
  healthNoteCount: number;
}

export interface ReportAnalyticsResult {
  startDate: string;
  endDate: string;
  startDateBr: string;
  endDateBr: string;
  timeZone: string;
  grouping: ReportGrouping;
  calendarDaysCount: number;
  daysWithAnyRecord: number;
  daysWithoutAnyRecord: number;
  selectedCategories: EventType[];
  totalEvents: number;
  totalEventsPerDay: number;
  filteredEvents: TimelineEventRecord[];
  categoryTotals: CategoryTotalRow[];
  series: ReportSeriesBucket[];
  sleep: SleepAnalytics;
  feeding: FeedingAnalytics;
  diaper: DiaperAnalytics;
  bath: BathAnalytics;
  medication: MedicationAnalytics;
  activity: ActivityAnalytics;
  health: HealthNoteAnalytics;
  accessibleSummary: string;
}

export interface MetricDelta {
  current: number;
  previous: number;
  absoluteDelta: number;
  percentDelta: number | null;
}

export interface PeriodComparisonSummary {
  currentRangeLabel: string;
  previousRangeLabel: string;
  previousReport: ReportAnalyticsResult;
  totalEvents: MetricDelta;
  sleepHoursPerDay: MetricDelta;
  formulaMlPerDay: MetricDelta;
  diaperChangesPerDay: MetricDelta;
  byCategory: Array<{
    category: EventType;
    label: string;
    total: MetricDelta;
    dailyAverage: MetricDelta;
  }>;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function addUnitTotal(
  map: Partial<Record<FeedingUnit, number>>,
  unit: FeedingUnit | null | undefined,
  amount: number | null | undefined,
) {
  if (!unit || amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return;
  }
  map[unit] = round2((map[unit] ?? 0) + amount);
}

/**
 * Rateia uma sessão de sono concluída por dia civil no fuso da família.
 * Preserva a sessão original intacta e retorna segundos exatos em cada data local (`AAAA-MM-DD`).
 */
export function allocateSleepSecondsByLocalDate(params: {
  startedAt: string;
  endedAt: string | null | undefined;
  timeZone?: string;
}): Array<{ dateKey: string; seconds: number }> {
  const timeZone = params.timeZone ?? DEFAULT_TIMEZONE;
  const totalSeconds = calculateCompletedSleepSeconds({
    startedAt: params.startedAt,
    endedAt: params.endedAt,
  });
  if (totalSeconds === null || totalSeconds <= 0 || !params.endedAt) {
    return [];
  }

  const startMs = Date.parse(params.startedAt);
  const endMs = Date.parse(params.endedAt);
  const startDateKey = getLocalDateKey(params.startedAt, timeZone);
  const endDateKey = getLocalDateKey(params.endedAt, timeZone);

  if (startDateKey === endDateKey) {
    return [{ dateKey: startDateKey, seconds: totalSeconds }];
  }

  const segments: Array<{ dateKey: string; seconds: number }> = [];
  let cursorDateKey = startDateKey;
  let guard = 0;

  while (cursorDateKey <= endDateKey && guard < 14) {
    const nextDateKey = shiftIsoDate(cursorDateKey, 1);
    const dayStartMs = Date.parse(
      localDateTimeToUtcIso(`${cursorDateKey}T00:00:00`, timeZone),
    );
    const dayEndMs = Date.parse(
      localDateTimeToUtcIso(`${nextDateKey}T00:00:00`, timeZone),
    );

    const overlapStart = Math.max(startMs, dayStartMs);
    const overlapEnd = Math.min(endMs, dayEndMs);
    if (overlapEnd > overlapStart) {
      segments.push({
        dateKey: cursorDateKey,
        seconds: Math.round((overlapEnd - overlapStart) / 1000),
      });
    }
    cursorDateKey = nextDateKey;
    guard += 1;
  }

  return segments;
}

function getMondayOfWeekIso(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const dow = dt.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return shiftIsoDate(dateKey, diffToMonday);
}

const MONTH_ABBR_PT_BR = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

function buildEmptyCounts(): Record<EventType, number> {
  return {
    sleep: 0,
    feeding: 0,
    diaper: 0,
    bath: 0,
    medication: 0,
    activity: 0,
    health_note: 0,
  };
}

function buildDelta(current: number, previous: number): MetricDelta {
  const absoluteDelta = round2(current - previous);
  const percentDelta =
    previous > 0 ? round1(((current - previous) / previous) * 100) : null;
  return {
    current: round2(current),
    previous: round2(previous),
    absoluteDelta,
    percentDelta,
  };
}

function makeLiquidStats(
  events: TimelineEventRecord[],
  calendarDaysCount: number,
): LiquidFeedingBreakdown {
  let totalMl = 0;
  let volumeRecordsCount = 0;
  for (const ev of events) {
    const amt = ev.feeding?.amount;
    if (
      ev.feeding?.unit === "ml" &&
      amt !== null &&
      amt !== undefined &&
      Number.isFinite(amt) &&
      amt > 0
    ) {
      totalMl = round2(totalMl + amt);
      volumeRecordsCount += 1;
    }
  }
  return {
    count: events.length,
    countPerDay: calendarDaysCount > 0 ? round2(events.length / calendarDaysCount) : 0,
    volumeRecordsCount,
    totalMl,
    avgMlPerDay: calendarDaysCount > 0 ? round2(totalMl / calendarDaysCount) : 0,
  };
}

/**
 * Motor analítico puro dos relatórios do BabyCare (RELATORIOS-FILTROS-GRAFICOS-MEDIAS.md).
 * - Filtra estritamente no intervalo inclusivo [startDate, endDate] no fuso da família e nas categorias ativas.
 * - Rateia sono atravessando meia-noite entre dias civis sem alterar a sessão original.
 * - Nunca mistura unidades incompatíveis, nunca converte null em 0, nunca trata dia sem registro como fralda seca.
 */
export function buildReportAnalytics(params: {
  events: readonly TimelineEventRecord[];
  startDate: string;
  endDate: string;
  selectedCategories: readonly EventType[];
  grouping: ReportGrouping;
  timeZone?: string;
}): ReportAnalyticsResult {
  const timeZone = params.timeZone ?? DEFAULT_TIMEZONE;
  const dateKeys = enumerateCalendarDateKeys(params.startDate, params.endDate);
  const calendarDaysCount = dateKeys.length;
  const dateKeySet = new Set(dateKeys);

  const selectedCategories: EventType[] =
    params.selectedCategories.length > 0
      ? REPORT_MACRO_CATEGORIES.filter((c) =>
          params.selectedCategories.includes(c),
        )
      : [...REPORT_MACRO_CATEGORIES];
  const selectedSet = new Set<EventType>(selectedCategories);

  // Eventos cujo instante de ocorrência está dentro do período e das categorias selecionadas
  const filteredEvents = params.events
    .filter((ev) => {
      if (!selectedSet.has(ev.event_type)) return false;
      const localKey = getLocalDateKey(ev.occurred_at, timeZone);
      return dateKeySet.has(localKey);
    })
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));

  // Alocação diária de sono concluído (considerando também sessões iniciadas no dia anterior que cruzaram meia-noite!)
  const sleepSecondsByDate = new Map<string, number>();
  let sleepMidnightCrossingCount = 0;
  let napSecondsAllocated = 0;
  let nightSecondsAllocated = 0;
  const sleepDaysWithRecords = new Set<string>();

  if (selectedSet.has("sleep")) {
    for (const ev of params.events) {
      if (ev.event_type !== "sleep" || !ev.ended_at) continue;
      const segments = allocateSleepSecondsByLocalDate({
        startedAt: ev.occurred_at,
        endedAt: ev.ended_at,
        timeZone,
      });
      if (segments.length === 0) continue;

      let touchedRange = false;
      const isNight = ev.sleep?.sleep_type === "night";
      for (const seg of segments) {
        if (!dateKeySet.has(seg.dateKey)) continue;
        touchedRange = true;
        sleepSecondsByDate.set(
          seg.dateKey,
          (sleepSecondsByDate.get(seg.dateKey) ?? 0) + seg.seconds,
        );
        sleepDaysWithRecords.add(seg.dateKey);
        if (isNight) {
          nightSecondsAllocated += seg.seconds;
        } else {
          napSecondsAllocated += seg.seconds;
        }
      }
      if (touchedRange && segments.length > 1) {
        sleepMidnightCrossingCount += 1;
      }
    }
  }

  // Contagens por categoria e dias com registro
  const countsByCategory = buildEmptyCounts();
  const daysWithCategory = new Map<EventType, Set<string>>();
  for (const cat of REPORT_MACRO_CATEGORIES) {
    daysWithCategory.set(cat, new Set<string>());
  }
  const daysWithAnyRecordSet = new Set<string>();

  // Acumuladores diários (base para agrupamento dia / semana / mês)
  const dayDataMap = new Map<
    string,
    {
      totalEvents: number;
      countsByCategory: Record<EventType, number>;
      sleepSeconds: number;
      formulaMl: number;
      breastmilkMl: number;
      waterMl: number;
      diaperTotal: number;
      diaperWet: number;
      diaperDirty: number;
      diaperBoth: number;
      diaperDry: number;
    }
  >();

  for (const dk of dateKeys) {
    const sleepSec = sleepSecondsByDate.get(dk) ?? 0;
    if (sleepSec > 0) {
      daysWithAnyRecordSet.add(dk);
    }
    dayDataMap.set(dk, {
      totalEvents: 0,
      countsByCategory: buildEmptyCounts(),
      sleepSeconds: sleepSec,
      formulaMl: 0,
      breastmilkMl: 0,
      waterMl: 0,
      diaperTotal: 0,
      diaperWet: 0,
      diaperDirty: 0,
      diaperBoth: 0,
      diaperDry: 0,
    });
  }

  for (const ev of filteredEvents) {
    const dk = getLocalDateKey(ev.occurred_at, timeZone);
    const day = dayDataMap.get(dk);
    if (!day) continue;

    countsByCategory[ev.event_type] += 1;
    daysWithCategory.get(ev.event_type)?.add(dk);
    daysWithAnyRecordSet.add(dk);

    day.totalEvents += 1;
    day.countsByCategory[ev.event_type] += 1;

    if (ev.event_type === "feeding" && ev.feeding) {
      const amt = ev.feeding.amount;
      if (
        ev.feeding.unit === "ml" &&
        amt !== null &&
        amt !== undefined &&
        Number.isFinite(amt) &&
        amt > 0
      ) {
        if (ev.feeding.feeding_type === "bottle_formula") {
          day.formulaMl = round2(day.formulaMl + amt);
        } else if (ev.feeding.feeding_type === "bottle_breast_milk") {
          day.breastmilkMl = round2(day.breastmilkMl + amt);
        } else if (ev.feeding.feeding_type === "water") {
          day.waterMl = round2(day.waterMl + amt);
        }
      }
    }

    if (ev.event_type === "diaper") {
      day.diaperTotal += 1;
      const kind = ev.diaper?.diaper_kind;
      if (kind === "wet") day.diaperWet += 1;
      else if (kind === "dirty") day.diaperDirty += 1;
      else if (kind === "both") day.diaperBoth += 1;
      else if (kind === "dry_change") day.diaperDry += 1;
    }
  }

  // Agrupamento temporal (day | week | month) preservando ordem cronológica estrita
  const seriesOrder: string[] = [];
  const seriesMap = new Map<
    string,
    {
      key: string;
      shortLabel: string;
      fullLabel: string;
      dateKeys: string[];
    }
  >();

  for (const dk of dateKeys) {
    let bucketKey = dk;
    let shortLabel = `${dk.slice(8, 10)}/${dk.slice(5, 7)}`;
    let fullLabel = formatIsoDateBR(dk);

    if (params.grouping === "week") {
      const monday = getMondayOfWeekIso(dk);
      const sunday = shiftIsoDate(monday, 6);
      bucketKey = `W:${monday}`;
      shortLabel = `${monday.slice(8, 10)}/${monday.slice(5, 7)}`;
      fullLabel = `Semana ${formatIsoDateBR(monday)} a ${formatIsoDateBR(sunday)}`;
    } else if (params.grouping === "month") {
      const year = dk.slice(0, 4);
      const monthIdx = Number(dk.slice(5, 7)) - 1;
      bucketKey = `M:${year}-${dk.slice(5, 7)}`;
      shortLabel = `${MONTH_ABBR_PT_BR[monthIdx] ?? dk.slice(5, 7)}/${year.slice(2)}`;
      fullLabel = `${MONTH_ABBR_PT_BR[monthIdx] ?? dk.slice(5, 7)} de ${year}`;
    }

    const existing = seriesMap.get(bucketKey);
    if (existing) {
      existing.dateKeys.push(dk);
    } else {
      seriesOrder.push(bucketKey);
      seriesMap.set(bucketKey, {
        key: bucketKey,
        shortLabel,
        fullLabel,
        dateKeys: [dk],
      });
    }
  }

  const series: ReportSeriesBucket[] = seriesOrder.map((bk) => {
    const meta = seriesMap.get(bk)!;
    const counts = buildEmptyCounts();
    let totalEvents = 0;
    let sleepSeconds = 0;
    let formulaMl = 0;
    let breastmilkMl = 0;
    let waterMl = 0;
    let diaperTotal = 0;
    let diaperWet = 0;
    let diaperDirty = 0;
    let diaperBoth = 0;
    let diaperDry = 0;

    for (const dk of meta.dateKeys) {
      const d = dayDataMap.get(dk);
      if (!d) continue;
      totalEvents += d.totalEvents;
      sleepSeconds += d.sleepSeconds;
      formulaMl = round2(formulaMl + d.formulaMl);
      breastmilkMl = round2(breastmilkMl + d.breastmilkMl);
      waterMl = round2(waterMl + d.waterMl);
      diaperTotal += d.diaperTotal;
      diaperWet += d.diaperWet;
      diaperDirty += d.diaperDirty;
      diaperBoth += d.diaperBoth;
      diaperDry += d.diaperDry;
      for (const cat of REPORT_MACRO_CATEGORIES) {
        counts[cat] += d.countsByCategory[cat];
      }
    }

    const sleepMinutes = Math.round(sleepSeconds / 60);
    return {
      key: meta.key,
      shortLabel: meta.shortLabel,
      fullLabel: meta.fullLabel,
      dateKeys: meta.dateKeys,
      hasAnyRecord: totalEvents > 0 || sleepSeconds > 0,
      totalEvents,
      countsByCategory: counts,
      sleepMinutes,
      sleepHours: round2(sleepSeconds / 3600),
      formulaMl,
      breastmilkMl,
      waterMl,
      diaperTotal,
      diaperWet,
      diaperDirty,
      diaperBoth,
      diaperDry,
      feedingCount: counts.feeding,
      bathCount: counts.bath,
      medicationCount: counts.medication,
      activityCount: counts.activity,
      healthNoteCount: counts.health_note,
    };
  });

  // 1. Sono
  const sleepEventsInPeriod = filteredEvents.filter(
    (ev) => ev.event_type === "sleep",
  );
  const completedSleepsInPeriod = sleepEventsInPeriod.filter(
    (ev) => ev.ended_at !== null,
  );
  const inProgressSleeps = sleepEventsInPeriod.filter(
    (ev) => ev.ended_at === null,
  );
  const completedSessionsTotalSec = completedSleepsInPeriod.reduce((acc, ev) => {
    const sec = calculateCompletedSleepSeconds({
      startedAt: ev.occurred_at,
      endedAt: ev.ended_at,
    });
    return sec !== null ? acc + sec : acc;
  }, 0);

  let totalAllocatedSleepSeconds = 0;
  for (const sec of sleepSecondsByDate.values()) {
    totalAllocatedSleepSeconds += sec;
  }

  const sleepAnalytics: SleepAnalytics = {
    totalEventsInPeriod: sleepEventsInPeriod.length,
    completedSessionsCount: completedSleepsInPeriod.length,
    completedSessionsPerDay:
      calendarDaysCount > 0
        ? round2(completedSleepsInPeriod.length / calendarDaysCount)
        : 0,
    inProgressCount: inProgressSleeps.length,
    totalAllocatedSeconds: totalAllocatedSleepSeconds,
    avgHoursPerDay:
      calendarDaysCount > 0
        ? round2(totalAllocatedSleepSeconds / 3600 / calendarDaysCount)
        : 0,
    avgSecondsPerDay:
      calendarDaysCount > 0
        ? Math.round(totalAllocatedSleepSeconds / calendarDaysCount)
        : 0,
    avgSessionSeconds:
      completedSleepsInPeriod.length > 0
        ? Math.round(completedSessionsTotalSec / completedSleepsInPeriod.length)
        : null,
    napCount: completedSleepsInPeriod.filter(
      (s) => (s.sleep?.sleep_type ?? "nap") === "nap",
    ).length,
    napSeconds: napSecondsAllocated,
    nightCount: completedSleepsInPeriod.filter(
      (s) => s.sleep?.sleep_type === "night",
    ).length,
    nightSeconds: nightSecondsAllocated,
    midnightCrossingCount: sleepMidnightCrossingCount,
    daysWithSleep: sleepDaysWithRecords.size,
  };

  // 2. Alimentação
  const feedingEvents = filteredEvents.filter(
    (ev) => ev.event_type === "feeding",
  );
  const bottleFormulaEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "bottle_formula",
  );
  const bottleBreastmilkEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "bottle_breast_milk",
  );
  const waterEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "water",
  );
  const breastEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "breastfeeding",
  );
  const fruitEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "fruit",
  );
  const pureeEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "baby_food",
  );
  const solidMealEvents = feedingEvents.filter(
    (ev) => ev.feeding?.feeding_type === "solid",
  );
  const solidsEvents = [...fruitEvents, ...pureeEvents, ...solidMealEvents];
  const otherFeedingEvents = feedingEvents.filter(
    (ev) => !ev.feeding || ev.feeding.feeding_type === "other",
  );

  let breastTimedCount = 0;
  let breastTotalSeconds = 0;
  for (const ev of breastEvents) {
    const left = ev.feeding?.left_duration_sec ?? 0;
    const right = ev.feeding?.right_duration_sec ?? 0;
    let sec = left + right;
    if (sec <= 0 && ev.ended_at) {
      const calc = calculateCompletedSleepSeconds({
        startedAt: ev.occurred_at,
        endedAt: ev.ended_at,
      });
      if (calc !== null && calc > 0) sec = calc;
    }
    if (sec > 0) {
      breastTimedCount += 1;
      breastTotalSeconds += sec;
    }
  }

  const solidsUnits: Partial<Record<FeedingUnit, number>> = {};
  for (const ev of solidsEvents) {
    addUnitTotal(solidsUnits, ev.feeding?.unit, ev.feeding?.amount);
  }
  const otherUnits: Partial<Record<FeedingUnit, number>> = {};
  for (const ev of otherFeedingEvents) {
    addUnitTotal(otherUnits, ev.feeding?.unit, ev.feeding?.amount);
  }

  const unitTotalsMap = new Map<
    FeedingUnit,
    { total: number; recordsCount: number }
  >();
  for (const ev of feedingEvents) {
    const unit = ev.feeding?.unit;
    const amt = ev.feeding?.amount;
    if (
      unit &&
      amt !== null &&
      amt !== undefined &&
      Number.isFinite(amt) &&
      amt > 0
    ) {
      const prev = unitTotalsMap.get(unit) ?? { total: 0, recordsCount: 0 };
      unitTotalsMap.set(unit, {
        total: round2(prev.total + amt),
        recordsCount: prev.recordsCount + 1,
      });
    }
  }

  const feedingAnalytics: FeedingAnalytics = {
    totalEvents: feedingEvents.length,
    totalEventsPerDay:
      calendarDaysCount > 0 ? round2(feedingEvents.length / calendarDaysCount) : 0,
    daysWithRecords: daysWithCategory.get("feeding")?.size ?? 0,
    bottleFormula: makeLiquidStats(bottleFormulaEvents, calendarDaysCount),
    bottleBreastmilk: makeLiquidStats(bottleBreastmilkEvents, calendarDaysCount),
    water: makeLiquidStats(waterEvents, calendarDaysCount),
    breast: {
      count: breastEvents.length,
      countPerDay:
        calendarDaysCount > 0
          ? round2(breastEvents.length / calendarDaysCount)
          : 0,
      timedSessionsCount: breastTimedCount,
      totalDurationSeconds: breastTotalSeconds,
      avgDurationPerSessionSeconds:
        breastTimedCount > 0
          ? Math.round(breastTotalSeconds / breastTimedCount)
          : null,
      avgMinutesPerDay:
        calendarDaysCount > 0
          ? round1(breastTotalSeconds / 60 / calendarDaysCount)
          : 0,
    },
    solidsAndFruits: {
      count: solidsEvents.length,
      countPerDay:
        calendarDaysCount > 0
          ? round2(solidsEvents.length / calendarDaysCount)
          : 0,
      fruitCount: fruitEvents.length,
      pureeCount: pureeEvents.length,
      solidMealCount: solidMealEvents.length,
      totalsByUnit: solidsUnits,
    },
    other: {
      count: otherFeedingEvents.length,
      countPerDay:
        calendarDaysCount > 0
          ? round2(otherFeedingEvents.length / calendarDaysCount)
          : 0,
      totalsByUnit: otherUnits,
    },
    totalsByUnit: [...unitTotalsMap.entries()].map(([unit, stats]) => ({
      unit,
      unitLabel: FEEDING_UNIT_LABELS_PT_BR[unit],
      total: stats.total,
      dailyAverage:
        calendarDaysCount > 0 ? round2(stats.total / calendarDaysCount) : 0,
      recordsCount: stats.recordsCount,
    })),
  };

  // 3. Fraldas (sem dupla contagem de evento combinado xixi+cocô; fralda seca apenas explícita)
  const diaperEvents = filteredEvents.filter((ev) => ev.event_type === "diaper");
  const dirtyCount = diaperEvents.filter(
    (ev) => ev.diaper?.diaper_kind === "dirty",
  ).length;
  const wetCount = diaperEvents.filter(
    (ev) => ev.diaper?.diaper_kind === "wet",
  ).length;
  const bothCount = diaperEvents.filter(
    (ev) => ev.diaper?.diaper_kind === "both",
  ).length;
  const dryChangeCount = diaperEvents.filter(
    (ev) => ev.diaper?.diaper_kind === "dry_change",
  ).length;
  const rashObservedCount = diaperEvents.filter(
    (ev) => ev.diaper?.rash_observed === true,
  ).length;
  const diaperDaysWithRecords = daysWithCategory.get("diaper")?.size ?? 0;

  const diaperAnalytics: DiaperAnalytics = {
    totalChanges: diaperEvents.length,
    totalPerDay:
      calendarDaysCount > 0 ? round2(diaperEvents.length / calendarDaysCount) : 0,
    dirtyCount,
    dirtyPerDay: calendarDaysCount > 0 ? round2(dirtyCount / calendarDaysCount) : 0,
    wetCount,
    wetPerDay: calendarDaysCount > 0 ? round2(wetCount / calendarDaysCount) : 0,
    bothCount,
    bothPerDay: calendarDaysCount > 0 ? round2(bothCount / calendarDaysCount) : 0,
    dryChangeCount,
    dryChangePerDay:
      calendarDaysCount > 0 ? round2(dryChangeCount / calendarDaysCount) : 0,
    rashObservedCount,
    daysWithRecords: diaperDaysWithRecords,
    daysWithoutRecords: Math.max(0, calendarDaysCount - diaperDaysWithRecords),
  };

  // 4. Banho e higiene
  const bathEvents = filteredEvents.filter((ev) => ev.event_type === "bath");
  const bathSubtypeMap = new Map<string, number>();
  for (const ev of bathEvents) {
    const label = ev.subtype?.trim() || "Banho / higiene";
    bathSubtypeMap.set(label, (bathSubtypeMap.get(label) ?? 0) + 1);
  }
  const bathAnalytics: BathAnalytics = {
    totalCount: bathEvents.length,
    dailyAverage:
      calendarDaysCount > 0 ? round2(bathEvents.length / calendarDaysCount) : 0,
    bySubtype: [...bathSubtypeMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({
        key: label.toLowerCase(),
        label,
        count,
        dailyAverage:
          calendarDaysCount > 0 ? round2(count / calendarDaysCount) : 0,
      })),
  };

  // 5. Medicação (somente registro factual, sem sugerir dose/tratamento)
  const medEvents = filteredEvents.filter(
    (ev) => ev.event_type === "medication",
  );
  const medMap = new Map<string, { count: number; doses: Set<string> }>();
  for (const ev of medEvents) {
    const name = ev.medication?.medication_name?.trim() || "Medicamento";
    const entry = medMap.get(name) ?? { count: 0, doses: new Set<string>() };
    entry.count += 1;
    if (
      ev.medication?.dose_value !== null &&
      ev.medication?.dose_value !== undefined &&
      Number.isFinite(ev.medication.dose_value)
    ) {
      entry.doses.add(
        `${ev.medication.dose_value}${ev.medication.dose_unit ? ` ${ev.medication.dose_unit}` : ""}`,
      );
    }
    medMap.set(name, entry);
  }
  const medicationAnalytics: MedicationAnalytics = {
    totalCount: medEvents.length,
    dailyAverage:
      calendarDaysCount > 0 ? round2(medEvents.length / calendarDaysCount) : 0,
    byMedication: [...medMap.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([name, info]) => ({
        name,
        count: info.count,
        dailyAverage:
          calendarDaysCount > 0 ? round2(info.count / calendarDaysCount) : 0,
        recordedDoses: [...info.doses],
      })),
  };

  // 6. Atividades e passeios
  const activityEvents = filteredEvents.filter(
    (ev) => ev.event_type === "activity",
  );
  const activitySubtypeMap = new Map<
    string,
    { count: number; durationSeconds: number }
  >();
  let activityTimedCount = 0;
  let activityTotalSeconds = 0;
  for (const ev of activityEvents) {
    const label = ev.subtype?.trim() || "Atividade / passeio";
    const entry = activitySubtypeMap.get(label) ?? {
      count: 0,
      durationSeconds: 0,
    };
    entry.count += 1;
    if (ev.ended_at) {
      const sec = calculateCompletedSleepSeconds({
        startedAt: ev.occurred_at,
        endedAt: ev.ended_at,
      });
      if (sec !== null && sec > 0) {
        activityTimedCount += 1;
        activityTotalSeconds += sec;
        entry.durationSeconds += sec;
      }
    }
    activitySubtypeMap.set(label, entry);
  }
  const activityAnalytics: ActivityAnalytics = {
    totalCount: activityEvents.length,
    dailyAverage:
      calendarDaysCount > 0
        ? round2(activityEvents.length / calendarDaysCount)
        : 0,
    timedCount: activityTimedCount,
    totalDurationSeconds: activityTotalSeconds,
    avgDurationSeconds:
      activityTimedCount > 0
        ? Math.round(activityTotalSeconds / activityTimedCount)
        : null,
    bySubtype: [...activitySubtypeMap.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([label, stats]) => ({
        key: label.toLowerCase(),
        label,
        count: stats.count,
        dailyAverage:
          calendarDaysCount > 0 ? round2(stats.count / calendarDaysCount) : 0,
        totalDurationSeconds: stats.durationSeconds,
      })),
  };

  // 7. Saúde e observações (temperatura em série separada em °C, sem diagnóstico)
  const healthEvents = filteredEvents.filter(
    (ev) => ev.event_type === "health_note",
  );
  const moodMap = new Map<string, number>();
  const symptomMap = new Map<string, number>();
  const temperaturePoints: TemperatureReadingPoint[] = [];

  for (const ev of healthEvents) {
    const mood = ev.health?.mood?.trim();
    if (mood) {
      moodMap.set(mood, (moodMap.get(mood) ?? 0) + 1);
    }
    for (const sym of ev.health?.symptoms ?? []) {
      const clean = sym.trim();
      if (clean) {
        symptomMap.set(clean, (symptomMap.get(clean) ?? 0) + 1);
      }
    }
    const temp = ev.health?.temperature_celsius;
    if (temp !== null && temp !== undefined && Number.isFinite(temp)) {
      const dk = getLocalDateKey(ev.occurred_at, timeZone);
      temperaturePoints.push({
        eventId: ev.id,
        occurredAt: ev.occurred_at,
        dateKey: dk,
        dateBr: formatIsoDateBR(dk),
        timeBr: formatTimeBR(ev.occurred_at, timeZone),
        dateTimeBr: formatDateTimeBR(ev.occurred_at, timeZone),
        valueCelsius: round1(temp),
        notes: ev.notes,
        authorName: ev.author_name,
      });
    }
  }
  temperaturePoints.sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt),
  );

  const temperatureSummary =
    temperaturePoints.length > 0
      ? {
          count: temperaturePoints.length,
          minCelsius: Math.min(...temperaturePoints.map((p) => p.valueCelsius)),
          maxCelsius: Math.max(...temperaturePoints.map((p) => p.valueCelsius)),
          avgCelsius: round1(
            temperaturePoints.reduce((acc, p) => acc + p.valueCelsius, 0) /
              temperaturePoints.length,
          ),
        }
      : null;

  const healthAnalytics: HealthNoteAnalytics = {
    totalCount: healthEvents.length,
    dailyAverage:
      calendarDaysCount > 0 ? round2(healthEvents.length / calendarDaysCount) : 0,
    byMood: [...moodMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({
        key: label.toLowerCase(),
        label,
        count,
        dailyAverage:
          calendarDaysCount > 0 ? round2(count / calendarDaysCount) : 0,
      })),
    bySymptom: [...symptomMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({
        key: label.toLowerCase(),
        label,
        count,
        dailyAverage:
          calendarDaysCount > 0 ? round2(count / calendarDaysCount) : 0,
      })),
    temperaturePoints,
    temperatureSummary,
  };

  const categoryTotals: CategoryTotalRow[] = selectedCategories.map((cat) => ({
    category: cat,
    label: REPORT_CATEGORY_LABELS_PT_BR[cat],
    count: countsByCategory[cat],
    dailyAverage:
      calendarDaysCount > 0 ? round2(countsByCategory[cat] / calendarDaysCount) : 0,
    daysWithRecords:
      cat === "sleep"
        ? Math.max(
            daysWithCategory.get("sleep")?.size ?? 0,
            sleepDaysWithRecords.size,
          )
        : (daysWithCategory.get(cat)?.size ?? 0),
  }));

  const startDateBr = formatIsoDateBR(params.startDate);
  const endDateBr = formatIsoDateBR(params.endDate);
  const categoryBreakdownText = categoryTotals
    .filter((c) => c.count > 0)
    .map((c) => `${c.label}: ${c.count}`)
    .join(", ");

  const accessibleSummary =
    filteredEvents.length === 0
      ? `Nenhum registro encontrado de ${startDateBr} a ${endDateBr} (${calendarDaysCount} dia(s)) nas categorias selecionadas.`
      : `De ${startDateBr} a ${endDateBr} (${calendarDaysCount} dia(s)): ${filteredEvents.length} registro(s) no total (${categoryBreakdownText}).`;

  return {
    startDate: params.startDate,
    endDate: params.endDate,
    startDateBr,
    endDateBr,
    timeZone,
    grouping: params.grouping,
    calendarDaysCount,
    daysWithAnyRecord: daysWithAnyRecordSet.size,
    daysWithoutAnyRecord: Math.max(
      0,
      calendarDaysCount - daysWithAnyRecordSet.size,
    ),
    selectedCategories,
    totalEvents: filteredEvents.length,
    totalEventsPerDay:
      calendarDaysCount > 0
        ? round2(filteredEvents.length / calendarDaysCount)
        : 0,
    filteredEvents,
    categoryTotals,
    series,
    sleep: sleepAnalytics,
    feeding: feedingAnalytics,
    diaper: diaperAnalytics,
    bath: bathAnalytics,
    medication: medicationAnalytics,
    activity: activityAnalytics,
    health: healthAnalytics,
    accessibleSummary,
  };
}

/**
 * Compara o relatório atual com o período anterior imediatamente contíguo de mesma duração.
 */
export function buildPeriodComparison(params: {
  events: readonly TimelineEventRecord[];
  currentReport: ReportAnalyticsResult;
}): PeriodComparisonSummary | null {
  const prevRange = computePreviousEquivalentPeriod(
    params.currentReport.startDate,
    params.currentReport.endDate,
  );
  if (!prevRange) return null;

  const previousReport = buildReportAnalytics({
    events: params.events,
    startDate: prevRange.startDate,
    endDate: prevRange.endDate,
    selectedCategories: params.currentReport.selectedCategories,
    grouping: params.currentReport.grouping,
    timeZone: params.currentReport.timeZone,
  });

  return {
    currentRangeLabel: `${params.currentReport.startDateBr} a ${params.currentReport.endDateBr}`,
    previousRangeLabel: `${previousReport.startDateBr} a ${previousReport.endDateBr}`,
    previousReport,
    totalEvents: buildDelta(
      params.currentReport.totalEvents,
      previousReport.totalEvents,
    ),
    sleepHoursPerDay: buildDelta(
      params.currentReport.sleep.avgHoursPerDay,
      previousReport.sleep.avgHoursPerDay,
    ),
    formulaMlPerDay: buildDelta(
      params.currentReport.feeding.bottleFormula.avgMlPerDay,
      previousReport.feeding.bottleFormula.avgMlPerDay,
    ),
    diaperChangesPerDay: buildDelta(
      params.currentReport.diaper.totalPerDay,
      previousReport.diaper.totalPerDay,
    ),
    byCategory: params.currentReport.categoryTotals.map((cur) => {
      const prev = previousReport.categoryTotals.find(
        (p) => p.category === cur.category,
      );
      return {
        category: cur.category,
        label: cur.label,
        total: buildDelta(cur.count, prev?.count ?? 0),
        dailyAverage: buildDelta(cur.dailyAverage, prev?.dailyAverage ?? 0),
      };
    }),
  };
}
