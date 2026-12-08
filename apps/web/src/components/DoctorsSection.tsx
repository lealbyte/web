"use client";

import {
  Archive,
  Building2,
  Check,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  BRAZILIAN_UFS,
  type BrazilianUf,
  type DoctorRecord,
} from "@babycare/types";
import { doctorSchema } from "@babycare/validation";
import { EmptyState, FORM_INPUT_CLASS } from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface DoctorsSectionProps {
  familyId: string;
  userId: string;
  isAdmin: boolean;
  canCreate: boolean;
  canEditOwn: boolean;
  canEditAny: boolean;
  doctors: DoctorRecord[];
  onFeedback: (type: "success" | "error", text: string) => void;
}

/**
 * Módulo Médicos (Colorido Premium).
 * Cadastro, edição, busca e arquivamento reversível de médicos por família.
 * Sem login para médicos; contatos protegidos por RLS (canViewHealthNotes/admin).
 */
export function DoctorsSection({
  familyId,
  userId,
  isAdmin,
  canCreate,
  canEditOwn,
  canEditAny,
  doctors,
  onFeedback,
}: DoctorsSectionProps) {
  const router = useRouter();
  const activeDoctors = doctors.filter((d) => d.is_active);
  const archivedDoctors = doctors.filter((d) => !d.is_active);

  const [showCreateForm, setShowCreateForm] = useState(
    activeDoctors.length === 0 && (isAdmin || canCreate),
  );
  const [showArchived, setShowArchived] = useState(false);

  // Novo médico
  const [fullName, setFullName] = useState("");
  const [crmNumber, setCrmNumber] = useState("");
  const [crmState, setCrmState] = useState<BrazilianUf | "">("");
  const [specialty, setSpecialty] = useState("Pediatria");
  const [clinicName, setClinicName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Edição inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editCrmNumber, setEditCrmNumber] = useState("");
  const [editCrmState, setEditCrmState] = useState<BrazilianUf | "">("");
  const [editSpecialty, setEditSpecialty] = useState("");
  const [editClinicName, setEditClinicName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  const canCreateDoctor = isAdmin || canCreate;

  function canModify(doc: DoctorRecord): boolean {
    return (
      isAdmin || canEditAny || (doc.created_by === userId && canEditOwn)
    );
  }

  function startEdit(doc: DoctorRecord) {
    setEditingId(doc.id);
    setEditFullName(doc.full_name);
    setEditCrmNumber(doc.crm_number ?? "");
    setEditCrmState(doc.crm_state ?? "");
    setEditSpecialty(doc.specialty ?? "");
    setEditClinicName(doc.clinic_name ?? "");
    setEditPhone(doc.phone ?? "");
    setEditEmail(doc.email ?? "");
    setEditNotes(doc.notes ?? "");
    setConfirmArchiveId(null);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = doctorSchema.safeParse({
      familyId,
      fullName,
      crmNumber,
      crmState,
      specialty,
      clinicName,
      phone,
      email,
      notes,
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados do médico.",
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.from("doctors").insert({
        family_id: parsed.data.familyId,
        full_name: parsed.data.fullName,
        crm_number: parsed.data.crmNumber,
        crm_state: parsed.data.crmState,
        specialty: parsed.data.specialty,
        clinic_name: parsed.data.clinicName,
        phone: parsed.data.phone,
        email: parsed.data.email,
        notes: parsed.data.notes,
        is_active: true,
        created_by: userId,
      });

      if (error) {
        if (error.message.includes("uq_doctors_active_crm_per_family")) {
          onFeedback(
            "error",
            "Já existe um médico ativo cadastrado com este CRM e UF nesta família.",
          );
          return;
        }
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setFullName("");
      setCrmNumber("");
      setCrmState("");
      setClinicName("");
      setPhone("");
      setEmail("");
      setNotes("");
      setShowCreateForm(false);
      onFeedback("success", "Médico cadastrado com sucesso!");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao cadastrar o médico.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(
    event: FormEvent<HTMLFormElement>,
    doctorId: string,
  ) {
    event.preventDefault();
    const parsed = doctorSchema.safeParse({
      familyId,
      fullName: editFullName,
      crmNumber: editCrmNumber,
      crmState: editCrmState,
      specialty: editSpecialty,
      clinicName: editClinicName,
      phone: editPhone,
      email: editEmail,
      notes: editNotes,
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados do médico.",
      );
      return;
    }

    setSavingEdit(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("doctors")
        .update({
          full_name: parsed.data.fullName,
          crm_number: parsed.data.crmNumber,
          crm_state: parsed.data.crmState,
          specialty: parsed.data.specialty,
          clinic_name: parsed.data.clinicName,
          phone: parsed.data.phone,
          email: parsed.data.email,
          notes: parsed.data.notes,
        })
        .eq("id", doctorId);

      if (error) {
        if (error.message.includes("uq_doctors_active_crm_per_family")) {
          onFeedback(
            "error",
            "Já existe outro médico ativo com este mesmo CRM e UF nesta família.",
          );
          return;
        }
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setEditingId(null);
      onFeedback("success", "Cadastro do médico atualizado!");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao atualizar o médico.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleArchive(doc: DoctorRecord, archive: boolean) {
    setBusyId(doc.id);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("doctors")
        .update({
          is_active: !archive,
          archived_at: archive ? new Date().toISOString() : null,
        })
        .eq("id", doc.id);

      if (error) {
        if (error.message.includes("uq_doctors_active_crm_per_family")) {
          onFeedback(
            "error",
            "Não foi possível reativar porque já existe um médico ativo com este CRM e UF.",
          );
          return;
        }
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setConfirmArchiveId(null);
      onFeedback(
        "success",
        archive
          ? "Médico arquivado. Ele continua visível no histórico de consultas."
          : "Médico reativado para novos agendamentos.",
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const displayedDoctors = showArchived ? archivedDoctors : activeDoctors;

  return (
    <div className="space-y-4">
      <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F0F9FF] text-[#0284C7]">
              <Stethoscope aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#172554]">
                Médicos da família
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Cadastre pediatras e especialistas com CRM para vincular em
                consultas e medições de crescimento.
              </p>
            </div>
          </div>

          {canCreateDoctor && (
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9]"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{showCreateForm ? "Fechar formulário" : "Novo médico"}</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-3.5 py-2.5 text-xs text-[#475569]">
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]"
          />
          <span>
            <strong className="text-[#172554]">Privacidade:</strong> telefone e
            e-mail ficam restritos aos responsáveis com permissão de saúde. Este
            cadastro não cria login para o médico.
          </span>
        </div>

        {/* Alternador Ativos / Arquivados */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`min-h-10 cursor-pointer rounded-full px-4 text-xs font-bold transition ${
              !showArchived
                ? "bg-[#7C3AED] text-white"
                : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA]"
            }`}
          >
            Ativos ({activeDoctors.length})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`min-h-10 cursor-pointer rounded-full px-4 text-xs font-bold transition ${
              showArchived
                ? "bg-[#7C3AED] text-white"
                : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA]"
            }`}
          >
            Arquivados ({archivedDoctors.length})
          </button>
        </div>

        {/* Formulário de novo médico */}
        {showCreateForm && canCreateDoctor && (
          <form
            onSubmit={handleCreate}
            className="mt-4 space-y-3 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF]/50 p-4"
            noValidate
          >
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
              Cadastrar médico
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="doctorFullName"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Nome completo <span className="text-[#FB7185]">*</span>
                </label>
                <input
                  id="doctorFullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex.: Dra. Mariana Silva"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="doctorCrmNumber"
                  className="block text-xs font-bold text-[#172554]"
                >
                  CRM (opcional)
                </label>
                <input
                  id="doctorCrmNumber"
                  type="text"
                  value={crmNumber}
                  onChange={(e) => setCrmNumber(e.target.value)}
                  placeholder="Ex.: 123456"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="doctorCrmState"
                  className="block text-xs font-bold text-[#172554]"
                >
                  UF do CRM (opcional)
                </label>
                <select
                  id="doctorCrmState"
                  value={crmState}
                  onChange={(e) =>
                    setCrmState(e.target.value as BrazilianUf | "")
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
                  htmlFor="doctorSpecialty"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Especialidade (opcional)
                </label>
                <input
                  id="doctorSpecialty"
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="Ex.: Pediatria, Neonatologia"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="doctorClinic"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Clínica / local (opcional)
                </label>
                <input
                  id="doctorClinic"
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="Ex.: Clínica Infantil Centro"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="doctorPhone"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Telefone (opcional)
                </label>
                <input
                  id="doctorPhone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="doctorEmail"
                  className="block text-xs font-bold text-[#172554]"
                >
                  E-mail (opcional)
                </label>
                <input
                  id="doctorEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contato@clinica.com.br"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="doctorNotes"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Observações (opcional)
                </label>
                <textarea
                  id="doctorNotes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Convênio aceito, ramal da recepção, orientações de agendamento..."
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 cursor-pointer rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {saving ? "Salvando..." : "Salvar médico"}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="min-h-11 cursor-pointer rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* Lista de médicos */}
        <div className="mt-5 space-y-3">
          {displayedDoctors.length === 0 ? (
            <EmptyState
              icon={<Stethoscope aria-hidden="true" className="h-6 w-6" />}
              title={
                showArchived
                  ? "Nenhum médico arquivado"
                  : "Nenhum médico cadastrado ainda"
              }
              description={
                showArchived
                  ? "Médicos arquivados aparecem aqui e continuam vinculados às consultas antigas."
                  : "Cadastre o pediatra ou especialistas da família para selecionar com 1 toque nas consultas."
              }
            />
          ) : (
            displayedDoctors.map((doc) => {
              const isEditing = editingId === doc.id;
              const isConfirmingArchive = confirmArchiveId === doc.id;
              const editable = canModify(doc);

              if (isEditing) {
                return (
                  <form
                    key={doc.id}
                    onSubmit={(e) => void handleSaveEdit(e, doc.id)}
                    className="space-y-3 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-4"
                    noValidate
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-[#6D28D9]">
                        Editar médico
                      </p>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancelar edição"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#64748B] hover:bg-white"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[#172554]">
                          Nome completo *
                        </label>
                        <input
                          type="text"
                          required
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#172554]">
                          CRM (opcional)
                        </label>
                        <input
                          type="text"
                          value={editCrmNumber}
                          onChange={(e) => setEditCrmNumber(e.target.value)}
                          placeholder="Ex.: 123456"
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#172554]">
                          UF do CRM (opcional)
                        </label>
                        <select
                          value={editCrmState}
                          onChange={(e) =>
                            setEditCrmState(e.target.value as BrazilianUf | "")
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
                        <label className="block text-xs font-bold text-[#172554]">
                          Especialidade
                        </label>
                        <input
                          type="text"
                          value={editSpecialty}
                          onChange={(e) => setEditSpecialty(e.target.value)}
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#172554]">
                          Clínica / local
                        </label>
                        <input
                          type="text"
                          value={editClinicName}
                          onChange={(e) => setEditClinicName(e.target.value)}
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#172554]">
                          Telefone
                        </label>
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#172554]">
                          E-mail
                        </label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[#172554]">
                          Observações
                        </label>
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className={`mt-1 ${FORM_INPUT_CLASS}`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 text-xs font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-60"
                      >
                        <Check aria-hidden="true" className="h-4 w-4" />
                        <span>{savingEdit ? "Salvando..." : "Salvar"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-10 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#475569]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                );
              }

              const crmBadge =
                doc.crm_number && doc.crm_state
                  ? `CRM ${doc.crm_number}/${doc.crm_state}`
                  : null;
              const subtitleParts = [crmBadge, doc.specialty].filter(Boolean);

              return (
                <article
                  key={doc.id}
                  className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#172554]">
                        {doc.full_name}
                      </h3>
                      {subtitleParts.length > 0 && (
                        <p className="mt-0.5 text-xs font-bold text-[#0369A1]">
                          {subtitleParts.join(" · ")}
                        </p>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        doc.is_active
                          ? "bg-[#ECFDF5] text-emerald-700"
                          : "bg-[#F1F5F9] text-[#64748B]"
                      }`}
                    >
                      {doc.is_active ? "Ativo" : "Arquivado"}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1 text-xs text-[#475569]">
                    {doc.clinic_name && (
                      <p className="flex items-center gap-1.5">
                        <Building2
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <span>{doc.clinic_name}</span>
                      </p>
                    )}
                    {doc.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <span>{doc.phone}</span>
                      </p>
                    )}
                    {doc.email && (
                      <p className="flex items-center gap-1.5 break-all">
                        <Mail
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <span>{doc.email}</span>
                      </p>
                    )}
                    {doc.notes && (
                      <p className="mt-1.5 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                        {doc.notes}
                      </p>
                    )}
                  </div>

                  {editable && (
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#F1F5F9] pt-2.5">
                      <button
                        type="button"
                        onClick={() => startEdit(doc)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#172554] transition hover:border-[#A78BFA] hover:bg-[#FAF8FF]"
                      >
                        <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>

                      {doc.is_active ? (
                        isConfirmingArchive ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === doc.id}
                              onClick={() => void handleToggleArchive(doc, true)}
                              className="inline-flex min-h-9 cursor-pointer items-center rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-700 disabled:opacity-60"
                            >
                              {busyId === doc.id
                                ? "Arquivando..."
                                : "Confirmar arquivamento"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmArchiveId(null)}
                              className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#64748B]"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveId(doc.id)}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#FDE68A] bg-[#FEFCE8] px-3 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
                          >
                            <Archive
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                            <span>Arquivar</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => void handleToggleArchive(doc, false)}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F3EEFF] px-3 text-xs font-bold text-[#6D28D9] transition hover:bg-[#EDE9FE] disabled:opacity-60"
                        >
                          <RotateCcw
                            aria-hidden="true"
                            className="h-3.5 w-3.5"
                          />
                          <span>
                            {busyId === doc.id ? "Reativando..." : "Reativar"}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
