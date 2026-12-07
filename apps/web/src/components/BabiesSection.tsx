"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  BABY_SEX_LABELS_PT_BR,
  type BabyRecord,
  type BabySex,
} from "@babycare/types";
import { createBabySchema } from "@babycare/validation";
import {
  buildPrivateBabyAvatarPath,
  formatBabyAgePtBr,
  formatIsoDateBR,
  getInitials,
} from "@babycare/domain";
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
  timeZone: string;
  babies: BabyRecord[];
  activeBabyId: string | null;
  onSelectBaby: (babyId: string) => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

export function BabiesSection({
  familyId,
  userId,
  canManageBabies,
  timeZone,
  babies,
  activeBabyId,
  onSelectBaby,
  onFeedback,
}: BabiesSectionProps) {
  const router = useRouter();
  const activeBabies = babies.filter((b) => !b.archived_at);
  const archivedBabies = babies.filter((b) => Boolean(b.archived_at));

  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [sex, setSex] = useState<BabySex | "">("");
  const [allergies, setAllergies] = useState("");
  const [healthNotes, setHealthNotes] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [busyBabyId, setBusyBabyId] = useState<string | null>(null);
  const [uploadingAvatarId, setUploadingAvatarId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  async function handleCreateBaby(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = createBabySchema.safeParse({
      familyId,
      name,
      nickname,
      birthDate,
      sex,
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

      setName("");
      setNickname("");
      setBirthDate("");
      setSex("");
      setAllergies("");
      setHealthNotes("");
      setNotes("");
      onFeedback("success", "Bebê cadastrado com sucesso!");
      onSelectBaby(data.id as string);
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
      <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
        <h2 className="text-base font-extrabold text-[#1c2731]">
          Bebês ativos ({activeBabies.length})
        </h2>
        <p className="mt-1 text-xs text-[#5a6772]">
          Selecione qual bebê está ativo para consultar ou registrar a rotina.
        </p>

        {activeBabies.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-[#dcd4c8] bg-[#faf7f2] p-4 text-sm text-[#5a6772]">
            {canManageBabies
              ? "Nenhum bebê cadastrado nesta família ainda. Use o formulário abaixo para adicionar o primeiro bebê."
              : "Nenhum bebê autorizado disponível nesta família no momento."}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {activeBabies.map((baby) => {
              const isSelected = baby.id === activeBabyId;
              const isConfirmingArchive = confirmArchiveId === baby.id;
              const isUploadingAvatar = uploadingAvatarId === baby.id;
              return (
                <li
                  key={baby.id}
                  className={`rounded-2xl border p-4 transition ${
                    isSelected
                      ? "border-[#2e6f6d] bg-[#e6f2f1]/45"
                      : "border-[#e9e2d8] bg-[#faf7f2]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#e6f2f1] text-sm font-extrabold text-[#2e6f6d]">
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
                          <span className="text-sm font-bold text-[#1c2731]">
                            {baby.name}
                          </span>
                          {baby.nickname && (
                            <span className="text-xs font-medium text-[#5a6772]">
                              ({baby.nickname})
                            </span>
                          )}
                          {isSelected && (
                            <span className="rounded-full bg-[#2e6f6d] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                              Ativo
                            </span>
                          )}
                        </div>
                        {baby.birth_date && (
                          <p className="mt-1 text-xs text-[#5a6772]">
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
                        {baby.allergies && (
                          <p className="mt-1 text-xs text-amber-900">
                            <strong>Alergias / restrições:</strong>{" "}
                            {baby.allergies}
                          </p>
                        )}
                        {baby.health_notes && (
                          <p className="mt-0.5 text-xs text-[#5a6772]">
                            <strong>Saúde (informativo):</strong>{" "}
                            {baby.health_notes}
                          </p>
                        )}
                        {baby.notes && (
                          <p className="mt-0.5 text-xs text-[#5a6772]">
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
                          className="cursor-pointer rounded-xl bg-[#2e6f6d] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#235957]"
                        >
                          Selecionar
                        </button>
                      )}
                      {canManageBabies && (
                        <label className="cursor-pointer rounded-xl border border-[#2e6f6d]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#2e6f6d] hover:bg-[#e6f2f1]">
                          {isUploadingAvatar ? "Enviando..." : "📷 Foto"}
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
                      )}
                      {canManageBabies && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmArchiveId(
                              isConfirmingArchive ? null : baby.id,
                            )
                          }
                          className="cursor-pointer rounded-xl border border-[#dcd4c8] bg-white px-3 py-1.5 text-xs font-semibold text-[#5a6772] hover:bg-slate-50"
                        >
                          Arquivar
                        </button>
                      )}
                    </div>
                  </div>

                  {isConfirmingArchive && (
                    <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                      <p className="font-semibold">
                        Arquivar o perfil de {baby.name}?
                      </p>
                      <p className="mt-1">
                        O bebê sai da lista ativa, mas todo o histórico de rotina
                        continua preservado e você pode reativar quando quiser.
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyBabyId === baby.id}
                          onClick={() => handleArchiveBaby(baby.id, true)}
                          className="cursor-pointer rounded-xl bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                        >
                          {busyBabyId === baby.id
                            ? "Arquivando..."
                            : "Confirmar arquivamento"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(null)}
                          className="cursor-pointer rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-950"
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
          <div className="mt-5 border-t border-[#e9e2d8] pt-4">
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className="cursor-pointer text-xs font-bold text-[#2e6f6d] hover:underline"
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e9e2d8] bg-slate-50 px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#1c2731]">
                        {baby.name}
                      </span>{" "}
                      <span className="text-[#5a6772]">(arquivado)</span>
                    </div>
                    {canManageBabies && (
                      <button
                        type="button"
                        disabled={busyBabyId === baby.id}
                        onClick={() => handleArchiveBaby(baby.id, false)}
                        className="cursor-pointer rounded-xl border border-[#2e6f6d] bg-white px-3 py-1 font-semibold text-[#2e6f6d] hover:bg-[#e6f2f1]"
                      >
                        Reativar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {canManageBabies && (
        <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs sm:p-6">
          <h2 className="text-base font-extrabold text-[#1c2731]">
            Cadastrar novo bebê
          </h2>
          <p className="mt-1 text-xs text-[#5a6772]">
            Você pode cadastrar quantos bebês precisar nesta família. Campos de
            saúde e alergias são opcionais e informativos.
          </p>

          <form
            onSubmit={handleCreateBaby}
            className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="babyName"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Nome do bebê *
              </label>
              <input
                id="babyName"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Lucas"
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babyNickname"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Apelido (opcional)
              </label>
              <input
                id="babyNickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ex.: Luquinha"
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babyBirthDate"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Data de nascimento (opcional)
              </label>
              <input
                id="babyBirthDate"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babySex"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Sexo (opcional)
              </label>
              <select
                id="babySex"
                value={sex}
                onChange={(e) => setSex(e.target.value as BabySex | "")}
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              >
                <option value="">Não informar</option>
                {(Object.keys(BABY_SEX_LABELS_PT_BR) as BabySex[]).map((k) => (
                  <option key={k} value={k}>
                    {BABY_SEX_LABELS_PT_BR[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="babyAllergies"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Alergias e restrições informadas (opcional)
              </label>
              <input
                id="babyAllergies"
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Ex.: Restrição alimentar informada pelos pais"
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babyHealthNotes"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Informações de saúde relevantes (opcional)
              </label>
              <input
                id="babyHealthNotes"
                type="text"
                value={healthNotes}
                onChange={(e) => setHealthNotes(e.target.value)}
                placeholder="Somente anotações dos responsáveis"
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="babyNotes"
                className="block text-xs font-semibold text-[#1c2731]"
              >
                Observações gerais de rotina (opcional)
              </label>
              <input
                id="babyNotes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Gosta de música calma antes das sonecas"
                className="mt-1.5 w-full rounded-xl border border-[#dcd4c8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-2xl bg-[#2e6f6d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#235957] disabled:opacity-60"
              >
                {saving ? "Cadastrando..." : "Cadastrar bebê"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
