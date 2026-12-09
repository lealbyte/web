import {
  DIAPER_KIND_LABELS_PT_BR,
  FEEDING_TYPE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  type FeedingUnit,
  type TimelineEventRecord,
} from "@babycare/types";

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

export interface SleepDurationInput {
  startedAt: string;
  endedAt: string | null | undefined;
}

/**
 * Calcula a duração de um sono concluído em segundos.
 * - Períodos em aberto (sem `endedAt`) retornam `null` e não entram no total concluído.
 * - Lança erro caso `endedAt` seja anterior a `startedAt` (duração negativa proibida).
 * - Suporta corretamente períodos que cruzam a meia-noite e fusos horários (UTC).
 */
export function calculateCompletedSleepSeconds(
  input: SleepDurationInput,
): number | null {
  if (!input.endedAt) {
    return null;
  }

  const startMs = Date.parse(input.startedAt);
  const endMs = Date.parse(input.endedAt);

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new Error("Datas de sono inválidas.");
  }

  if (endMs < startMs) {
    throw new Error("A duração do sono não pode ser negativa.");
  }

  return Math.floor((endMs - startMs) / 1000);
}

/**
 * Soma apenas sessões de sono concluídas em segundos.
 */
export function sumCompletedSleepSeconds(
  sessions: readonly SleepDurationInput[],
): number {
  return sessions.reduce((total, session) => {
    const duration = calculateCompletedSleepSeconds(session);
    return duration === null ? total : total + duration;
  }, 0);
}

/**
 * Formata uma duração em segundos para leitura amigável em pt-BR (ex: "2h 15min").
 */
export function formatDurationPtBr(totalSeconds: number): string {
  if (totalSeconds < 0) {
    throw new Error("A duração não pode ser negativa.");
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}min`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}min`;
}

export interface FeedingAmountInput {
  amount: number | null | undefined;
  unit: FeedingUnit | null | undefined;
}

/**
 * Agrupa totais de alimentação estritamente por unidade, sem jamais somar
 * unidades incompatíveis (ex.: ml separado de g e de porções).
 */
export function aggregateFeedingByUnit(
  items: readonly FeedingAmountInput[],
): Partial<Record<FeedingUnit, number>> {
  const totals: Partial<Record<FeedingUnit, number>> = {};
  for (const item of items) {
    if (
      item.amount === null ||
      item.amount === undefined ||
      item.amount <= 0 ||
      !item.unit
    ) {
      continue;
    }
    const current = totals[item.unit] ?? 0;
    totals[item.unit] = Math.round((current + item.amount) * 100) / 100;
  }
  return totals;
}

/**
 * Formata um instante UTC para data e hora no padrão brasileiro (dd/mm/aaaa, 24h)
 * no fuso horário configurado da família.
 */
