"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  SLEEP_TYPE_LABELS_PT_BR,
  type BabyRecord,
  type FamilyPermissions,
  type SleepEventRecord,
  type SleepType,
} from "@babycare/types";
import { recordSleepSchema } from "@babycare/validation";
import {
  formatDateTimeBR,
  formatDurationPtBr,
  formatTimeBR,
  sumCompletedSleepSeconds,
} from "@babycare/domain";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface SleepSectionProps {
  familyId: string;
  baby: BabyRecord;
  userId: string;
  permissions: FamilyPermissions;
  isAdmin: boolean;
  timeZone: string;
  sleepEvents: SleepEventRecord[];
  onFeedback: (type: "success" | "error", text: string) => void;
}

function getDefaultLocalDateTime(offsetMinutes = 0): string {
  const date = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function SleepSection({
  familyId,
  baby,
  userId,
  permissions,
  isAdmin,
  timeZone,
  sleepEvents,
  onFeedback,
}: SleepSectionProps) {
  const router = useRouter();
  const activeSleep = sleepEvents.find((s) => s.ended_at === null) ?? null;
  const completedSleeps = sleepEvents.filter((s) => s.ended_at !== null);

  const totalCompletedSeconds = sumCompletedSleepSeconds(
    completedSleeps.map((s) => ({
      startedAt: s.occurred_at,
      endedAt: s.ended_at,
    })),
  );
  const napCount = completedSleeps.filter((s) => s.sleep_type === "nap").length;
  const nightCount = completedSleeps.filter(
    (s) => s.sleep_type === "night",
  ).length;

  // Iniciar sono agora
  const [quickSleepType, setQuickSleepType] = useState<SleepType>("nap");
  const [quickLocation, setQuickLocation] = useState("");
  const [startingSleep, setStartingSleep] = useState(false);

  // Encerrar sono em aberto
  const [finishNotes, setFinishNotes] = useState("");
  const [finishingSleep, setFinishingSleep] = useState(false);

  // Registro retroativo
  const [showRetroForm, setShowRetroForm] = useState(false);
  const [retroStart, setRetroStart] = useState(() => getDefaultLocalDateTime(-60));
  const [retroEnd, setRetroEnd] = useState(() => getDefaultLocalDateTime(0));
  const [retroType, setRetroType] = useState<SleepType>("nap");
  const [retroLocation, setRetroLocation] = useState("");
  const [retroNotes, setRetroNotes] = useState("");
  const [savingRetro, setSavingRetro] = useState(false);

  // Exclusão lógica com confirmação
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const babyDisplayName = baby.nickname
    ? `${baby.name} (${baby.nickname})`
    : baby.name;

  async function handleStartSleepNow() {
    setStartingSleep(true);
    try {
      const startedAtUtc = new Date().toISOString();
      const idempotencyKey = crypto.randomUUID();

      const parsed = recordSleepSchema.safeParse({
        familyId,
        babyId: baby.id,
        startedAt: startedAtUtc,
        endedAt: null,
        sleepType: quickSleepType,
        location: quickLocation,
        notes: null,
        idempotencyKey,
      });

      if (!parsed.success) {
        onFeedback(
          "error",
          parsed.error.issues[0]?.message ?? "Não foi possível iniciar o sono.",
        );
        return;
      }

      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("record_sleep_event", {
        p_family_id: parsed.data.familyId,
        p_baby_id: parsed.data.babyId,
        p_started_at: parsed.data.startedAt,
        p_ended_at: null,
        p_sleep_type: parsed.data.sleepType,
        p_location: parsed.data.location,
        p_notes: null,
        p_idempotency_key: parsed.data.idempotencyKey,
      });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setQuickLocation("");
      onFeedback("success", `Sono iniciado para ${baby.name}.`);
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao iniciar o registro de sono.");
    } finally {
      setStartingSleep(false);
    }
  }

  async function handleFinishActiveSleep() {
    if (!activeSleep) return;
    setFinishingSleep(true);
    try {
      const endedAtUtc = new Date().toISOString();
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("finish_sleep_event", {
        p_event_id: activeSleep.id,
        p_ended_at: endedAtUtc,
        p_notes: finishNotes.trim() ? finishNotes.trim() : null,
      });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setFinishNotes("");
      onFeedback("success", `Sono de ${baby.name} encerrado e salvo!`);
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao encerrar o sono.");
    } finally {
      setFinishingSleep(false);
    }
  }

  async function handleRetroSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const startDate = new Date(retroStart);
    const endDate = new Date(retroEnd);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      onFeedback("error", "Informe datas e horários válidos de início e término.");
      return;
    }

    const parsed = recordSleepSchema.safeParse({
      familyId,
      babyId: baby.id,
      startedAt: startDate.toISOString(),
      endedAt: endDate.toISOString(),
      sleepType: retroType,
      location: retroLocation,
      notes: retroNotes,
      idempotencyKey: crypto.randomUUID(),
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os horários informados.",
      );
      return;
    }

    setSavingRetro(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("record_sleep_event", {
        p_family_id: parsed.data.familyId,
        p_baby_id: parsed.data.babyId,
        p_started_at: parsed.data.startedAt,
        p_ended_at: parsed.data.endedAt,
        p_sleep_type: parsed.data.sleepType,
        p_location: parsed.data.location,
        p_notes: parsed.data.notes,
        p_idempotency_key: parsed.data.idempotencyKey,
      });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setRetroLocation("");
      setRetroNotes("");
      setShowRetroForm(false);
      onFeedback("success", "Sono retroativo registrado com sucesso!");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao registrar sono retroativo.");
    } finally {
      setSavingRetro(false);
    }
  }

  async function handleConfirmDelete(eventId: string) {
    setDeletingId(eventId);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("soft_delete_baby_event", {
        p_event_id: eventId,
      });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setConfirmDeleteId(null);
      onFeedback("success", "Registro de sono removido da linha do tempo (mantido em auditoria).");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao remover o registro.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Resumo de sono concluído */}
      <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#1f2933]">
              Sono — {babyDisplayName}
            </h2>
            <p className="mt-0.5 text-xs text-[#52606d]">
              Períodos em andamento não entram no total concluído.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              activeSleep
                ? "bg-indigo-100 text-indigo-900"
                : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {activeSleep ? "Dormindo agora" : "Acordado(a)"}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-3.5">
            <dt className="text-xs font-medium text-[#52606d]">
              Total concluído (recentes)
            </dt>
            <dd className="mt-1 text-lg font-bold text-[#1f2933]">
              {totalCompletedSeconds > 0
                ? formatDurationPtBr(totalCompletedSeconds)
                : "0min"}
            </dd>
          </div>
          <div className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-3.5">
            <dt className="text-xs font-medium text-[#52606d]">Sonecas</dt>
            <dd className="mt-1 text-lg font-bold text-[#1f2933]">{napCount}</dd>
          </div>
          <div className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-3.5">
            <dt className="text-xs font-medium text-[#52606d]">
              Sonos noturnos
            </dt>
            <dd className="mt-1 text-lg font-bold text-[#1f2933]">
              {nightCount}
            </dd>
          </div>
        </dl>
      </section>

      {/* Ação rápida de sono (apenas para quem tem permissão de criar) */}
      {permissions.canCreateEvents && (
        <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
          {activeSleep ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
                  Sono em andamento
                </p>
                <p className="mt-1 text-base font-bold text-indigo-950">
                  {SLEEP_TYPE_LABELS_PT_BR[activeSleep.sleep_type]} iniciada às{" "}
                  {formatTimeBR(activeSleep.occurred_at, timeZone)}
                </p>
                <p className="mt-1 text-xs text-indigo-900">
                  Início completo:{" "}
                  {formatDateTimeBR(activeSleep.occurred_at, timeZone)}
                  {activeSleep.location ? ` · Local: ${activeSleep.location}` : ""}
                  {" · "}Registrado por {activeSleep.author_name}
                </p>
              </div>

              <div>
                <label
                  htmlFor="finishNotes"
                  className="block text-xs font-medium text-[#52606d]"
                >
                  Observação ao acordar (opcional)
                </label>
                <input
                  id="finishNotes"
                  type="text"
                  value={finishNotes}
                  onChange={(e) => setFinishNotes(e.target.value)}
                  placeholder="Ex.: Acordou tranquilo(a)"
                  className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <button
                type="button"
                disabled={finishingSleep}
                onClick={handleFinishActiveSleep}
                className="w-full cursor-pointer rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60 sm:w-auto"
              >
                {finishingSleep
                  ? "Encerrando sono..."
                  : "Acordou — Encerrar sono agora"}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-[#1f2933]">
                Registrar sono em poucos toques
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="quickSleepType"
                    className="block text-xs font-medium text-[#52606d]"
                  >
                    Tipo de sono
                  </label>
                  <select
                    id="quickSleepType"
                    value={quickSleepType}
                    onChange={(e) =>
                      setQuickSleepType(e.target.value as SleepType)
                    }
                    className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                  >
                    <option value="nap">Soneca</option>
                    <option value="night">Sono noturno</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="quickLocation"
                    className="block text-xs font-medium text-[#52606d]"
                  >
                    Local (opcional)
                  </label>
                  <input
                    id="quickLocation"
                    type="text"
                    value={quickLocation}
                    onChange={(e) => setQuickLocation(e.target.value)}
                    placeholder="Ex.: Berço, carrinho, colo"
                    className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={startingSleep}
                  onClick={handleStartSleepNow}
                  className="cursor-pointer rounded-xl bg-[#2e6f6d] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:opacity-60"
                >
                  {startingSleep ? "Iniciando..." : "Iniciar sono agora"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowRetroForm((prev) => !prev)}
                  className="cursor-pointer rounded-xl border border-[#d6cfc4] bg-white px-4 py-3 text-sm font-semibold text-[#1f2933] hover:bg-[#faf8f5]"
                >
                  {showRetroForm
                    ? "Fechar registro retroativo"
                    : "Registrar sono já concluído"}
                </button>
              </div>
            </div>
          )}

          {/* Registro retroativo (funciona inclusive cruzando meia-noite) */}
          {!activeSleep && showRetroForm && (
            <form
              onSubmit={handleRetroSubmit}
              className="mt-5 grid grid-cols-1 gap-4 border-t border-[#e5e0d8] pt-5 sm:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="retroStart"
                  className="block text-xs font-medium text-[#1f2933]"
                >
                  Início do sono *
                </label>
                <input
                  id="retroStart"
                  type="datetime-local"
                  required
                  value={retroStart}
                  onChange={(e) => setRetroStart(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <div>
                <label
                  htmlFor="retroEnd"
                  className="block text-xs font-medium text-[#1f2933]"
                >
                  Término do sono *
                </label>
                <input
                  id="retroEnd"
                  type="datetime-local"
                  required
                  value={retroEnd}
                  onChange={(e) => setRetroEnd(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <div>
                <label
                  htmlFor="retroType"
                  className="block text-xs font-medium text-[#1f2933]"
                >
                  Tipo
                </label>
                <select
                  id="retroType"
                  value={retroType}
                  onChange={(e) => setRetroType(e.target.value as SleepType)}
                  className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                >
                  <option value="nap">Soneca</option>
                  <option value="night">Sono noturno</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="retroLocation"
                  className="block text-xs font-medium text-[#1f2933]"
                >
                  Local (opcional)
                </label>
                <input
                  id="retroLocation"
                  type="text"
                  value={retroLocation}
                  onChange={(e) => setRetroLocation(e.target.value)}
                  placeholder="Ex.: Berço"
                  className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="retroNotes"
                  className="block text-xs font-medium text-[#1f2933]"
                >
                  Observação (opcional)
                </label>
                <input
                  id="retroNotes"
                  type="text"
                  value={retroNotes}
                  onChange={(e) => setRetroNotes(e.target.value)}
                  placeholder="Ex.: Dormiu bem após o banho"
                  className="mt-1 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingRetro}
                  className="cursor-pointer rounded-xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#245957] disabled:opacity-60"
                >
                  {savingRetro ? "Salvando..." : "Salvar sono concluído"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Histórico cronológico de sono */}
      <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#1f2933]">
          Histórico de sono ({sleepEvents.length})
        </h3>

        {sleepEvents.length === 0 ? (
          <p className="mt-3 text-sm text-[#52606d]">
            Nenhum sono registrado ainda para {baby.name}.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {sleepEvents.map((item) => {
              const canDelete =
                isAdmin ||
                permissions.canEditAnyEvent ||
                (item.created_by === userId && permissions.canEditOwnEvents);
              const isConfirming = confirmDeleteId === item.id;

              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#1f2933]">
                          {SLEEP_TYPE_LABELS_PT_BR[item.sleep_type]}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            item.ended_at === null
                              ? "bg-indigo-100 text-indigo-900"
                              : "bg-white text-[#2e6f6d] ring-1 ring-[#d6cfc4]"
                          }`}
                        >
                          {item.ended_at === null
                            ? "Em andamento"
                            : item.duration_seconds !== null
                              ? formatDurationPtBr(item.duration_seconds)
                              : "Concluído"}
                        </span>
                      </div>

                      <p className="mt-1 text-[#1f2933]">
                        Início: {formatDateTimeBR(item.occurred_at, timeZone)}
                        {item.ended_at
                          ? ` · Término: ${formatDateTimeBR(item.ended_at, timeZone)}`
                          : ""}
                      </p>

                      {item.location && (
                        <p className="mt-0.5 text-[#52606d]">
                          Local: {item.location}
                        </p>
                      )}
                      {item.notes && (
                        <p className="mt-0.5 text-[#52606d]">
                          Obs.: {item.notes}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-[#52606d]">
                        Registrado por{" "}
                        <strong className="text-[#1f2933]">
                          {item.author_name}
                        </strong>{" "}
                        em {formatDateTimeBR(item.created_at, timeZone)}
                      </p>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(isConfirming ? null : item.id)
                        }
                        className="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Excluir
                      </button>
                    )}
                  </div>

                  {isConfirming && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e5e0d8] pt-2.5">
                      <span className="font-medium text-red-800">
                        Confirmar exclusão deste registro de sono?
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleConfirmDelete(item.id)}
                        className="cursor-pointer rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        {deletingId === item.id ? "Excluindo..." : "Confirmar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded-lg border border-[#d6cfc4] bg-white px-3 py-1 font-semibold text-[#1f2933]"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
