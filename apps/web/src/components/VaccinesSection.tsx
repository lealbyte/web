"use client";

import {
  Info,
  MapPin,
  Plus,
  ShieldCheck,
  Syringe,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { BabyVaccineRecord } from "@babycare/types";
import { createVaccineSchema } from "@babycare/validation";
import {
  buildPrivateVaccineReceiptPath,
  formatIsoDateBR,
  getLocalDateKey,
} from "@babycare/domain";
import { EmptyState, FORM_INPUT_CLASS, PhotoUploader } from "@/components/ui";
import {
  PRIVATE_MEDIA_BUCKET,
  preparePrivateImageForUpload,
} from "@/lib/imagePrep";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface VaccinesSectionProps {
  familyId: string;
  babyId: string;
  babyName: string;
  userId: string;
  timeZone: string;
  isAdmin: boolean;
  canCreate: boolean;
  canUploadPhotos: boolean;
  canEditOwn: boolean;
  canEditAny: boolean;
  vaccines: BabyVaccineRecord[];
  onFeedback: (type: "success" | "error", text: string) => void;
}

const QUICK_DOSES = ["Dose única", "1ª dose", "2ª dose", "3ª dose", "Reforço"] as const;

/**
 * Tela 21 — Vacinas (Colorido Premium).
 * Registro estritamente manual de vacinas aplicadas com comprovante privado opcional (EXIF removido).
 * Nunca recomenda calendário vacinal nem doses sem validação clínica profissional.
 */
export function VaccinesSection({
  familyId,
  babyId,
  babyName,
  userId,
  timeZone,
  isAdmin,
  canCreate,
  canUploadPhotos,
  canEditOwn,
  canEditAny,
  vaccines,
  onFeedback,
}: VaccinesSectionProps) {
  const router = useRouter();
  const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);

  const [showForm, setShowForm] = useState(vaccines.length === 0 && canCreate);
  const [vaccineName, setVaccineName] = useState("");
  const [administeredOn, setAdministeredOn] = useState(todayKey);
  const [doseLabel, setDoseLabel] = useState("");
  const [clinicOrLocation, setClinicOrLocation] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxVaccine, setLightboxVaccine] =
    useState<BabyVaccineRecord | null>(null);

  function canModify(item: BabyVaccineRecord): boolean {
    return (
      isAdmin ||
      canEditAny ||
      (item.created_by === userId && canEditOwn)
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createVaccineSchema.safeParse({
      familyId,
      babyId,
      vaccineName,
      administeredOn,
      doseLabel,
      clinicOrLocation,
      lotNumber,
      notes,
      idempotencyKey: crypto.randomUUID(),
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ?? "Verifique os dados da vacina.",
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const vaccineId = crypto.randomUUID();
      let receiptStoragePath: string | null = null;

      if (receiptFile && canUploadPhotos) {
        const prepared = await preparePrivateImageForUpload(receiptFile);
        const photoId = crypto.randomUUID();
        const path = buildPrivateVaccineReceiptPath({
          familyId,
          babyId,
          vaccineId,
          photoId,
          extension: prepared.extension,
        });
        const { error: uploadError } = await supabase.storage
          .from(PRIVATE_MEDIA_BUCKET)
          .upload(path, prepared.blob, {
            contentType: prepared.mimeType,
            upsert: false,
          });
        if (uploadError) {
          onFeedback("error", translateAuthError(uploadError.message));
          return;
        }
        receiptStoragePath = path;
      }

      const { error } = await supabase.from("baby_vaccines").insert({
        id: vaccineId,
        family_id: parsed.data.familyId,
        baby_id: parsed.data.babyId,
        vaccine_name: parsed.data.vaccineName,
        administered_on: parsed.data.administeredOn,
        dose_label: parsed.data.doseLabel,
        clinic_or_location: parsed.data.clinicOrLocation,
        lot_number: parsed.data.lotNumber,
        receipt_storage_path: receiptStoragePath,
        notes: parsed.data.notes,
        idempotency_key: parsed.data.idempotencyKey,
        created_by: userId,
      });

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      setVaccineName("");
      setDoseLabel("");
      setClinicOrLocation("");
      setLotNumber("");
      setNotes("");
      setReceiptFile(null);
      setShowForm(false);
      onFeedback("success", "Vacina registrada na caderneta privada!");
      router.refresh();
    } catch (err) {
      onFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Erro inesperado ao salvar o registro de vacina.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSoftDelete(id: string) {
    setBusyId(id);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("baby_vaccines")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id);
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      setConfirmDeleteId(null);
      onFeedback("success", "Registro de vacina removido (auditoria preservada).");
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao remover o registro de vacina.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FAE8FF] text-[#C026D3]">
              <Syringe aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#172554]">
                Vacinas · {babyName}
              </h2>
              <p className="text-xs text-[#64748B]">
                Caderneta manual privada ({vaccines.length}{" "}
                {vaccines.length === 1 ? "registro" : "registros"})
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
              <span>{showForm ? "Fechar formulário" : "Registrar vacina"}</span>
            </button>
          )}
        </div>

        {/* Aviso obrigatório não-clínico */}
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#F5D0FE] bg-[#FDF4FF] px-3.5 py-3 text-xs leading-relaxed text-[#701A75]">
          <Info
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#C026D3]"
          />
          <p>
            <strong>Registro manual e informativo:</strong> o BabyCare apenas
            armazena os dados anotados pela família e{" "}
            <strong>não recomenda calendário vacinal nem doses</strong>. Siga
            sempre a orientação do pediatra e da caderneta oficial.
          </p>
        </div>

        {/* Formulário manual */}
        {showForm && canCreate && (
          <form
            onSubmit={handleCreate}
            className="mt-4 space-y-3.5 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vaccine-name"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Nome da vacina *
                </label>
                <input
                  id="vaccine-name"
                  type="text"
                  required
                  value={vaccineName}
                  onChange={(e) => setVaccineName(e.target.value)}
                  placeholder="Ex.: Pentavalente, BCG, Rotavírus..."
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="vaccine-date"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Data da aplicação *
                </label>
                <input
                  id="vaccine-date"
                  type="date"
                  required
                  value={administeredOn}
                  onChange={(e) => setAdministeredOn(e.target.value)}
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="vaccine-dose"
                className="block text-xs font-bold text-[#172554]"
              >
                Dose (opcional)
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {QUICK_DOSES.map((dose) => (
                  <button
                    key={dose}
                    type="button"
                    onClick={() =>
                      setDoseLabel(doseLabel === dose ? "" : dose)
                    }
                    className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold transition ${
                      doseLabel === dose
                        ? "border-[#C026D3] bg-[#C026D3] text-white"
                        : "border-[#F5D0FE] bg-white text-[#86198F] hover:bg-[#FAE8FF]"
                    }`}
                  >
                    {dose}
                  </button>
                ))}
              </div>
              <input
                id="vaccine-dose"
                type="text"
                value={doseLabel}
                onChange={(e) => setDoseLabel(e.target.value)}
                placeholder="Ou digite outra descrição de dose"
                className={`mt-2 ${FORM_INPUT_CLASS}`}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vaccine-location"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Clínica / posto (opcional)
                </label>
                <input
                  id="vaccine-location"
                  type="text"
                  value={clinicOrLocation}
                  onChange={(e) => setClinicOrLocation(e.target.value)}
                  placeholder="Ex.: UBS Centro"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="vaccine-lot"
                  className="block text-xs font-bold text-[#172554]"
                >
                  Lote (opcional)
                </label>
                <input
                  id="vaccine-lot"
                  type="text"
                  value={lotNumber}
                  onChange={(e) => setLotNumber(e.target.value)}
                  placeholder="Ex.: L2026A"
                  className={`mt-1 ${FORM_INPUT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="vaccine-notes"
                className="block text-xs font-bold text-[#172554]"
              >
                Observação (opcional)
              </label>
              <input
                id="vaccine-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Reação leve no local"
                className={`mt-1 ${FORM_INPUT_CLASS}`}
              />
            </div>

            {canUploadPhotos && (
              <PhotoUploader
                id="vaccine-receipt-photo"
                file={receiptFile}
                onChange={setReceiptFile}
                disabled={saving}
                label="Comprovante da vacina (opcional · privado)"
              />
            )}

            <button
              type="submit"
              disabled={saving}
              className="min-h-11 w-full cursor-pointer rounded-2xl bg-[#C026D3] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#A21CAF] disabled:opacity-60 sm:w-auto"
            >
              {saving ? "Salvando..." : "Salvar registro de vacina"}
            </button>
          </form>
        )}

        {/* Lista de vacinas */}
        <div className="mt-4">
          {vaccines.length === 0 ? (
            <EmptyState
              title="Nenhuma vacina registrada ainda"
              description="Anote manualmente as vacinas aplicadas e, se desejar, anexe uma foto privada do comprovante."
              icon={<Syringe aria-hidden="true" className="h-6 w-6" />}
              actionLabel={
                canCreate && !showForm ? "Registrar primeira vacina" : undefined
              }
              onAction={
                canCreate && !showForm ? () => setShowForm(true) : undefined
              }
            />
          ) : (
            <ul className="space-y-3">
              {vaccines.map((item) => {
                const editable = canModify(item);
                return (
                  <li
                    key={item.id}
                    className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#FAE8FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#86198F]">
                            {formatIsoDateBR(item.administered_on)}
                          </span>
                          {item.dose_label && (
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#172554] ring-1 ring-[#E2E8F0]">
                              {item.dose_label}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm font-extrabold text-[#172554]">
                          {item.vaccine_name}
                        </h3>
                      </div>
                    </div>

                    <div className="mt-2 space-y-1 text-xs text-[#64748B]">
                      {item.clinic_or_location && (
                        <p className="flex items-center gap-1.5">
                          <MapPin
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-[#C026D3]"
                          />
                          <span>
                            {item.clinic_or_location}
                            {item.lot_number ? ` · Lote ${item.lot_number}` : ""}
                          </span>
                        </p>
                      )}
                      {!item.clinic_or_location && item.lot_number && (
                        <p>Lote: {item.lot_number}</p>
                      )}
                      {item.notes && (
                        <p className="rounded-xl bg-white px-2.5 py-1.5 text-[#475569]">
                          {item.notes}
                        </p>
                      )}

                      {item.receipt_signed_url && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => setLightboxVaccine(item)}
                            className="group inline-flex cursor-pointer items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-2 text-left transition hover:border-[#C026D3]"
                          >
                            <div className="aspect-[4/3] w-16 overflow-hidden rounded-xl bg-[#F8FAFC]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.receipt_signed_url}
                                alt={`Comprovante de ${item.vaccine_name}`}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div>
                              <span className="block text-xs font-bold text-[#172554]">
                                Ver comprovante privado
                              </span>
                              <span className="block text-[10px] text-[#64748B]">
                                Link temporário · EXIF removido
                              </span>
                            </div>
                          </button>
                        </div>
                      )}

                      <p className="pt-1 text-[11px]">
                        Por <strong className="text-[#172554]">{item.author_name}</strong>
                      </p>
                    </div>

                    {editable && (
                      <div className="mt-3 flex justify-end border-t border-[#E2E8F0] pt-2.5">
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
                          Confirmar exclusão deste registro de vacina?
                        </span>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleSoftDelete(item.id)}
                          className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1 font-bold text-white"
                        >
                          {busyId === item.id ? "Excluindo..." : "Confirmar"}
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

      {/* Lightbox privado de comprovante */}
      {lightboxVaccine && lightboxVaccine.receipt_signed_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Comprovante privado de vacina"
          onClick={() => setLightboxVaccine(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/80 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[24px] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#172554]">
                  {lightboxVaccine.vaccine_name}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {formatIsoDateBR(lightboxVaccine.administered_on)} ·{" "}
                  {lightboxVaccine.author_name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar comprovante"
                onClick={() => setLightboxVaccine(null)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] px-3 text-xs font-bold text-[#64748B] hover:bg-[#F8FAFC]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Fechar</span>
              </button>
            </div>
            <div className="flex max-h-[65vh] items-center justify-center bg-[#0F172A]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxVaccine.receipt_signed_url}
                alt={`Comprovante de ${lightboxVaccine.vaccine_name}`}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5 px-4 py-3 text-[11px] font-medium text-[#64748B]">
              <ShieldCheck
                aria-hidden="true"
                className="h-4 w-4 text-[#10B981]"
              />
              <span>Link privado temporário (5 min) · EXIF/GPS removido</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
