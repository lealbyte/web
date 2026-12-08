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
  BRAZILIAN_UFS,
  type AppointmentStatus,
  type BabyAppointmentRecord,
  type BrazilianUf,
  type DoctorRecord,
} from "@babycare/types";
import { createAppointmentSchema, doctorSchema } from "@babycare/validation";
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
  canManageDoctors: boolean;
  doctors: DoctorRecord[];
  appointments: BabyAppointmentRecord[];
  onFeedback: (type: "success" | "error", text: string) => void;
}

function getDefaultFutureLocalDateTime(timeZone: string): string {
  const iso = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
  return `${getLocalDateKey(iso, timeZone)}T${formatTimeBR(iso, timeZone)}`;
}

/**
 * Tela 20 — Agenda / Consultas (Colorido Premium).
 * Lista e criação de consultas/compromissos do bebê com vínculo opcional ao cadastro de médicos
 * e cadastro inline de novo médico sem perder os dados já preenchidos.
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
  canManageDoctors,
  doctors,
  appointments,
  onFeedback,
}: AppointmentsSectionProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"upcoming" | "history" | "all">(
    "upcoming",
  );
  const [showForm, setShowForm] = useState(appointments.length === 0 && canCreate);

  // Lista local mesclada com recém-cadastrados inline para seleção imediata sem perder o formulário
  const [inlineDoctors, setInlineDoctors] = useState<DoctorRecord[]>([]);
  const activeDoctors = [
    ...doctors.filter((d) => d.is_active),
    ...inlineDoctors.filter(
      (d) => d.is_active && !doctors.some((existing) => existing.id === d.id),
    ),
  ];

  const [title, setTitle] = useState("");
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    getDefaultFutureLocalDateTime(timeZone),
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [location, setLocation] = useState("");
  const [professionalName, setProfessionalName] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Cadastro rápido inline de médico (sem limpar os campos da consulta)
  const [showQuickDoctor, setShowQuickDoctor] = useState(false);
  const [quickDocName, setQuickDocName] = useState("");
  const [quickDocCrm, setQuickDocCrm] = useState("");
  const [quickDocUf, setQuickDocUf] = useState<BrazilianUf | "">("");
  const [quickDocSpecialty, setQuickDocSpecialty] = useState("Pediatria");
  const [quickDocClinic, setQuickDocClinic] = useState("");
  const [quickDocPhone, setQuickDocPhone] = useState("");
  const [quickDocEmail, setQuickDocEmail] = useState("");
  const [savingQuickDoctor, setSavingQuickDoctor] = useState(false);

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

  function handleSelectDoctor(doctorId: string) {
    setSelectedDoctorId(doctorId);
    const chosen = activeDoctors.find((d) => d.id === doctorId);
    if (chosen) {
      setProfessionalName(
        chosen.specialty
          ? `${chosen.full_name} (${chosen.specialty})`
          : chosen.full_name,
      );
      if (!location.trim() && chosen.clinic_name) {
        setLocation(chosen.clinic_name);
      }
    }
  }

  async function handleSaveQuickDoctor() {
    const parsed = doctorSchema.safeParse({
      familyId,
      fullName: quickDocName,
      crmNumber: quickDocCrm,
      crmState: quickDocUf,
      specialty: quickDocSpecialty,
      clinicName: quickDocClinic,
      phone: quickDocPhone,
      email: quickDocEmail,
      notes: "",
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados do médico.",
      );
      return;
    }

    setSavingQuickDoctor(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase
        .from("doctors")
        .insert({
          family_id: parsed.data.familyId,
          full_name: parsed.data.fullName,
          crm_number: parsed.data.crmNumber,
          crm_state: parsed.data.crmState,
          specialty: parsed.data.specialty,
          clinic_name: parsed.data.clinicName,
          phone: parsed.data.phone,
          email: parsed.data.email,
          notes: null,
          is_active: true,
          created_by: userId,
        })
        .select("*")
        .single();

      if (error) {
        if (error.message.includes("uq_doctors_active_crm_per_family")) {
          onFeedback(
            "error",
            "Já existe um médico ativo cadastrado com este CRM e UF.",
          );
          return;
        }
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      const created = data as DoctorRecord;
      setInlineDoctors((prev) => [...prev, created]);
      setSelectedDoctorId(created.id);
      setProfessionalName(
        created.specialty
          ? `${created.full_name} (${created.specialty})`
          : created.full_name,
      );
      if (!location.trim() && created.clinic_name) {
        setLocation(created.clinic_name);
      }
      setQuickDocName("");
      setQuickDocCrm("");
      setQuickDocUf("");
      setQuickDocClinic("");
      setQuickDocPhone("");
      setQuickDocEmail("");
      setShowQuickDoctor(false);
      onFeedback(
        "success",
        "Médico cadastrado e selecionado na consulta!",
      );
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao cadastrar o médico.");
    } finally {
      setSavingQuickDoctor(false);
    }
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
      doctorId: selectedDoctorId || null,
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
        doctor_id: parsed.data.doctorId,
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
      setSelectedDoctorId("");
      setLocation("");
      setProfessionalName("");
      setNotes("");
      setReminderEnabled(false);
      setShowQuickDoctor(false);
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

            {/* Seleção de médico cadastrado ou cadastro rápido inline sem perder os campos da consulta */}
            {(activeDoctors.length > 0 || canManageDoctors) && (
              <div className="space-y-2.5 rounded-2xl border border-[#BAE6FD] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="appt-doctor"
                    className="text-xs font-extrabold text-[#172554]"
                  >
                    Médico cadastrado (opcional)
                  </label>
                  {canManageDoctors && (
                    <button
                      type="button"
                      onClick={() => setShowQuickDoctor((prev) => !prev)}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-[#7C3AED] bg-[#FAF8FF] px-3 text-[11px] font-extrabold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                    >
                      <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>
                        {showQuickDoctor
                          ? "Fechar cadastro rápido"
                          : "Cadastrar novo médico"}
                      </span>
                    </button>
                  )}
                </div>

                <select
                  id="appt-doctor"
                  value={selectedDoctorId}
                  onChange={(e) => handleSelectDoctor(e.target.value)}
                  className={FORM_INPUT_CLASS}
                >
                  <option value="">
                    {activeDoctors.length > 0
                      ? "Selecionar médico da família (ou preencher manualmente abaixo)"
                      : "Nenhum médico cadastrado — clique em Cadastrar novo médico"}
                  </option>
                  {activeDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.full_name}
                      {doc.crm_number && doc.crm_state
                        ? ` — CRM ${doc.crm_number}/${doc.crm_state}`
                        : ""}
                      {doc.specialty ? ` (${doc.specialty})` : ""}
                    </option>
                  ))}
                </select>

                {showQuickDoctor && canManageDoctors && (
                  <div className="space-y-2.5 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6D28D9]">
                      Cadastro rápido de médico (mantém esta consulta preenchida)
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="quick-doc-name"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          Nome completo *
                        </label>
                        <input
                          id="quick-doc-name"
                          type="text"
                          value={quickDocName}
                          onChange={(e) => setQuickDocName(e.target.value)}
                          placeholder="Ex.: Dr. Carlos Souza"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quick-doc-crm"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          CRM (opcional)
                        </label>
                        <input
                          id="quick-doc-crm"
                          type="text"
                          value={quickDocCrm}
                          onChange={(e) => setQuickDocCrm(e.target.value)}
                          placeholder="Ex.: 987654"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quick-doc-uf"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          UF do CRM (opcional)
                        </label>
                        <select
                          id="quick-doc-uf"
                          value={quickDocUf}
                          onChange={(e) =>
                            setQuickDocUf(e.target.value as BrazilianUf | "")
                          }
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        >
                          <option value="">Não informar</option>
                          {BRAZILIAN_UFS.map((uf) => (
                            <option key={uf} value={uf}>
                              {uf}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="quick-doc-specialty"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          Especialidade
                        </label>
                        <input
                          id="quick-doc-specialty"
                          type="text"
                          value={quickDocSpecialty}
                          onChange={(e) => setQuickDocSpecialty(e.target.value)}
                          placeholder="Pediatria"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quick-doc-clinic"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          Clínica / local
                        </label>
                        <input
                          id="quick-doc-clinic"
                          type="text"
                          value={quickDocClinic}
                          onChange={(e) => setQuickDocClinic(e.target.value)}
                          placeholder="Clínica Central"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quick-doc-phone"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          Telefone
                        </label>
                        <input
                          id="quick-doc-phone"
                          type="tel"
                          value={quickDocPhone}
                          onChange={(e) => setQuickDocPhone(e.target.value)}
                          placeholder="(11) 99999-9999"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quick-doc-email"
                          className="block text-[11px] font-bold text-[#172554]"
                        >
                          E-mail
                        </label>
                        <input
                          id="quick-doc-email"
                          type="email"
                          value={quickDocEmail}
                          onChange={(e) => setQuickDocEmail(e.target.value)}
                          placeholder="medico@clinica.com.br"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={savingQuickDoctor}
                        onClick={() => void handleSaveQuickDoctor()}
                        className="min-h-9 cursor-pointer rounded-xl bg-[#0284C7] px-3.5 text-xs font-extrabold text-white transition hover:bg-[#0369A1] disabled:opacity-60"
                      >
                        {savingQuickDoctor
                          ? "Salvando médico..."
                          : "Salvar e selecionar médico"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuickDoctor(false)}
                        className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#64748B]"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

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
                      {item.doctor ? (
                        <p className="flex flex-wrap items-center gap-1.5 font-semibold text-[#172554]">
                          <Stethoscope
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#0284C7]"
                          />
                          <span>
                            {item.doctor.full_name}
                            {item.doctor.crm_number && item.doctor.crm_state
                              ? ` · CRM ${item.doctor.crm_number}/${item.doctor.crm_state}`
                              : ""}
                            {item.doctor.specialty
                              ? ` (${item.doctor.specialty})`
                              : ""}
                          </span>
                          {!item.doctor.is_active && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              Arquivado
                            </span>
                          )}
                        </p>
                      ) : (
                        item.professional_name && (
                          <p className="flex items-center gap-1.5">
                            <Stethoscope
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-[#0284C7]"
                            />
                            <span>{item.professional_name}</span>
                          </p>
                        )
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