export function formatDateTimeBR(
  utcIso: string,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Instante UTC inválido.");
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Formata apenas o horário (24h, HH:mm) de um instante UTC no fuso da família.
 */
export function formatTimeBR(
  utcIso: string,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Instante UTC inválido.");
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Retorna a chave de data local (`AAAA-MM-DD`) de um instante UTC no fuso da família.
 */
export function getLocalDateKey(
  utcIso: string,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Instante UTC inválido.");
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Converte data/hora civil ("AAAA-MM-DDTHH:mm") interpretada no fuso horário da família
 * para instante UTC ISO, independentemente do fuso do dispositivo/navegador.
 */
export function localDateTimeToUtcIso(
  localDateTime: string,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
      localDateTime.trim(),
    );
  if (!match) {
    throw new Error("Data e horário inválidos.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  const guessMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const getOffsetMs = (utcMs: number): number => {
    const parts = formatter.formatToParts(new Date(utcMs));
    const y = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
    const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
    const d = Number(parts.find((p) => p.type === "day")?.value ?? "1");
    const rawH = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const h = rawH === 24 ? 0 : rawH;
    const min = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    const s = Number(parts.find((p) => p.type === "second")?.value ?? "0");
    return Date.UTC(y, m - 1, d, h, min, s) - utcMs;
  };

  const firstOffset = getOffsetMs(guessMs);
  const refinedMs = guessMs - firstOffset;
  const secondOffset = getOffsetMs(refinedMs);
  return new Date(guessMs - secondOffset).toISOString();
}

/**
 * Formata data civil ISO (AAAA-MM-DD) no padrão brasileiro (dd/mm/aaaa).
 */
export function formatIsoDateBR(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error("Data civil inválida.");
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Calcula descrição detalhada de idade em pt-BR ("meses e dias" ou "anos, meses e dias")
 * respeitando o fuso horário configurado da família.
 */
export function formatBabyAgePtBr(
  birthDateIso: string,
  referenceDate: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateIso);
  if (!match) {
    throw new Error("Data de nascimento inválida.");
  }
  const birthYear = Number(match[1]);
  const birthMonth = Number(match[2]) - 1;
  const birthDay = Number(match[3]);

  const localTodayKey = getLocalDateKey(referenceDate.toISOString(), timeZone);
  const [refYear = birthYear, refMonthOneBased = birthMonth + 1, refDay = birthDay] =
    localTodayKey.split("-").map(Number);
  const refMonth = refMonthOneBased - 1;

  const birthUtc = Date.UTC(birthYear, birthMonth, birthDay);
  const refUtc = Date.UTC(refYear, refMonth, refDay);

  if (refUtc < birthUtc) {
    return "Recém-nascido";
  }

  let years = refYear - birthYear;
  let months = refMonth - birthMonth;
  let days = refDay - birthDay;

  if (days < 0) {
    const prevMonthLastDay = new Date(Date.UTC(refYear, refMonth, 0)).getUTCDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const parts: string[] = [];
  if (years > 0) {
    parts.push(years === 1 ? "1 ano" : `${years} anos`);
  }
  if (months > 0) {
    parts.push(months === 1 ? "1 mês" : `${months} meses`);
  }
  if (days > 0 || parts.length === 0) {
    parts.push(days === 1 ? "1 dia" : `${days} dias`);
  }

  if (parts.length === 1) return parts[0]!;
  if (parts.length === 2) return `${parts[0]} e ${parts[1]}`;
  return `${parts[0]}, ${parts[1]} e ${parts[2]}`;
}

/**
 * Gera iniciais seguras (2 letras) para avatar do bebê enquanto não há foto.
 */
export function getInitials(name: string): string {
  const clean = name.trim().split(/\s+/).filter(Boolean);
  if (clean.length === 0) return "BB";
  if (clean.length === 1) return clean[0]!.slice(0, 2).toUpperCase();
  return `${clean[0]![0] ?? ""}${clean[clean.length - 1]![0] ?? ""}`.toUpperCase();
}

/**
 * Gera o caminho privado padronizado no Storage (nunca público) para fotos de eventos.
 */
export function buildPrivateEventPhotoPath(params: {
  familyId: string;
  babyId: string;
  eventId: string;
  photoId: string;
  extension: "webp" | "jpg" | "png";
}): string {
  return `families/${params.familyId}/babies/${params.babyId}/events/${params.eventId}/${params.photoId}.${params.extension}`;
}

/**
 * Gera o caminho privado padronizado no Storage para foto de perfil do bebê.
 */
export function buildPrivateBabyAvatarPath(params: {
  familyId: string;
  babyId: string;
  photoId: string;
  extension: "webp" | "jpg" | "png";
}): string {
  return `families/${params.familyId}/babies/${params.babyId}/avatar/${params.photoId}.${params.extension}`;
}

export interface ShiftHandoffSummary {
  babyName: string;
  dateKey: string;
  formattedDateBr: string;
  timeZone: string;
  totalEvents: number;
  activeSleepSummary: string | null;
  completedSleepCount: number;
  completedSleepSeconds: number;
  completedSleepLabel: string;
  feedingCount: number;
  feedingTotalsByUnit: Partial<Record<FeedingUnit, number>>;
  feedingTotalsLabel: string;
  lastFeedingLabel: string | null;
  diaperCount: number;
  lastDiaperLabel: string | null;
  bathCount: number;
  medications: string[];
  recentNotes: string[];
  contributors: string[];
}

/**
 * Monta o resumo estruturado de passagem de turno (diário) para um bebê em uma data local.
 * Nunca mistura unidades incompatíveis (ml, g, oz, porções) e nunca gera diagnóstico médico.
 */
export function buildShiftHandoffSummary(params: {
  babyName: string;
  dateKey: string;
  timeZone?: string;
  events: TimelineEventRecord[];
}): ShiftHandoffSummary {
  const timeZone = params.timeZone ?? DEFAULT_TIMEZONE;
  const dayEvents = params.events
    .filter((ev) => getLocalDateKey(ev.occurred_at, timeZone) === params.dateKey)
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));

  const activeSleep =
    params.events.find(
      (ev) => ev.event_type === "sleep" && ev.ended_at === null,
    ) ?? null;

  const completedSleeps = dayEvents.filter(
    (ev) => ev.event_type === "sleep" && ev.ended_at !== null,
  );
  const completedSleepSeconds = sumCompletedSleepSeconds(
    completedSleeps.map((s) => ({
      startedAt: s.occurred_at,
      endedAt: s.ended_at,
    })),
  );

  const feedings = dayEvents.filter((ev) => ev.event_type === "feeding");
  const feedingTotalsByUnit = aggregateFeedingByUnit(
    feedings.map((f) => ({
      amount: f.feeding?.amount,
      unit: f.feeding?.unit,
    })),
  );
  const feedingTotalsLabel = (
    Object.entries(feedingTotalsByUnit) as Array<[FeedingUnit, number]>
  )
    .map(([unit, value]) => `${value} ${FEEDING_UNIT_LABELS_PT_BR[unit]}`)
    .join(" · ");

  const lastFeeding = feedings[0] ?? null;
  const lastFeedingLabel = lastFeeding
    ? `${formatTimeBR(lastFeeding.occurred_at, timeZone)} · ${
        lastFeeding.feeding
          ? FEEDING_TYPE_LABELS_PT_BR[lastFeeding.feeding.feeding_type]
          : "Alimentação"
      }${
        lastFeeding.feeding?.amount !== null &&
        lastFeeding.feeding?.amount !== undefined &&
        lastFeeding.feeding?.unit
          ? ` (${lastFeeding.feeding.amount} ${FEEDING_UNIT_LABELS_PT_BR[lastFeeding.feeding.unit]})`
          : ""
      }`
    : null;

  const diapers = dayEvents.filter((ev) => ev.event_type === "diaper");
  const lastDiaper = diapers[0] ?? null;
  const lastDiaperLabel = lastDiaper
    ? `${formatTimeBR(lastDiaper.occurred_at, timeZone)} · ${
        lastDiaper.diaper
          ? DIAPER_KIND_LABELS_PT_BR[lastDiaper.diaper.diaper_kind]
          : "Fralda"
      }`
    : null;

  const bathCount = dayEvents.filter((ev) => ev.event_type === "bath").length;

  const medications = dayEvents
    .filter((ev) => ev.event_type === "medication")
    .map((ev) => {
      const m = ev.medication;
      const dose =
        m?.dose_value !== null && m?.dose_value !== undefined
          ? ` (${m.dose_value}${m.dose_unit ? ` ${m.dose_unit}` : ""})`
          : "";
      return `${formatTimeBR(ev.occurred_at, timeZone)} · ${m?.medication_name ?? "Medicamento"}${dose}`;
    });

  const recentNotes = dayEvents
    .filter((ev) => Boolean(ev.notes && ev.notes.trim().length > 0))
    .slice(0, 4)
    .map((ev) => {
      const author = ev.author_relationship
        ? `${ev.author_relationship} (${ev.author_name})`
        : ev.author_name;
      return `${formatTimeBR(ev.occurred_at, timeZone)} · ${author}: ${ev.notes!.trim()}`;
    });

  const contributorSet = new Set<string>();
  for (const ev of dayEvents) {
    contributorSet.add(
      ev.author_relationship
        ? `${ev.author_relationship} (${ev.author_name})`
        : ev.author_name,
    );
  }

  return {
    babyName: params.babyName,
    dateKey: params.dateKey,
    formattedDateBr: formatIsoDateBR(params.dateKey),
    timeZone,
    totalEvents: dayEvents.length,
    activeSleepSummary: activeSleep
      ? `Dormindo desde ${formatTimeBR(activeSleep.occurred_at, timeZone)}`
      : null,
    completedSleepCount: completedSleeps.length,
    completedSleepSeconds,
    completedSleepLabel:
      completedSleepSeconds > 0
        ? formatDurationPtBr(completedSleepSeconds)
        : "0min",
    feedingCount: feedings.length,
    feedingTotalsByUnit,
    feedingTotalsLabel,
    lastFeedingLabel,
    diaperCount: diapers.length,
    lastDiaperLabel,
    bathCount,
    medications,
    recentNotes,
    contributors: [...contributorSet],
  };
}

/**
 * Formata o resumo de passagem de turno em texto limpo (pt-BR) pronto para copiar.
 */
export function formatShiftHandoffText(summary: ShiftHandoffSummary): string {
  const lines: string[] = [
    `Passagem de turno — ${summary.babyName} (${summary.formattedDateBr})`,
    `Total de registros no dia: ${summary.totalEvents}`,
  ];

  if (summary.activeSleepSummary) {
    lines.push(`Sono em andamento: ${summary.activeSleepSummary}`);
  }
  lines.push(
    `Sono concluído: ${summary.completedSleepLabel} (${summary.completedSleepCount} período(s))`,
  );
  lines.push(
    `Alimentação: ${summary.feedingCount} registro(s)${
      summary.feedingTotalsLabel ? ` · ${summary.feedingTotalsLabel}` : ""
    }${summary.lastFeedingLabel ? ` · Última: ${summary.lastFeedingLabel}` : ""}`,
  );
  lines.push(
    `Fraldas: ${summary.diaperCount} troca(s)${
      summary.lastDiaperLabel ? ` · Última: ${summary.lastDiaperLabel}` : ""
    }`,
  );
  if (summary.bathCount > 0) {
    lines.push(`Banhos: ${summary.bathCount}`);
  }
  if (summary.medications.length > 0) {
    lines.push(`Medicamentos registrados: ${summary.medications.join(" | ")}`);
  }
  if (summary.recentNotes.length > 0) {
    lines.push("Observações do turno:");
    for (const note of summary.recentNotes) {
      lines.push(`- ${note}`);
    }
  }
  if (summary.contributors.length > 0) {
    lines.push(`Registrado por: ${summary.contributors.join(", ")}`);
  }
  lines.push(
    "Registro informativo do BabyCare (sem orientação ou diagnóstico médico).",
  );

  return lines.join("\n");
}

/**
 * Formata tempo decorrido amigável em pt-BR ("agora mesmo", "há 18min", "há 2h 15min", "há 1 dia").
 */
export function formatRelativeElapsedPtBr(
  isoTimestamp: string,
  referenceDate: Date = new Date(),
): string {
  const eventMs = Date.parse(isoTimestamp);
  if (Number.isNaN(eventMs)) return "";
  const diffSec = Math.floor((referenceDate.getTime() - eventMs) / 1000);
  if (diffSec < 60) return "agora mesmo";
  if (diffSec < 86_400) {
    return `há ${formatDurationPtBr(diffSec)}`;
  }
  const days = Math.floor(diffSec / 86_400);
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}

export type ReportPeriod = "today" | "week" | "month";

export interface DailyReportBucket {
  dateKey: string;
  shortLabel: string;
  completedSleepMinutes: number;
  totalEvents: number;
  feedingCount: number;
  diaperCount: number;
}

export interface PeriodReportSummary {
  period: ReportPeriod;
  periodLabel: string;
  daysCount: number;
  startDateBr: string;
  endDateBr: string;
  totalEvents: number;
  completedSleepSeconds: number;
  completedSleepLabel: string;
  completedSleepCount: number;
  napCount: number;
  nightSleepCount: number;
  averageSleepSeconds: number | null;
  averageSleepLabel: string | null;
  feedingCount: number;
  feedingTotalsByUnit: Partial<Record<FeedingUnit, number>>;
  feedingTotalsLabel: string;
  diaperCount: number;
  bathCount: number;
  activityCount: number;
  medicationCount: number;
  healthNoteCount: number;
  dailyBuckets: DailyReportBucket[];
  chartAccessibleSummary: string;
}

function shiftDateKeyUtc(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

/**
 * Consolida indicadores reais para a Tela 17 — Relatórios (Hoje, Semana e Mês).
 * Nunca inclui sono em andamento no total concluído, nunca mistura unidades incompatíveis
 * e nunca produz interpretação clínica.
 */
export function buildPeriodReportSummary(params: {
  events: TimelineEventRecord[];
  period: ReportPeriod;
  timeZone?: string;
  referenceDate?: Date;
}): PeriodReportSummary {
  const timeZone = params.timeZone ?? DEFAULT_TIMEZONE;
  const referenceDate = params.referenceDate ?? new Date();
  const todayKey = getLocalDateKey(referenceDate.toISOString(), timeZone);

  const daysCount =
    params.period === "today" ? 1 : params.period === "week" ? 7 : 30;
  const periodLabel =
    params.period === "today"
      ? "Hoje"
      : params.period === "week"
        ? "Últimos 7 dias"
        : "Últimos 30 dias";

  const dateKeys: string[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    dateKeys.push(shiftDateKeyUtc(todayKey, -i));
  }
  const allowedKeys = new Set(dateKeys);

  const periodEvents = params.events.filter((ev) =>
    allowedKeys.has(getLocalDateKey(ev.occurred_at, timeZone)),
  );

  const completedSleeps = periodEvents.filter(
    (ev) => ev.event_type === "sleep" && ev.ended_at !== null,
  );
  const completedSleepSeconds = sumCompletedSleepSeconds(
    completedSleeps.map((s) => ({
      startedAt: s.occurred_at,
      endedAt: s.ended_at,
    })),
  );
  const napCount = completedSleeps.filter(
    (s) => (s.sleep?.sleep_type ?? "nap") === "nap",
  ).length;
  const nightSleepCount = completedSleeps.filter(
    (s) => s.sleep?.sleep_type === "night",
  ).length;
  const averageSleepSeconds =
    completedSleeps.length > 0
      ? Math.round(completedSleepSeconds / completedSleeps.length)
      : null;

  const feedings = periodEvents.filter((ev) => ev.event_type === "feeding");
  const feedingTotalsByUnit = aggregateFeedingByUnit(
    feedings.map((f) => ({
      amount: f.feeding?.amount,
      unit: f.feeding?.unit,
    })),
  );
  const feedingTotalsLabel = (
    Object.entries(feedingTotalsByUnit) as Array<[FeedingUnit, number]>
  )
    .map(([unit, value]) => `${value} ${FEEDING_UNIT_LABELS_PT_BR[unit]}`)
    .join(" · ");

  const diaperCount = periodEvents.filter(
    (ev) => ev.event_type === "diaper",
  ).length;
  const bathCount = periodEvents.filter(
    (ev) => ev.event_type === "bath",
  ).length;
  const activityCount = periodEvents.filter(
    (ev) => ev.event_type === "activity",
  ).length;
  const medicationCount = periodEvents.filter(
    (ev) => ev.event_type === "medication",
  ).length;
  const healthNoteCount = periodEvents.filter(
    (ev) => ev.event_type === "health_note",
  ).length;

  const bucketMap = new Map<string, DailyReportBucket>();
  for (const key of dateKeys) {
    const [, month, day] = key.split("-");
    bucketMap.set(key, {
      dateKey: key,
      shortLabel: `${day}/${month}`,
      completedSleepMinutes: 0,
      totalEvents: 0,
      feedingCount: 0,
      diaperCount: 0,
    });
  }

  for (const ev of periodEvents) {
    const key = getLocalDateKey(ev.occurred_at, timeZone);
    const bucket = bucketMap.get(key);
    if (!bucket) continue;
    bucket.totalEvents += 1;
    if (ev.event_type === "feeding") bucket.feedingCount += 1;
    if (ev.event_type === "diaper") bucket.diaperCount += 1;
    if (ev.event_type === "sleep" && ev.ended_at !== null) {
      const sec = calculateCompletedSleepSeconds({
        startedAt: ev.occurred_at,
        endedAt: ev.ended_at,
      });
      if (sec !== null) {
        bucket.completedSleepMinutes += Math.round(sec / 60);
      }
    }
  }

  const dailyBuckets = dateKeys.map((k) => bucketMap.get(k)!);
  const completedSleepLabel =
    completedSleeps.length > 0
      ? formatDurationPtBr(completedSleepSeconds)
      : "Sem registro";

  const chartAccessibleSummary =
    periodEvents.length === 0
      ? `Sem registros consolidados em ${periodLabel.toLowerCase()}.`
      : `${periodLabel}: ${periodEvents.length} registro(s) no total, ${completedSleeps.length} sono(s) concluído(s) (${completedSleepLabel}), ${feedings.length} registro(s) de alimentação e ${diaperCount} troca(s) de fralda.`;

  return {
    period: params.period,
    periodLabel,
    daysCount,
    startDateBr: formatIsoDateBR(dateKeys[0] ?? todayKey),
    endDateBr: formatIsoDateBR(dateKeys[dateKeys.length - 1] ?? todayKey),
    totalEvents: periodEvents.length,
    completedSleepSeconds,
    completedSleepLabel,
    completedSleepCount: completedSleeps.length,
    napCount,
    nightSleepCount,
    averageSleepSeconds,
    averageSleepLabel:
      averageSleepSeconds !== null
        ? formatDurationPtBr(averageSleepSeconds)
        : null,
    feedingCount: feedings.length,
    feedingTotalsByUnit,
    feedingTotalsLabel,
    diaperCount,
    bathCount,
    activityCount,
    medicationCount,
    healthNoteCount,
    dailyBuckets,
    chartAccessibleSummary,
  };
}

/**
 * Monta o caminho privado de comprovante de vacina no bucket privado (baby-private-media).
 * Segue a convenção families/<family_id>/babies/<baby_id>/... validada pela RLS do Storage.
 */
export function buildPrivateVaccineReceiptPath(params: {
  familyId: string;
  babyId: string;
  vaccineId: string;
  photoId: string;
  extension: "jpg" | "png" | "webp";
}): string {
  return `families/${params.familyId}/babies/${params.babyId}/vaccines/${params.vaccineId}/${params.photoId}.${params.extension}`;
}

export function formatWeightPtBr(weightKg: number): string {
  if (weightKg < 1) {
    return `${Math.round(weightKg * 1000)} g`;
  }
  const formatted = weightKg
    .toFixed(weightKg % 1 === 0 ? 1 : 2)
    .replace(/\.?0+$/, "")
    .replace(".", ",");
  return `${formatted} kg`;
}

export function formatCmPtBr(cm: number): string {
  const formatted = cm
    .toFixed(1)
    .replace(/\.0$/, "")
    .replace(".", ",");
  return `${formatted} cm`;
}

/**
 * Gera resumo textual acessível do histórico de crescimento sem classificação clínica ou diagnóstico.
 */
export function buildGrowthChartSummary(
  measurements: Array<{
    measured_on: string;
    weight_kg: number | null;
    height_cm: number | null;
  }>,
): string {
  if (measurements.length === 0) {
    return "Nenhuma medida de crescimento registrada ainda.";
  }
  const sorted = [...measurements].sort((a, b) =>
    a.measured_on.localeCompare(b.measured_on),
  );
  const latest = sorted[sorted.length - 1]!;
  const parts: string[] = [];
  if (latest.weight_kg !== null) {
    parts.push(`último peso ${formatWeightPtBr(latest.weight_kg)}`);
  }
  if (latest.height_cm !== null) {
    parts.push(`última altura ${formatCmPtBr(latest.height_cm)}`);
  }
  return `${sorted.length} medição(ões) registrada(s) até ${formatIsoDateBR(latest.measured_on)}${
    parts.length > 0 ? `: ${parts.join(" e ")}` : ""
  }. Registro informativo sem diagnóstico médico.`;
}

/**
 * Calcula a idade exata em dias corridos entre a data de nascimento (AAAA-MM-DD)
 * e a data da medição (AAAA-MM-DD). Retorna null se inválida ou negativa.
 */
export function calculateAgeInDays(
  birthDateIso: string | null | undefined,
  measuredOnIso: string | null | undefined,
): number | null {
  if (!birthDateIso || !measuredOnIso) return null;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(measuredOnIso)
  ) {
    return null;
  }
  const birthMs = Date.parse(`${birthDateIso}T00:00:00Z`);
  const measuredMs = Date.parse(`${measuredOnIso}T00:00:00Z`);
  if (Number.isNaN(birthMs) || Number.isNaN(measuredMs)) return null;
  const days = Math.round((measuredMs - birthMs) / 86_400_000);
  return days >= 0 ? days : null;
}

/**
 * Verificação suave de plausibilidade de digitação para 0–60 meses.
 * Nunca diagnostica nem bloqueia o registro: apenas solicita conferência de unidade/digitação.
 */
export function checkGrowthPlausibilityWarnings(params: {
  weightKg?: number | null;
  heightCm?: number | null;
  headCircumferenceCm?: number | null;
  ageInDays?: number | null;
}): string[] {
  const warnings: string[] = [];
  const { weightKg, heightCm, headCircumferenceCm, ageInDays } = params;
  const isWithin5Years =
    ageInDays === null || ageInDays === undefined || ageInDays <= 1856;

  if (weightKg !== null && weightKg !== undefined && isWithin5Years) {
    if (weightKg < 1.0 || weightKg > 35) {
      warnings.push(
        `Confira o peso informado (${formatWeightPtBr(weightKg)}): verifique se a unidade (kg ou g) e a vírgula estão corretas.`,
      );
    }
  }

  if (heightCm !== null && heightCm !== undefined && isWithin5Years) {
    if (heightCm < 35 || heightCm > 135) {
      warnings.push(
        `Confira o comprimento/altura informado (${formatCmPtBr(heightCm)}): verifique se o valor em centímetros está correto.`,
      );
    }
  }

  if (
    headCircumferenceCm !== null &&
    headCircumferenceCm !== undefined &&
    isWithin5Years
  ) {
    if (headCircumferenceCm < 25 || headCircumferenceCm > 60) {
      warnings.push(
        `Confira o perímetro cefálico informado (${formatCmPtBr(headCircumferenceCm)}): verifique se o valor em centímetros está correto.`,
      );
    }
  }

  return warnings;
}

export * from "./who/manifest";
export * from "./who/lms";
export * from "./vaccines/manifest";
export * from "./vaccines/catalog";
export * from "./vaccines/schedules";
export * from "./vaccines/engine";
export * from "./reports/filters";
export * from "./reports/analytics";
export * from "./events/editing";
export * from "./growth/deltas";



