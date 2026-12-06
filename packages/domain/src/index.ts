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
