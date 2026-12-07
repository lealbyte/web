"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { BabyRecord } from "@babycare/types";
import { createBabySchema } from "@babycare/validation";
import { formatBabyAgePtBr, formatIsoDateBR } from "@babycare/domain";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface BabiesSectionProps {
  familyId: string;
  userId: string;
  canManageBabies: boolean;
  babies: BabyRecord[];
  activeBabyId: string | null;
  onSelectBaby: (babyId: string) => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

export function BabiesSection({
  familyId,
  userId,
  canManageBabies,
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
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [busyBabyId, setBusyBabyId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  async function handleCreateBaby(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = createBabySchema.safeParse({
      familyId,
      name,
      nickname,
      birthDate,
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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-[#1f2933]">
          Bebês ativos ({activeBabies.length})
        </h2>
        <p className="mt-1 text-xs text-[#52606d]">
          Selecione qual bebê está ativo para consultar ou registrar a rotina.
        </p>

        {activeBabies.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#d6cfc4] bg-[#faf8f5] p-4 text-sm text-[#52606d]">
            {canManageBabies
              ? "Nenhum bebê cadastrado nesta família ainda. Use o formulário abaixo para adicionar o primeiro bebê."
              : "Nenhum bebê autorizado disponível nesta família no momento."}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {activeBabies.map((baby) => {
              const isSelected = baby.id === activeBabyId;
              const isConfirmingArchive = confirmArchiveId === baby.id;
              return (
                <li
                  key={baby.id}
                  className={`rounded-xl border p-4 transition ${
                    isSelected
                      ? "border-[#2e6f6d] bg-[#e6f2f1]/45"
                      : "border-[#e5e0d8] bg-[#faf8f5]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#1f2933]">
                          {baby.name}
                        </span>
                        {baby.nickname && (
                          <span className="text-xs font-medium text-[#52606d]">
                            ({baby.nickname})
                          </span>
                        )}
                        {isSelected && (
                          <span className="rounded-full bg-[#2e6f6d] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            Selecionado
                          </span>
                        )}
                      </div>
                      {baby.birth_date && (
                        <p className="mt-1 text-xs text-[#52606d]">
                          Nascimento: {formatIsoDateBR(baby.birth_date)} ·{" "}
                          {formatBabyAgePtBr(baby.birth_date)}
                        </p>
                      )}
                      {baby.notes && (
                        <p className="mt-1.5 text-xs text-[#52606d]">
                          {baby.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!isSelected && (
                        <button
                          type="button"
                          onClick={() => onSelectBaby(baby.id)}
                          className="cursor-pointer rounded-lg bg-[#2e6f6d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#245957]"
                        >
                          Selecionar
                        </button>
                      )}
                      {canManageBabies && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmArchiveId(
                              isConfirmingArchive ? null : baby.id,
                            )
                          }
                          className="cursor-pointer rounded-lg border border-[#d6cfc4] bg-white px-3 py-1.5 text-xs font-semibold text-[#52606d] hover:bg-slate-50"
                        >
                          Arquivar
                        </button>
                      )}
                    </div>
                  </div>

                  {isConfirmingArchive && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                      <p className="font-semibold">
                        Arquivar o perfil de {baby.name}?
                      </p>
                      <p className="mt-1">
                        O bebê sai da lista ativa, mas todo o histórico de sono
                        e rotina continua preservado e você pode reativar quando
                        quiser.
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyBabyId === baby.id}
                          onClick={() => handleArchiveBaby(baby.id, true)}
                          className="cursor-pointer rounded-lg bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                        >
                          {busyBabyId === baby.id
                            ? "Arquivando..."
                            : "Confirmar arquivamento"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(null)}
                          className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-950"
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
          <div className="mt-5 border-t border-[#e5e0d8] pt-4">
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className="cursor-pointer text-xs font-semibold text-[#2e6f6d] hover:underline"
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e0d8] bg-slate-50 px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#1f2933]">
                        {baby.name}
                      </span>{" "}
                      <span className="text-[#52606d]">(arquivado)</span>
                    </div>
                    {canManageBabies && (
                      <button
                        type="button"
                        disabled={busyBabyId === baby.id}
                        onClick={() => handleArchiveBaby(baby.id, false)}
                        className="cursor-pointer rounded-lg border border-[#2e6f6d] bg-white px-3 py-1 font-semibold text-[#2e6f6d] hover:bg-[#e6f2f1]"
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
        <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-[#1f2933]">
            Cadastrar novo bebê
          </h2>
          <p className="mt-1 text-xs text-[#52606d]">
            Você pode cadastrar quantos bebês precisar nesta família.
          </p>

          <form
            onSubmit={handleCreateBaby}
            className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="babyName"
                className="block text-sm font-medium text-[#1f2933]"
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
                className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babyNickname"
                className="block text-sm font-medium text-[#1f2933]"
              >
                Apelido (opcional)
              </label>
              <input
                id="babyNickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ex.: Luquinha"
                className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babyBirthDate"
                className="block text-sm font-medium text-[#1f2933]"
              >
                Data de nascimento (opcional)
              </label>
              <input
                id="babyBirthDate"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div>
              <label
                htmlFor="babyNotes"
                className="block text-sm font-medium text-[#1f2933]"
              >
                Observações gerais (opcional)
              </label>
              <input
                id="babyNotes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Preferências de rotina"
                className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-xl bg-[#2e6f6d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:opacity-60"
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
