"use client";

import {
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Plus,
  Stethoscope,
  Trash2,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  APPOINTMENT_STATUS_LABELS_PT_BR,
  type AppointmentStatus,
  type BabyAppointmentRecord,
} from "@babycare/types";
import { createAppointmentSchema } from "@babycare/validation";
import {
  formatDateTimeBR,
  formatTimeBR,
  getLocalDateKey,
  localDateTimeToUtcIso,
} from "@babycare/domain";
import { EmptyState, FORM_INPUT_CLASS } from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface AppointmentsSectionProps {
  familyId: string;
  babyId: string;
  babyName: string;
  userId: string;
  timeZone: string;
  isAdmin: boolean;
  canCreate: boolean;
  canEditOwn: boolean;
  canEditAny: boolean;
  appointments: BabyAppointmentRecord[];
  onFeedback: (type: "success" | "error", text: string) => void;
}

function getDefaultFutureLocalDateTime(timeZone: string): string {
  const iso = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  return `${getLocalDateKey(iso, timeZone)}T${formatTimeBR(iso, timeZone)}`;
}

/**
 * Tela 20 — Agenda / Consultas (Colorido Premium).
 * Lista e criação de consultas/compromissos do bebê sem integração automática com calendário externo.
 */
export function AppointmentsSection({
  familyId,
  babyId,
  babyName,
  userId,
  timeZone,
  isAdmin,
  canCreate,
  canEditOwn,
  canEditAny,
  appointments,
  onFeedback,
}: AppointmentsSectionProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"upcoming" | "history" | "all">(
    "upcoming",
  );
  const [showForm, setShowForm] = useState(appointments.length === 0 && canCreate);

  const [title, setTitle] = useState("");
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    getDefaultFutureLocalDateTime(timeZone),
  );
  const [location, setLocation] = useState("");
  const [professionalName, setProfessionalName] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleAppointments = appointments.filter((item) => {
    if (filter === "upcoming") return item.status === "scheduled";
    if (filter === "history") return item.status !== "scheduled";
    return true;
  });

  function canModify(item: BabyAppointmentRecord): boolean {
    return (
      isAdmin ||
      canEditAny ||
      (item.created_by === userId && canEditOwn)
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let scheduledAtIso: string;
    try {
      scheduledAtIso = localDateTimeToUtcIso(scheduledLocal, timeZone);
    } catch {
      onFeedback("error", "Informe uma data e horário válidos para a consulta.");
      return;
    }

    const parsed = createAppointmentSchema.safeParse({
      familyId,
      babyId,
      title,
      scheduledAt: scheduledAtIso,
      location,
      professionalName,
      reminderEnabled,
      notes,
      idempotencyKey: crypto.randomUUID(),
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados da consulta.",
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.from("baby_appointments").insert({
        family_id: parsed.data.familyId,
        baby_id: parsed.data.babyId,
        title: parsed.data.title,
        scheduled_at: parsed.data.scheduledAt,
        location: parsed.data.location,
        professional_name: parsed.data.professionalName,
        reminder_enabled: parsed.data.reminderEnabled,
        notes: parsed.data.notes,
        idempotency_key: parsed.data.idempotencyKey,
        created_by: userId,
      });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setTitle("");
      setLocation("");
      setProfessionalName("");
      setNotes("");
      setReminderEnabled(false);
      setShowForm(false);
      onFeedback("success", "Consulta salva na agenda do bebê!");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao salvar a consulta.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateStatus(id: string, status: AppointmentStatus) {
    setBusyId(id);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("baby_appointments")
        .update({ status })
        .eq("id", id);
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      onFeedback(
        "success",
        `Consulta marcada como ${APPOINTMENT_STATUS_LABELS_PT_BR[status].toLowerCase()}.`,
      );
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao atualizar o status da consulta.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSoftDelete(id: string) {
    setBusyId(id);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("baby_appointments")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id);
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      setConfirmDeleteId(null);
      onFeedback("success", "Consulta removida da agenda (auditoria preservada).");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao remover a consulta.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
              <Calendar aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#172554]">
                Agenda e Consultas · {babyName}
              </h2>
              <p className="text-xs text-[#64748B]">
                Compromissos privados da família (fuso {timeZone})
              </p>
            </div>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#6D28D9]"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{showForm ? "Fechar formulário" : "Nova consulta"}</span>
            </button>
          )}
        </div>

        {/* Formulário curto de nova consulta */}
        {showForm && canCreate && (
          <form
            onSubmit={handleCreate}
            className="mt-4 space-y-3.5 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="appt-title"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Título da consulta / compromisso *
                </label>
                <input
                  id="appt-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Puericultura / Pediatra"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="appt-scheduled-at"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Data e horário *
                </label>
                <input
                  id="appt-scheduled-at"
                  type="datetime-local"
                  required
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="appt-location"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Local (opcional)
                </label>
                <input
                  id="appt-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ex.: Clínica Infantil Centro"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="appt-professional"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Profissional / especialidade (opcional)
                </label>
                <input
                  id="appt-professional"
                  type="text"
                  value={professionalName}
                  onChange={(e) => setProfessionalName(e.target.value)}
                  placeholder="Ex.: Dra. Ana (Pediatria)"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="appt-notes"
                className="block text-xs font-bold text-[#172554]"
              >
                Observação (opcional)
              </label>
              <input
                id="appt-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Levar caderneta e lista de dúvidas"
                className={`mt-1 ${FORM_INPUT_CLASS}`}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#172554]">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#7C3AED]"
              />
              <span>Destacar lembrete interno na agenda da família</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
                <Info aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
                <span>Sem integração com calendário externo sem consentimento.</span>
              </span>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 cursor-pointer rounded-2xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {saving ? "Salvando..." : "Salvar consulta"}
              </button>
            </div>
          </form>
        )}

        {/* Filtros */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#F3EEFF] p-1">
          {(
            [
              { id: "upcoming", label: "Próximas" },
              { id: "history", label: "Histórico" },
              { id: "all", label: "Todas" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-10 cursor-pointer rounded-xl px-2 text-xs font-extrabold transition ${
                filter === tab.id
                  ? "bg-[#7C3AED] text-white shadow-xs"
                  : "text-[#5B21B6] hover:bg-white/60"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Lista de consultas */}
        <div className="mt-4">
          {visibleAppointments.length === 0 ? (
            <EmptyState
              title="Nenhuma consulta nesta aba"
              description="Cadastre consultas de rotina ou retornos para manter pais e cuidadores alinhados."
              icon={<Calendar aria-hidden="true" className="h-6 w-6" />}
              actionLabel={
                canCreate && !showForm ? "Agendar consulta" : undefined
              }
              onAction={
                canCreate && !showForm ? () => setShowForm(true) : undefined
              }
            />
          ) : (
            <ul className="space-y-3">
              {visibleAppointments.map((item) => {
                const statusBadge =
                  item.status === "scheduled"
                    ? "bg-[#E0F2FE] text-[#0369A1]"
                    : item.status === "completed"
                      ? "bg-[#ECFDF5] text-[#059669]"
                      : "bg-slate-200 text-slate-700";
                const editable = canModify(item);

                return (
                  <li
                    key={item.id}
                    className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${statusBadge}`}
                          >
                            {APPOINTMENT_STATUS_LABELS_PT_BR[item.status]}
                          </span>
                          {item.reminder_enabled && item.status === "scheduled" && (
                            <span className="rounded-full bg-[#FEFCE8] px-2 py-0.5 text-[10px] font-bold text-[#A16207]">
                              Lembrete ativo
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm font-extrabold text-[#172554]">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#7C3AED] tabular-nums">
                          <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>
                            {formatDateTimeBR(item.scheduled_at, timeZone)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 space-y-1 text-xs text-[#64748B]">
                      {item.professional_name && (
                        <p className="flex items-center gap-1.5">
                          <Stethoscope
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#0284C7]"
                          />
                          <span>{item.professional_name}</span>
                        </p>
                      )}
                      {item.location && (
                        <p className="flex items-center gap-1.5">
                          <MapPin
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#0284C7]"
                          />
                          <span>{item.location}</span>
                        </p>
                      )}
                      {item.notes && (
                        <p className="rounded-xl bg-white px-2.5 py-1.5 text-[#475569]">
                          {item.notes}
                        </p>
                      )}
                      <p className="pt-1 text-[11px]">
                        Por <strong className="text-[#172554]">{item.author_name}</strong>
                      </p>
                    </div>

                    {editable && (
                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-2.5">
                        {item.status === "scheduled" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() =>
                                handleUpdateStatus(item.id, "completed")
                              }
                              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-white px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-[#ECFDF5] disabled:opacity-60"
                            >
                              <CheckCircle2
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                              />
                              <span>Concluir</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() =>
                                handleUpdateStatus(item.id, "canceled")
                              }
                              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-bold text-[#64748B] hover:bg-white disabled:opacity-60"
                            >
                              <XCircle
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                              />
                              <span>Cancelar</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId(
                              confirmDeleteId === item.id ? null : item.id,
                            )
                          }
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    )}

                    {confirmDeleteId === item.id && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
                        <span className="font-bold text-red-800">
                          Remover esta consulta da agenda?
                        </span>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleSoftDelete(item.id)}
                          className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1 font-bold text-white"
                        >
                          {busyId === item.id ? "Removendo..." : "Confirmar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3 py-1 font-bold text-[#172554]"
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
        </div>
      </div>
    </section>
  );
}
