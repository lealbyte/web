import type { FeedingUnit } from "@babycare/types";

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
