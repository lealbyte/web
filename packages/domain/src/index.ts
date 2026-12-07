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
 * Calcula descrição simples de idade em pt-BR a partir da data de nascimento (AAAA-MM-DD).
 */
export function formatBabyAgePtBr(
  birthDateIso: string,
  referenceDate: Date = new Date(),
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateIso);
  if (!match) {
    throw new Error("Data de nascimento inválida.");
  }
  const birthYear = Number(match[1]);
  const birthMonth = Number(match[2]) - 1;
  const birthDay = Number(match[3]);

  const birthUtc = Date.UTC(birthYear, birthMonth, birthDay);
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );

  if (refUtc < birthUtc) {
    return "Recém-nascido";
  }

  const diffDays = Math.floor((refUtc - birthUtc) / 86_400_000);
  if (diffDays < 30) {
    return diffDays === 1 ? "1 dia" : `${diffDays} dias`;
  }

  let totalMonths =
    (referenceDate.getUTCFullYear() - birthYear) * 12 +
    (referenceDate.getUTCMonth() - birthMonth);
  if (referenceDate.getUTCDate() < birthDay) {
    totalMonths -= 1;
  }

  if (totalMonths < 12) {
    return totalMonths === 1 ? "1 mês" : `${totalMonths} meses`;
  }

  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  const yearLabel = years === 1 ? "1 ano" : `${years} anos`;
  if (remMonths === 0) {
    return yearLabel;
  }
  const monthLabel = remMonths === 1 ? "1 mês" : `${remMonths} meses`;
  return `${yearLabel} e ${monthLabel}`;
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
