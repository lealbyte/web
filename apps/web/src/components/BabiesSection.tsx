"use client";

import {
  Archive,
  Baby,
  Camera,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Syringe,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  BABY_SEX_LABELS_PT_BR,
  WHO_REFERENCE_SEX_LABELS_PT_BR,
  type BabyRecord,
  type BabySex,
  type WhoReferenceSex,
} from "@babycare/types";
import { createBabySchema } from "@babycare/validation";
import {
  buildPrivateBabyAvatarPath,
  formatBabyAgePtBr,
  formatIsoDateBR,
  getInitials,
} from "@babycare/domain";
import {
  BirthDetailsFields,
  BirthDetailsSummary,
  birthDetailsToDraft,
  createEmptyBirthDetailsDraft,
  hasAnyBirthDetail,
  parseBirthDetailsDraft,
  type BirthDetailsDraft,
} from "@/components/BirthDetailsFields";
import { EmptyState, FORM_INPUT_CLASS, FormField } from "@/components/ui";
import {
  PRIVATE_MEDIA_BUCKET,
  preparePrivateImageForUpload,
} from "@/lib/imagePrep";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface BabiesSectionProps {
  familyId: string;
  userId: string;
  canManageBabies: boolean;
  canViewHealthNotes: boolean;
  timeZone: string;
  babies: BabyRecord[];
  activeBabyId: string | null;
  onSelectBaby: (babyId: string) => void;
  onOpenVaccinationCard?: (babyId: string) => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

const CARD_PASTELS = [
  "border-[#FECDD3] bg-[#FFF1F2]/60",
  "border-[#BAE6FD] bg-[#F0F9FF]/60",
  "border-[#DDD6FE] bg-[#F5F3FF]/60",
  "border-[#FEF08A] bg-[#FEFCE8]/60",
] as const;

export function BabiesSection({
  familyId,
  userId,
  canManageBabies,
  canViewHealthNotes,
  timeZone,
  babies,
  activeBabyId,
  onSelectBaby,
  onOpenVaccinationCard,
  onFeedback,
}: BabiesSectionProps) {
  const router = useRouter();
  const activeBabies = babies.filter((b) => !b.archived_at);
  const archivedBabies = babies.filter((b) => Boolean(b.archived_at));

  // Novo cadastro
  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [sex, setSex] = useState<BabySex | "">("");
  const [whoRefSex, setWhoRefSex] = useState<WhoReferenceSex | "">("");
  const [allergies, setAllergies] = useState("");
  const [healthNotes, setHealthNotes] = useState("");
  const [notes, setNotes] = useState("");
  const [birthDraft, setBirthDraft] = useState<BirthDetailsDraft>(() =>
    createEmptyBirthDetailsDraft(),
  );
  const [saving, setSaving] = useState(false);

  // Edição inline de bebê existente (Tela 05)
  const [editingBabyId, setEditingBabyId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editNickname, setEditNickname] = useState("");
  const [editBirthDate, setEditBirthDate] = useState("");
  const [editSex, setEditSex] = useState<BabySex | "">("");
  const [editWhoRefSex, setEditWhoRefSex] = useState<WhoReferenceSex | "">("");
  const [editAllergies, setEditAllergies] = useState("");
  const [editHealthNotes, setEditHealthNotes] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editBirthDraft, setEditBirthDraft] = useState<BirthDetailsDraft>(() =>
    createEmptyBirthDetailsDraft(),
  );
  const [editHadBirthDetails, setEditHadBirthDetails] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [busyBabyId, setBusyBabyId] = useState<string | null>(null);
  const [uploadingAvatarId, setUploadingAvatarId] = useState<string | null>(
    null,
  );
  const [showArchived, setShowArchived] = useState(false);

  function startEditBaby(baby: BabyRecord) {
    setEditingBabyId(baby.id);
    setEditName(baby.name);
    setEditNickname(baby.nickname ?? "");
    setEditBirthDate(baby.birth_date ?? "");
    setEditSex((baby.sex as BabySex | null) ?? "");
    setEditWhoRefSex((baby.who_reference_sex as WhoReferenceSex | null) ?? "");
    setEditAllergies(baby.allergies ?? "");
    setEditHealthNotes(baby.health_notes ?? "");
    setEditNotes(baby.notes ?? "");
    setEditBirthDraft(birthDetailsToDraft(baby.birth_details));
    setEditHadBirthDetails(Boolean(baby.birth_details));
    setConfirmArchiveId(null);
  }

  async function handleSaveEditBaby(
    event: FormEvent<HTMLFormElement>,
    babyId: string,
  ) {
    event.preventDefault();
    const parsed = createBabySchema.safeParse({
      familyId,
      name: editName,
      nickname: editNickname,
      birthDate: editBirthDate,
      sex: editSex,
      whoReferenceSex: editWhoRefSex,
      allergies: editAllergies,
      healthNotes: editHealthNotes,
      notes: editNotes,
    });
    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados do bebê.",
      );
      return;
    }

    const shouldSaveBirthDetails =
      canViewHealthNotes &&
      (editHadBirthDetails || hasAnyBirthDetail(editBirthDraft));

    let parsedBirth: ReturnType<typeof parseBirthDetailsDraft> | null = null;
    if (shouldSaveBirthDetails) {
      parsedBirth = parseBirthDetailsDraft(
        editBirthDraft,
        familyId,
        babyId,
        parsed.data.birthDate,
      );
      if (!parsedBirth.success) {
        onFeedback(
          "error",
          parsedBirth.error.issues[0]?.message ??
            "Verifique os dados do nascimento.",
        );
        return;
      }
    }

    setSavingEdit(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("babies")
        .update({
          name: parsed.data.name,
          nickname: parsed.data.nickname,
          birth_date: parsed.data.birthDate,
          sex: parsed.data.sex,
          who_reference_sex: parsed.data.whoReferenceSex,
          allergies: parsed.data.allergies,
          health_notes: parsed.data.healthNotes,
          notes: parsed.data.notes,
        })
        .eq("id", babyId);

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      if (parsedBirth && parsedBirth.success) {
        const bd = parsedBirth.data;
        const { error: birthError } = await supabase
          .from("baby_birth_details")
          .upsert(
            {
              baby_id: babyId,
              family_id: familyId,
              birth_time: bd.birthTime,
              apgar_1_min: bd.apgar1Min ?? null,
              apgar_5_min: bd.apgar5Min ?? null,
              birth_weight_grams: bd.birthWeightGrams ?? null,
              birth_length_cm: bd.birthLengthCm ?? null,
              birth_head_circumference_cm: bd.birthHeadCircumferenceCm ?? null,
              delivery_type: bd.deliveryType,
              hospital_discharge_date: bd.hospitalDischargeDate,
              discharge_weight_grams: bd.dischargeWeightGrams ?? null,
              is_premature: bd.isPremature ?? false,
              gestational_age_weeks: bd.gestationalAgeWeeks ?? null,
              gestational_age_days: bd.gestationalAgeDays ?? null,
              notes: bd.notes,
              created_by: userId,
            },
            { onConflict: "baby_id" },
          );
        if (birthError) {
          onFeedback("error", translateAuthError(birthError.message));
          return;
        }
      }

      setEditingBabyId(null);
      onFeedback("success", "Dados do bebê atualizados com sucesso!");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao atualizar os dados do bebê.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCreateBaby(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = createBabySchema.safeParse({
      familyId,
      name,
      nickname,
      birthDate,
      sex,
      whoReferenceSex: whoRefSex,
      allergies,
      healthNotes,
      notes,
    });
    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados do bebê.",
      );
      return;
    }

    const shouldSaveBirth = canViewHealthNotes && hasAnyBirthDetail(birthDraft);
    const placeholderUuid = "00000000-0000-4000-8000-000000000000";
    if (shouldSaveBirth) {
      const preCheck = parseBirthDetailsDraft(
        birthDraft,
        familyId,
        placeholderUuid,
        parsed.data.birthDate,
      );
      if (!preCheck.success) {
        onFeedback(
          "error",
          preCheck.error.issues[0]?.message ??
            "Verifique os dados do nascimento.",
        );
        return;
      }
    }

    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase
        .from("babies")
        .insert({
          family_id: parsed.data.familyId,
          name: parsed.data.name,
          nickname: parsed.data.nickname,
          birth_date: parsed.data.birthDate,
          sex: parsed.data.sex,
          who_reference_sex: parsed.data.whoReferenceSex,
          allergies: parsed.data.allergies,
          health_notes: parsed.data.healthNotes,
          notes: parsed.data.notes,
          created_by: userId,
        })
        .select("id")
        .single();

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      const newBabyId = data.id as string;
      if (shouldSaveBirth) {
        const parsedBirth = parseBirthDetailsDraft(
          birthDraft,
          familyId,
          newBabyId,
          parsed.data.birthDate,
        );
        if (parsedBirth.success) {
          const bd = parsedBirth.data;
          const { error: birthError } = await supabase
            .from("baby_birth_details")
            .upsert(
              {
                baby_id: newBabyId,
                family_id: familyId,
                birth_time: bd.birthTime,
                apgar_1_min: bd.apgar1Min ?? null,
                apgar_5_min: bd.apgar5Min ?? null,
                birth_weight_grams: bd.birthWeightGrams ?? null,
                birth_length_cm: bd.birthLengthCm ?? null,
                birth_head_circumference_cm:
                  bd.birthHeadCircumferenceCm ?? null,
                delivery_type: bd.deliveryType,
                hospital_discharge_date: bd.hospitalDischargeDate,
                discharge_weight_grams: bd.dischargeWeightGrams ?? null,
                is_premature: bd.isPremature ?? false,
                gestational_age_weeks: bd.gestationalAgeWeeks ?? null,
                gestational_age_days: bd.gestationalAgeDays ?? null,
                notes: bd.notes,
                created_by: userId,
              },
              { onConflict: "baby_id" },
            );
          if (birthError) {
            onFeedback(
              "error",
              `Bebê criado, mas houve erro ao salvar dados do nascimento: ${translateAuthError(birthError.message)}`,
            );
          }
        }
      }

      setName("");
      setNickname("");
      setBirthDate("");
      setSex("");
      setWhoRefSex("");
      setAllergies("");
      setHealthNotes("");
      setNotes("");
      setBirthDraft(createEmptyBirthDetailsDraft());
      onFeedback("success", "Bebê cadastrado com sucesso!");
      onSelectBaby(newBabyId);
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao cadastrar bebê.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveBaby(babyId: string, archive: boolean) {
    setBusyBabyId(babyId);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("babies")
        .update({ archived_at: archive ? new Date().toISOString() : null })
        .eq("id", babyId);

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setConfirmArchiveId(null);
      onFeedback(
        "success",
        archive
          ? "Bebê arquivado. Todo o histórico de registros permanece preservado."
          : "Bebê reativado com sucesso.",
      );
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao atualizar o cadastro do bebê.");
    } finally {
      setBusyBabyId(null);
    }
  }

  async function handleAvatarUpload(baby: BabyRecord, file: File | null) {
    if (!file) return;
    setUploadingAvatarId(baby.id);
    try {
      const prepared = await preparePrivateImageForUpload(file, 800);
      const photoId = crypto.randomUUID();
      const storagePath = buildPrivateBabyAvatarPath({
        familyId,
        babyId: baby.id,
        photoId,
        extension: prepared.extension,
      });

      const supabase = createBrowserSupabaseClient();
      const { error: uploadError } = await supabase.storage
        .from(PRIVATE_MEDIA_BUCKET)
        .upload(storagePath, prepared.blob, {
          contentType: prepared.mimeType,
          upsert: false,
        });

      if (uploadError) {
        onFeedback("error", translateAuthError(uploadError.message));
        return;
      }

      const { error: updateError } = await supabase
        .from("babies")
        .update({ avatar_storage_path: storagePath })
        .eq("id", baby.id);

      if (updateError) {
        onFeedback("error", translateAuthError(updateError.message));
        return;
      }

      onFeedback(
        "success",
        `Foto privada de ${baby.name} atualizada (EXIF/GPS removidos antes do envio).`,
      );
      router.refresh();
    } catch (err) {
      onFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Erro inesperado ao enviar a foto do bebê.",
      );
    } finally {
      setUploadingAvatarId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Lista / Seleção de Bebês (Tela 04 — Colorido Premium) */}
      <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#172554]">
              Meus bebês ({activeBabies.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Selecione qual bebê está ativo para consultar ou registrar a
              rotina.
            </p>
          </div>
        </div>

        {activeBabies.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Nenhum bebê cadastrado ainda"
              description={
                canManageBabies
                  ? "Use o formulário abaixo para adicionar o primeiro bebê desta família."
                  : "Nenhum bebê autorizado disponível nesta família no momento."
              }
              icon={<Baby aria-hidden="true" className="h-6 w-6" />}
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {activeBabies.map((baby, idx) => {
              const isSelected = baby.id === activeBabyId;
              const isEditing = editingBabyId === baby.id;
              const isConfirmingArchive = confirmArchiveId === baby.id;
              const isUploadingAvatar = uploadingAvatarId === baby.id;
              const pastelClass = CARD_PASTELS[idx % CARD_PASTELS.length];

              return (
                <li
                  key={baby.id}
                  className={`rounded-[22px] border p-4 transition ${
                    isSelected
                      ? "border-[#7C3AED] bg-[#F5F3FF]/80 shadow-xs"
                      : pastelClass
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#EDE9FE] text-sm font-extrabold text-[#7C3AED] shadow-xs">
                        {baby.avatar_signed_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={baby.avatar_signed_url}
                            alt={`Foto de ${baby.name}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(baby.name)
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-[#172554]">
                            {baby.name}
                          </span>
                          {baby.nickname && (
                            <span className="text-xs font-semibold text-[#64748B]">
                              ({baby.nickname})
                            </span>
                          )}
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#7C3AED] px-2.5 py-0.5 text-[11px] font-bold text-white">
                              <Check aria-hidden="true" className="h-3 w-3" />
                              <span>Ativo</span>
                            </span>
                          )}
                        </div>
                        {baby.birth_date && (
                          <p className="mt-1 text-xs font-medium text-[#64748B]">
                            {formatBabyAgePtBr(
                              baby.birth_date,
                              new Date(),
                              timeZone,
                            )}{" "}
                            · Nasc. {formatIsoDateBR(baby.birth_date)}
                            {baby.sex && baby.sex !== "unspecified"
                              ? ` · ${BABY_SEX_LABELS_PT_BR[baby.sex]}`
                              : ""}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {baby.who_reference_sex ? (
                            <span className="inline-flex items-center rounded-full bg-[#F3EEFF] px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                              Curvas WHO:{" "}
                              {WHO_REFERENCE_SEX_LABELS_PT_BR[baby.who_reference_sex]}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-[#FEFCE8] px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              Sexo de referência WHO não informado
                            </span>
                          )}
                        </div>
                        {canViewHealthNotes && (
                          <BirthDetailsSummary details={baby.birth_details} />
                        )}
                        {baby.allergies && (
                          <p className="mt-1.5 text-xs text-amber-950">
                            <strong>Alergias / restrições:</strong>{" "}
                            {baby.allergies}
                          </p>
                        )}
                        {baby.health_notes && (
                          <p className="mt-0.5 text-xs text-[#475569]">
                            <strong>Saúde (informativo):</strong>{" "}
                            {baby.health_notes}
                          </p>
                        )}
                        {baby.notes && (
                          <p className="mt-0.5 text-xs text-[#64748B]">
                            {baby.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isSelected && (
                        <button
                          type="button"
                          onClick={() => onSelectBaby(baby.id)}
                          className="min-h-10 cursor-pointer rounded-xl bg-[#7C3AED] px-3.5 text-xs font-bold text-white transition hover:bg-[#6D28D9]"
                        >
                          Selecionar
                        </button>
                      )}
                      {canViewHealthNotes && onOpenVaccinationCard && (
                        <button
                          type="button"
                          onClick={() => onOpenVaccinationCard(baby.id)}
                          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 text-xs font-bold text-[#6D28D9] transition hover:bg-[#F3EEFF]"
                        >
                          <Syringe aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Carteirinha de vacinação</span>
                        </button>
                      )}
                      {canManageBabies && (
                        <>
                          <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]">
                            <Camera aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>
                              {isUploadingAvatar ? "Enviando..." : "Foto"}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={isUploadingAvatar}
                              aria-label={`Enviar foto privada de ${baby.name}`}
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0] ?? null;
                                e.target.value = "";
                                void handleAvatarUpload(baby, file);
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              isEditing
                                ? setEditingBabyId(null)
                                : startEditBaby(baby)
                            }
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#172554] transition hover:bg-[#F8FAFC]"
                          >
                            {isEditing ? (
                              <>
                                <X aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>Fechar</span>
                              </>
                            ) : (
                              <>
                                <Pencil
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                />
                                <span>Editar</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingBabyId(null);
                              setConfirmArchiveId(
                                isConfirmingArchive ? null : baby.id,
                              );
                            }}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#64748B] transition hover:bg-[#F8FAFC]"
                          >
                            <Archive
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                            <span>Arquivar</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Edição inline (Tela 05 — Editar bebê conectado ao Supabase) */}
                  {isEditing && (
                    <form
                      onSubmit={(e) => handleSaveEditBaby(e, baby.id)}
                      className="mt-4 grid grid-cols-1 gap-3.5 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2"
                    >
                      <FormField
                        id={`edit-name-${baby.id}`}
                        label="Nome do bebê"
                        required
                      >
                        <input
                          id={`edit-name-${baby.id}`}
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={FORM_INPUT_CLASS}
                        />
                      </FormField>

                      <FormField
                        id={`edit-nick-${baby.id}`}
                        label="Apelido (opcional)"
                      >
                        <input
                          id={`edit-nick-${baby.id}`}
                          type="text"
                          value={editNickname}
                          onChange={(e) => setEditNickname(e.target.value)}
                          className={FORM_INPUT_CLASS}
                        />
                      </FormField>

                      <FormField
                        id={`edit-birth-${baby.id}`}
                        label="Data de nascimento"
                      >
                        <input
                          id={`edit-birth-${baby.id}`}
                          type="date"
                          value={editBirthDate}
                          onChange={(e) => setEditBirthDate(e.target.value)}
                          className={FORM_INPUT_CLASS}
                        />
                      </FormField>

                      <FormField
                        id={`edit-who-sex-${baby.id}`}
                        label="Sexo de referência para curvas WHO"
                        helperText="Define se o gráfico carrega as tabelas oficiais WHO de Menina ou Menino."
                      >
                        <select
                          id={`edit-who-sex-${baby.id}`}
                          value={editWhoRefSex}
                          onChange={(e) =>
                            setEditWhoRefSex(
                              e.target.value as WhoReferenceSex | "",
                            )
                          }
                          className={FORM_INPUT_CLASS}
                        >
                          <option value="">Não informado (curvas WHO bloqueadas)</option>
                          <option value="female">Menina</option>
                          <option value="male">Menino</option>
                        </select>
                      </FormField>

                      <FormField
                        id={`edit-sex-${baby.id}`}
                        label="Identificação no perfil (opcional)"
                      >
                        <select
                          id={`edit-sex-${baby.id}`}
                          value={editSex}
                          onChange={(e) =>
                            setEditSex(e.target.value as BabySex | "")
                          }
                          className={FORM_INPUT_CLASS}
                        >
                          <option value="">Não informar</option>
                          {(
                            Object.keys(BABY_SEX_LABELS_PT_BR) as BabySex[]
                          ).map((k) => (
                            <option key={k} value={k}>
                              {BABY_SEX_LABELS_PT_BR[k]}
                            </option>
                          ))}
                        </select>
                      </FormField>

                      <FormField
                        id={`edit-allergies-${baby.id}`}
                        label="Alergias e restrições (opcional)"
                      >
                        <input
                          id={`edit-allergies-${baby.id}`}
                          type="text"
                          value={editAllergies}
                          onChange={(e) => setEditAllergies(e.target.value)}
                          className={FORM_INPUT_CLASS}
                        />
                      </FormField>

                      <FormField
                        id={`edit-health-${baby.id}`}
                        label="Informações de saúde (opcional)"
                      >
                        <input
                          id={`edit-health-${baby.id}`}
                          type="text"
                          value={editHealthNotes}
                          onChange={(e) => setEditHealthNotes(e.target.value)}
                          className={FORM_INPUT_CLASS}
                        />
                      </FormField>

                      <div className="sm:col-span-2">
                        <FormField
                          id={`edit-notes-${baby.id}`}
                          label="Observações de rotina (opcional)"
                        >
                          <input
                            id={`edit-notes-${baby.id}`}
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className={FORM_INPUT_CLASS}
                          />
                        </FormField>
                      </div>

                      {canViewHealthNotes && (
                        <BirthDetailsFields
                          prefix={`edit-bd-${baby.id}`}
                          draft={editBirthDraft}
                          onChange={setEditBirthDraft}
                        />
                      )}

                      <div className="flex flex-wrap gap-2 sm:col-span-2">
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="min-h-11 cursor-pointer rounded-2xl bg-[#7C3AED] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#6D28D9] disabled:opacity-60"
                        >
                          {savingEdit ? "Salvando..." : "Salvar alterações"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBabyId(null)}
                          className="min-h-11 cursor-pointer rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#172554]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}

                  {isConfirmingArchive && (
                    <div className="mt-3 rounded-2xl border border-[#FEF08A] bg-[#FEFCE8] p-3.5 text-xs text-amber-950">
                      <p className="font-bold">
                        Arquivar o perfil de {baby.name}?
                      </p>
                      <p className="mt-1 leading-relaxed">
                        O bebê sai da lista ativa, mas todo o histórico de
                        rotina continua preservado e você pode reativar quando
                        quiser.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyBabyId === baby.id}
                          onClick={() => handleArchiveBaby(baby.id, true)}
                          className="min-h-10 cursor-pointer rounded-xl bg-amber-700 px-3.5 py-1.5 font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                        >
                          {busyBabyId === baby.id
                            ? "Arquivando..."
                            : "Confirmar arquivamento"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(null)}
                          className="min-h-10 cursor-pointer rounded-xl border border-amber-300 bg-white px-3.5 py-1.5 font-semibold text-amber-950"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {archivedBabies.length > 0 && (
          <div className="mt-5 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className="cursor-pointer text-xs font-bold text-[#7C3AED] hover:underline"
            >
              {showArchived
                ? "Ocultar bebês arquivados"
                : `Ver bebês arquivados (${archivedBabies.length})`}
            </button>

            {showArchived && (
              <ul className="mt-3 space-y-2">
                {archivedBabies.map((baby) => (
                  <li
                    key={baby.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#172554]">
                        {baby.name}
                      </span>{" "}
                      <span className="text-[#64748B]">(arquivado)</span>
                    </div>
                    {canManageBabies && (
                      <button
                        type="button"
                        disabled={busyBabyId === baby.id}
                        onClick={() => handleArchiveBaby(baby.id, false)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C3AED] bg-white px-3 font-bold text-[#7C3AED] hover:bg-[#F3EEFF]"
                      >
                        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Reativar</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Cadastro de novo bebê (Tela 05 — Colorido Premium) */}
      {canManageBabies && (
        <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]">
              <Plus aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#172554]">
                Adicionar bebê
              </h2>
              <p className="text-xs text-[#64748B]">
                Dados de saúde, nascimento e alergias são opcionais, informativos
                e restritos às permissões da família.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCreateBaby}
            className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <FormField id="babyName" label="Nome do bebê" required>
              <input
                id="babyName"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Lucas"
                className={FORM_INPUT_CLASS}
              />
            </FormField>

            <FormField id="babyNickname" label="Apelido (opcional)">
              <input
                id="babyNickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ex.: Luquinha"
                className={FORM_INPUT_CLASS}
              />
            </FormField>

            <FormField
              id="babyBirthDate"
              label="Data de nascimento"
              required
              helperText="Usada para calcular a idade automaticamente."
            >
              <input
                id="babyBirthDate"
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className={FORM_INPUT_CLASS}
              />
            </FormField>

            <FormField
              id="babyWhoRefSex"
              label="Sexo de referência para curvas WHO"
              helperText="Obrigatório para exibir as curvas oficiais WHO (Menina ou Menino)."
            >
              <select
                id="babyWhoRefSex"
                value={whoRefSex}
                onChange={(e) =>
                  setWhoRefSex(e.target.value as WhoReferenceSex | "")
                }
                className={FORM_INPUT_CLASS}
              >
                <option value="">Selecionar (Menina ou Menino)</option>
                <option value="female">Menina</option>
                <option value="male">Menino</option>
              </select>
            </FormField>

            <FormField id="babySex" label="Identificação no perfil (opcional)">
              <select
                id="babySex"
                value={sex}
                onChange={(e) => setSex(e.target.value as BabySex | "")}
                className={FORM_INPUT_CLASS}
              >
                <option value="">Não informar</option>
                {(Object.keys(BABY_SEX_LABELS_PT_BR) as BabySex[]).map((k) => (
                  <option key={k} value={k}>
                    {BABY_SEX_LABELS_PT_BR[k]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="babyAllergies"
              label="Alergias e restrições informadas (opcional)"
            >
              <input
                id="babyAllergies"
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Ex.: Restrição alimentar informada pelos pais"
                className={FORM_INPUT_CLASS}
              />
            </FormField>

            <FormField
              id="babyHealthNotes"
              label="Informações de saúde relevantes (opcional)"
            >
              <input
                id="babyHealthNotes"
                type="text"
                value={healthNotes}
                onChange={(e) => setHealthNotes(e.target.value)}
                placeholder="Somente anotações dos responsáveis"
                className={FORM_INPUT_CLASS}
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField
                id="babyNotes"
                label="Observações gerais de rotina (opcional)"
              >
                <input
                  id="babyNotes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Gosta de música calma antes das sonecas"
                  className={FORM_INPUT_CLASS}
                />
              </FormField>
            </div>

            {canViewHealthNotes && (
              <BirthDetailsFields
                prefix="new-bd"
                draft={birthDraft}
                onChange={setBirthDraft}
              />
            )}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-12 cursor-pointer rounded-2xl bg-[#7C3AED] px-6 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {saving ? "Cadastrando..." : "Adicionar bebê"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
