"use client";

import { Clock, CloudSun, MapPin, Moon, Square, User } from "lucide-react";
import { useEffect, useState } from "react";
import {
  SLEEP_TYPE_LABELS_PT_BR,
  type SleepType,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  calculateCompletedSleepSeconds,
  formatDurationPtBr,
  formatTimeBR,
  localDateTimeToUtcIso,
} from "@babycare/domain";
import { FORM_INPUT_CLASS } from "@/components/ui";

const QUICK_SLEEP_LOCATIONS = ["Berço", "Carrinho", "Colo", "Cama"] as const;

interface SleepIllustrationProps {
  isSleeping: boolean;
}

function SleepIllustration({ isSleeping }: SleepIllustrationProps) {
  return (
    <div
      aria-hidden="true"
      className="relative flex items-center justify-center overflow-hidden rounded-[22px] bg-gradient-to-br from-[#F3EEFF] via-[#EDE9FE] to-[#E0E7FF] px-4 py-4"
    >
      <svg
        viewBox="0 0 240 88"
        className="h-20 w-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Nuvem traseira lilás */}
        <path
          d="M44 68C32 68 23 59 23 48C23 38 30 30 40 28C45 16 58 8 73 8C87 8 99 15 105 26C110 22 117 20 124 20C140 20 153 31 155 46C166 47 175 56 175 67C175 68 175 68 175 68H44Z"
          fill="#C4B5FD"
          fillOpacity="0.55"
        />
        <path
          d="M72 74C61 74 52 66 52 56C52 47 59 39 68 38C73 27 84 20 98 20C111 20 122 27 127 37C132 34 138 32 145 32C159 32 171 42 173 55C183 56 191 64 191 74H72Z"
          fill="#A78BFA"
          fillOpacity="0.45"
        />
        {/* Lua crescente amarela acolhedora */}
        <path
          d="M126 16C111 16 99 28 99 43C99 58 111 70 126 70C136 70 145 64 150 56C146 57 142 58 138 58C124 58 113 47 113 33C113 26 116 20 121 16C123 16 124 16 126 16Z"
          fill="#FACC15"
        />
        <circle cx="115" cy="48" r="2.5" fill="#F59E0B" />
        {/* Estrelinhas suaves */}
        <circle cx="58" cy="24" r="3" fill="#FACC15" />
        <circle cx="176" cy="26" r="2.5" fill="#7C3AED" fillOpacity="0.6" />
        <circle cx="194" cy="40" r="3" fill="#FACC15" />
        <circle cx="46" cy="48" r="2" fill="#7C3AED" fillOpacity="0.5" />
        {/* Zzz suave quando dormindo */}
        {isSleeping && (
          <g fill="#7C3AED" fontFamily="system-ui, sans-serif" fontWeight="800">
            <text x="148" y="34" fontSize="13">
              Z
            </text>
            <text x="159" y="25" fontSize="11" opacity="0.8">
              z
            </text>
            <text x="168" y="18" fontSize="9" opacity="0.6">
              z
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

interface TodaySleepHistoryProps {
  todaySleepEvents: TimelineEventRecord[];
  timeZone: string;
  nowMs: number | null;
}

function TodaySleepHistory({
  todaySleepEvents,
  timeZone,
  nowMs,
}: TodaySleepHistoryProps) {
  return (
    <div className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-[#172554]">
          Histórico de sono de hoje
        </p>
        <span className="text-[11px] font-semibold text-[#64748B]">
          {todaySleepEvents.length}{" "}
          {todaySleepEvents.length === 1 ? "registro" : "registros"}
        </span>
      </div>

      {todaySleepEvents.length === 0 ? (
        <p className="mt-2 text-xs text-[#64748B]">
          Nenhum sono registrado hoje ainda.
        </p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {todaySleepEvents.slice(0, 5).map((ev) => {
            const isOpen = (ev.sleep?.ended_at ?? ev.ended_at) === null;
            const liveSec =
              isOpen && nowMs !== null
                ? Math.max(
                    0,
                    Math.floor((nowMs - Date.parse(ev.occurred_at)) / 1000),
                  )
                : (ev.sleep?.duration_seconds ?? 0);
            const label = SLEEP_TYPE_LABELS_PT_BR[ev.sleep?.sleep_type ?? "nap"];

            return (
              <li
                key={ev.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs ${
                  isOpen
                    ? "border-[#C4B5FD] bg-[#F3EEFF]"
                    : "border-[#E2E8F0] bg-white"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                      isOpen
                        ? "bg-[#7C3AED] text-white"
                        : "bg-[#EDE9FE] text-[#7C3AED]"
                    }`}
                  >
                    <Moon aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#172554]">
                      <span className="tabular-nums">
                        {formatTimeBR(ev.occurred_at, timeZone)}
                      </span>
                      {" – "}
                      <span className="tabular-nums">
                        {ev.ended_at
                          ? formatTimeBR(ev.ended_at, timeZone)
                          : "em andamento"}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-[#64748B]">
                      {label}
                      {ev.sleep?.location ? ` · ${ev.sleep.location}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                    isOpen
                      ? "bg-[#7C3AED] text-white"
                      : "bg-[#F3EEFF] text-[#6D28D9]"
                  }`}
                >
                  {isOpen && nowMs === null
                    ? "ativo"
                    : formatDurationPtBr(liveSec)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface ActiveSleepSectionProps {
  babyName: string;
  activeSleep: TimelineEventRecord;
  todaySleepEvents: TimelineEventRecord[];
  timeZone: string;
  notes: string;
  saving: boolean;
  onNotesChange: (value: string) => void;
  onFinishSleep: () => void;
}

/**
 * Tela 08 (Modo Finalizar) — Cronômetro ao vivo em roxo/lilás + botão coral "Registrar despertar".
 */
export function ActiveSleepSection({
  babyName,
  activeSleep,
  todaySleepEvents,
  timeZone,
  notes,
  saving,
  onNotesChange,
  onFinishSleep,
}: ActiveSleepSectionProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const elapsedSeconds =
    nowMs !== null
      ? Math.max(0, Math.floor((nowMs - Date.parse(activeSleep.occurred_at)) / 1000))
      : 0;
  const sleepTypeLabel =
    SLEEP_TYPE_LABELS_PT_BR[activeSleep.sleep?.sleep_type ?? "nap"];

  return (
    <div className="mt-4 space-y-4">
      <SleepIllustration isSleeping={true} />

      <div className="rounded-[22px] border border-[#DDD6FE] bg-[#FAF8FF] p-4 text-center">
        <p className="text-xs font-bold text-[#64748B]">
          {babyName} está dormindo há
        </p>
        <p className="mt-1 text-3xl font-extrabold tracking-tight text-[#7C3AED] tabular-nums">
          {nowMs !== null ? formatDurationPtBr(elapsedSeconds) : "em andamento"}
        </p>

        <div className="mt-3.5 space-y-2 rounded-2xl border border-[#EDE9FE] bg-white p-3 text-left text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#64748B]">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Início do sono</span>
            </span>
            <strong className="font-extrabold text-[#172554] tabular-nums">
              {formatTimeBR(activeSleep.occurred_at, timeZone)}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#64748B]">
              <Moon aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Tipo / local</span>
            </span>
            <strong className="truncate font-bold text-[#172554]">
              {sleepTypeLabel}
              {activeSleep.sleep?.location
                ? ` · ${activeSleep.sleep.location}`
                : ""}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#64748B]">
              <User aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Registrado por</span>
            </span>
            <strong className="truncate font-bold text-[#172554]">
              {activeSleep.author_name}
            </strong>
          </div>
        </div>
      </div>

      <div>
        <label
          htmlFor="sheet-wake-notes"
          className="block text-xs font-bold text-[#172554]"
        >
          Observação ao acordar (opcional)
        </label>
        <input
          id="sheet-wake-notes"
          type="text"
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Ex.: Acordou bem disposto(a)"
          className={`mt-1.5 ${FORM_INPUT_CLASS}`}
        />
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={onFinishSleep}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FB7185] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#F43F5E] disabled:opacity-60"
      >
        <Square aria-hidden="true" className="h-4 w-4 fill-current" />
        <span>{saving ? "Encerrando..." : "Registrar despertar"}</span>
      </button>

      <TodaySleepHistory
        todaySleepEvents={todaySleepEvents}
        timeZone={timeZone}
        nowMs={nowMs}
      />
    </div>
  );
}

interface SleepFormSectionProps {
  sleepMode: "now" | "retro";
  sleepType: SleepType;
  sleepLocation: string;
  sleepStartLocal: string;
  sleepEndLocal: string;
  timeZone: string;
  todaySleepEvents: TimelineEventRecord[];
  isEditing?: boolean;
  onSleepModeChange: (mode: "now" | "retro") => void;
  onSleepTypeChange: (type: SleepType) => void;
  onSleepLocationChange: (loc: string) => void;
  onSleepStartLocalChange: (val: string) => void;
  onSleepEndLocalChange: (val: string) => void;
}

/**
 * Tela 08 (Modos Iniciar, Manual e Edição) — Paleta roxo/lilás, prévia de duração e histórico do dia.
 */
export function SleepFormSection({
  sleepMode,
  sleepType,
  sleepLocation,
  sleepStartLocal,
  sleepEndLocal,
  timeZone,
  todaySleepEvents,
  isEditing = false,
  onSleepModeChange,
  onSleepTypeChange,
  onSleepLocationChange,
  onSleepStartLocalChange,
  onSleepEndLocalChange,
}: SleepFormSectionProps) {
  // Calcula prévia da duração no modo manual/concluído (suporta atravessar meia-noite e alerta duração negativa)
  let manualDurationPreview: { text: string; isError: boolean } | null = null;
  if (sleepMode === "retro" && sleepStartLocal && sleepEndLocal) {
    try {
      const startIso = localDateTimeToUtcIso(sleepStartLocal, timeZone);
      const endIso = localDateTimeToUtcIso(sleepEndLocal, timeZone);
      const seconds = calculateCompletedSleepSeconds({
        startedAt: startIso,
        endedAt: endIso,
      });
      if (seconds !== null) {
        manualDurationPreview = {
          text: `Duração calculada: ${formatDurationPtBr(seconds)}`,
          isError: false,
        };
      }
    } catch {
      manualDurationPreview = {
        text: "O horário de término precisa ser igual ou posterior ao início.",
        isError: true,
      };
    }
  }

  return (
    <div className="space-y-4">
      <SleepIllustration isSleeping={isEditing && sleepMode === "now"} />

      {/* Alternância Iniciar agora / Em andamento vs Registro manual / Sono concluído */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F3EEFF] p-1">
        <button
          type="button"
          aria-pressed={isEditing ? sleepMode === "retro" : sleepMode === "now"}
          onClick={() => onSleepModeChange(isEditing ? "retro" : "now")}
          className={`min-h-11 cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold transition ${
            (isEditing ? sleepMode === "retro" : sleepMode === "now")
              ? "bg-[#7C3AED] text-white shadow-xs"
              : "text-[#5B21B6] hover:bg-white/60"
          }`}
        >
          {isEditing ? "Sono concluído" : "Começou agora"}
        </button>
        <button
          type="button"
          aria-pressed={isEditing ? sleepMode === "now" : sleepMode === "retro"}
          onClick={() => onSleepModeChange(isEditing ? "now" : "retro")}
          className={`min-h-11 cursor-pointer rounded-xl px-3 py-2 text-xs font-extrabold transition ${
            (isEditing ? sleepMode === "now" : sleepMode === "retro")
              ? "bg-[#7C3AED] text-white shadow-xs"
              : "text-[#5B21B6] hover:bg-white/60"
          }`}
        >
          {isEditing ? "Em andamento" : "Registro manual"}
        </button>
      </div>

      {/* Horários no modo manual ou edição */}
      {(isEditing || sleepMode === "retro") && (
        <div className="space-y-2.5 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-3.5">
          <div
            className={`grid grid-cols-1 gap-3 ${sleepMode === "retro" ? "sm:grid-cols-2" : ""}`}
          >
            <div>
              <label
                htmlFor="sleep-start-local"
                className="block text-xs font-bold text-[#172554]"
              >
                Início *
              </label>
              <input
                id="sleep-start-local"
                type="datetime-local"
                required
                value={sleepStartLocal}
                onChange={(e) => onSleepStartLocalChange(e.target.value)}
                className={`mt-1 ${FORM_INPUT_CLASS}`}
              />
            </div>
            {sleepMode === "retro" && (
              <div>
                <label
                  htmlFor="sleep-end-local"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Término *
                </label>
                <input
                  id="sleep-end-local"
                  type="datetime-local"
                  required
                  value={sleepEndLocal}
                  onChange={(e) => onSleepEndLocalChange(e.target.value)}
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            )}
          </div>

          {sleepMode === "now" && isEditing && (
            <p className="rounded-xl bg-[#EDE9FE] px-3 py-1.5 text-xs font-semibold text-[#5B21B6]">
              Este sono permanecerá em andamento (sem horário de término) até ser
              encerrado.
            </p>
          )}

          {manualDurationPreview && (
            <p
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                manualDurationPreview.isError
                  ? "bg-red-50 text-red-700"
                  : "bg-[#EDE9FE] text-[#5B21B6]"
              }`}
            >
              {manualDurationPreview.text}
            </p>
          )}
        </div>
      )}

      {/* Tipo de sono em cards visuais */}
      <div>
        <span className="block text-xs font-bold text-[#172554]">
          Tipo de sono
        </span>
        <div className="mt-1.5 grid grid-cols-2 gap-2.5">
          {(
            [
              {
                value: "nap" as const,
                label: "Soneca",
                hint: "Durante o dia",
                Icon: CloudSun,
              },
              {
                value: "night" as const,
                label: "Sono noturno",
                hint: "Período da noite",
                Icon: Moon,
              },
            ] as const
          ).map(({ value, label, hint, Icon }) => {
            const active = sleepType === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => onSleepTypeChange(value)}
                className={`flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                  active
                    ? "border-[#7C3AED] bg-[#F3EEFF] text-[#5B21B6] ring-2 ring-[#7C3AED]/15"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#C4B5FD]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    active
                      ? "bg-[#7C3AED] text-white"
                      : "bg-white text-[#7C3AED]"
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-extrabold">
                    {label}
                  </span>
                  <span className="block truncate text-[11px] text-[#64748B]">
                    {hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Local com atalhos rápidos + campo livre */}
      <div>
        <label
          htmlFor="sleep-location-input"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172554]"
        >
          <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
          <span>Local (opcional)</span>
        </label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {QUICK_SLEEP_LOCATIONS.map((place) => {
            const active = sleepLocation === place;
            return (
              <button
                key={place}
                type="button"
                onClick={() => onSleepLocationChange(active ? "" : place)}
                className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs font-bold transition ${
                  active
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#C4B5FD] hover:text-[#172554]"
                }`}
              >
                {place}
              </button>
            );
          })}
        </div>
        <input
          id="sleep-location-input"
          type="text"
          value={sleepLocation}
          onChange={(e) => onSleepLocationChange(e.target.value)}
          placeholder="Ou digite outro local (ex.: Quarto dos pais)"
          className={`mt-2 ${FORM_INPUT_CLASS}`}
        />
      </div>

      {!isEditing && todaySleepEvents.length > 0 && (
        <TodaySleepHistory
          todaySleepEvents={todaySleepEvents}
          timeZone={timeZone}
          nowMs={null}
        />
      )}
    </div>
  );
}
