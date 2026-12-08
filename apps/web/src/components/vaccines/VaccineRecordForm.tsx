"use client";

import {
  AlertTriangle,
  CalendarClock,
  Check,
  History,
  Info,
  Search,
  ShieldCheck,
  Syringe,
  X,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import {
  VACCINE_DOSE_LABELS_PT_BR,
  VACCINE_LOCATION_TYPE_LABELS_PT_BR,
  VACCINE_RECORD_ORIGIN_LABELS_PT_BR,
  VACCINE_VERIFICATION_LABELS_PT_BR,
  type BabyVaccineRecord,
  type DoctorRecord,
  type VaccineAttachmentKind,
  type VaccineDoseCode,
  type VaccineLocationType,
  type VaccineRecordOrigin,
  type VaccineScheduleSource,
  type VaccineVerificationStatus,
} from "@babycare/types";
import { createVaccineSchema } from "@babycare/validation";
import {
  VACCINE_ANATOMICAL_SITES_PT_BR,
  VACCINE_MANUFACTURERS_PT_BR,
  VACCINE_ROUTES_PT_BR,
  VACCINE_SCHEDULE_METADATA,
  buildPrivateVaccineReceiptPath,
  checkVaccineEntryConflicts,
  detectPotentialDuplicateVaccineRecord,
  formatIsoDateBR,
  getLocalDateKey,
  getVaccineCatalogItem,
  searchVaccineCatalog,
  suggestNextDoseForVaccine,
  type EvaluatedVaccineSlot,
  type VaccineCatalogItem,
} from "@babycare/domain";
import { FORM_INPUT_CLASS, PhotoUploader } from "@/components/ui";
import {
  PRIVATE_MEDIA_BUCKET,
  preparePrivateImageForUpload,
} from "@/lib/imagePrep";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface VaccineRecordFormProps {
  familyId: string;
  babyId: string;
  babyName: string;
  babyBirthDate: string | null;
  userId: string;
  timeZone: string;
  activeSchedule: VaccineScheduleSource;
  canUploadPhotos: boolean;
  doctors: DoctorRecord[];
  existingVaccines: BabyVaccineRecord[];
  prefillSlot?: EvaluatedVaccineSlot | null;
  editingVaccine?: BabyVaccineRecord | null;
  historicalMode?: boolean;
  onClose: () => void;
  onSaved: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

const ATTACHMENT_KIND_LABELS: Record<VaccineAttachmentKind, string> = {
  receipt: "Comprovante de vacinação",
  card_photo: "Foto da carteirinha física",
  label: "Etiqueta / selo do frasco",
  declaration: "Declaração da clínica / UBS",
  other: "Outro documento",
};

export function VaccineRecordForm({
  familyId,
  babyId,
  babyName,
  babyBirthDate,
  userId,
  timeZone,
  activeSchedule,
  canUploadPhotos,
  doctors,
  existingVaccines,
  prefillSlot = null,
  editingVaccine = null,
  historicalMode = false,
  onClose,
  onSaved,
  onFeedback,
}: VaccineRecordFormProps) {
  const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);
  const isEditing = Boolean(editingVaccine);

  const initialCatalogItem: VaccineCatalogItem | null = useMemo(() => {
    if (editingVaccine?.vaccine_code) {
      return getVaccineCatalogItem(editingVaccine.vaccine_code);
    }
    if (prefillSlot?.catalogItem) {
      return prefillSlot.catalogItem;
    }
    if (prefillSlot?.rule.vaccineCode) {
      return getVaccineCatalogItem(prefillSlot.rule.vaccineCode);
    }
    return null;
  }, [editingVaccine, prefillSlot]);

  const [useCustomVaccine, setUseCustomVaccine] = useState<boolean>(
    Boolean(editingVaccine && !editingVaccine.vaccine_code),
  );
  const [catalogSearch, setCatalogSearch] = useState("");
  const [selectedVaccineCode, setSelectedVaccineCode] = useState<string>(
    initialCatalogItem?.code ?? "",
  );
  const [customVaccineName, setCustomVaccineName] = useState<string>(
    editingVaccine && !editingVaccine.vaccine_code
      ? editingVaccine.vaccine_name
      : "",
  );

  const selectedCatalogItem = useMemo(
    () =>
      !useCustomVaccine && selectedVaccineCode
        ? getVaccineCatalogItem(selectedVaccineCode)
        : null,
    [useCustomVaccine, selectedVaccineCode],
  );

  const doseSuggestion = useMemo(
    () =>
      suggestNextDoseForVaccine({
        vaccineCode: selectedCatalogItem?.code ?? null,
        scheduleSource: activeSchedule,
        existingRecords: existingVaccines.filter(
          (v) => !editingVaccine || v.id !== editingVaccine.id,
        ),
      }),
    [selectedCatalogItem, activeSchedule, existingVaccines, editingVaccine],
  );

  const [doseCode, setDoseCode] = useState<VaccineDoseCode>(
    editingVaccine?.dose_code ??
      prefillSlot?.rule.doseCode ??
      doseSuggestion.suggestedDoseCode,
  );
  const [customDoseLabel, setCustomDoseLabel] = useState<string>(
    editingVaccine?.dose_label ?? "",
  );

  const [administeredOn, setAdministeredOn] = useState<string>(
    editingVaccine?.administered_on ??
      (historicalMode ? "" : todayKey),
  );
  const [administeredTime, setAdministeredTime] = useState<string>(
    editingVaccine?.administered_time?.slice(0, 5) ?? "",
  );

  const initialManufacturer = editingVaccine?.manufacturer ?? "";
  const isPresetManufacturer =
    initialManufacturer === "" ||
    (VACCINE_MANUFACTURERS_PT_BR as readonly string[]).includes(
      initialManufacturer,
    );

  const [manufacturerSelect, setManufacturerSelect] = useState<string>(
    isPresetManufacturer ? initialManufacturer : "Outro",
  );
  const [customManufacturer, setCustomManufacturer] = useState<string>(
    isPresetManufacturer ? "" : initialManufacturer,
  );

  const [lotNumber, setLotNumber] = useState<string>(
    editingVaccine?.lot_number ?? "",
  );
  const [locationType, setLocationType] = useState<VaccineLocationType | "">(
    editingVaccine?.location_type ??
      (activeSchedule === "pni" ? "ubs" : "private_clinic"),
  );
  const [clinicOrLocation, setClinicOrLocation] = useState<string>(
    editingVaccine?.clinic_or_location ?? "",
  );
  const [doctorId, setDoctorId] = useState<string>(
    editingVaccine?.doctor_id ?? "",
  );
  const [professionalName, setProfessionalName] = useState<string>(
    editingVaccine?.professional_name ?? "",
  );
  const [administrationRoute, setAdministrationRoute] = useState<string>(
    editingVaccine?.administration_route ??
      initialCatalogItem?.allowedRoutes[0] ??
      "",
  );
  const [anatomicalSite, setAnatomicalSite] = useState<string>(
    editingVaccine?.anatomical_site ??
      initialCatalogItem?.suggestedSites[0] ??
      "",
  );

  const [isHistoricalEntry, setIsHistoricalEntry] = useState<boolean>(
    editingVaccine?.is_historical_entry ?? historicalMode,
  );
  const [recordOrigin, setRecordOrigin] = useState<VaccineRecordOrigin>(
    editingVaccine?.record_origin ??
      (historicalMode ? "physical_card" : "manual_family"),
  );
  const [verificationStatus, setVerificationStatus] =
    useState<VaccineVerificationStatus>(
      editingVaccine?.verification_status ?? "family_reported",
    );

  const [notes, setNotes] = useState<string>(editingVaccine?.notes ?? "");
  const [adverseReactionNotes, setAdverseReactionNotes] = useState<string>(
    editingVaccine?.adverse_reaction_notes ?? "",
  );

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [attachmentKind, setAttachmentKind] = useState<VaccineAttachmentKind>(
    historicalMode ? "card_photo" : "receipt",
  );
  const [saving, setSaving] = useState(false);

  const activeDoctors = useMemo(
    () => doctors.filter((d) => d.is_active || d.id === doctorId),
    [doctors, doctorId],
  );

  const filteredCatalog = useMemo(() => {
    const results = searchVaccineCatalog(catalogSearch);
    // Prioriza vacinas do calendário selecionado quando não há busca digitada
    if (!catalogSearch.trim()) {
      return [...results].sort((a, b) => {
        const aIn = a.availableIn.includes(activeSchedule) ? 0 : 1;
        const bIn = b.availableIn.includes(activeSchedule) ? 0 : 1;
        return aIn - bIn;
      });
    }
    return results;
  }, [catalogSearch, activeSchedule]);

  const effectiveVaccineName = useCustomVaccine
    ? customVaccineName.trim()
    : (selectedCatalogItem?.displayName ?? "");

  const effectiveManufacturer =
    manufacturerSelect === "Outro"
      ? customManufacturer.trim()
      : manufacturerSelect.trim();

  const manufacturerOptions = useMemo(() => {
    const preferred = selectedCatalogItem?.commonManufacturers ?? [];
    const merged = new Set<string>([
      ...preferred,
      ...VACCINE_MANUFACTURERS_PT_BR,
    ]);
    return [...merged];
  }, [selectedCatalogItem]);

  const routeOptions = useMemo(() => {
    const preferred = selectedCatalogItem?.allowedRoutes ?? [];
    const merged = new Set<string>([...preferred, ...VACCINE_ROUTES_PT_BR]);
    return [...merged];
  }, [selectedCatalogItem]);

  const siteOptions = useMemo(() => {
    const preferred = selectedCatalogItem?.suggestedSites ?? [];
    const merged = new Set<string>([
      ...preferred,
      ...VACCINE_ANATOMICAL_SITES_PT_BR,
    ]);
    return [...merged];
  }, [selectedCatalogItem]);

  const potentialDuplicate = useMemo(() => {
    if (!effectiveVaccineName || !administeredOn) return null;
    return detectPotentialDuplicateVaccineRecord({
      vaccineCode: selectedCatalogItem?.code ?? null,
      vaccineName: effectiveVaccineName,
      doseCode,
      administeredOn,
      existingRecords: existingVaccines,
      ignoreRecordId: editingVaccine?.id,
    });
  }, [
    effectiveVaccineName,
    administeredOn,
    selectedCatalogItem,
    doseCode,
    existingVaccines,
    editingVaccine,
  ]);

  const conflictWarnings = useMemo(() => {
    if (!administeredOn || !selectedCatalogItem) return [];
    return checkVaccineEntryConflicts({
      birthDate: babyBirthDate,
      vaccineCode: selectedCatalogItem.code,
      doseCode,
      administeredOn,
      scheduleSource: activeSchedule,
      existingRecords: existingVaccines.filter(
        (v) => !editingVaccine || v.id !== editingVaccine.id,
      ),
    });
  }, [
    administeredOn,
    selectedCatalogItem,
    babyBirthDate,
    doseCode,
    activeSchedule,
    existingVaccines,
    editingVaccine,
  ]);

  const isFutureDate = Boolean(administeredOn && administeredOn > todayKey);

  function handleSelectCatalogVaccine(item: VaccineCatalogItem) {
    setUseCustomVaccine(false);
    setSelectedVaccineCode(item.code);
    const suggestion = suggestNextDoseForVaccine({
      vaccineCode: item.code,
      scheduleSource: activeSchedule,
      existingRecords: existingVaccines.filter(
        (v) => !editingVaccine || v.id !== editingVaccine.id,
      ),
    });
    setDoseCode(suggestion.suggestedDoseCode);
    setAdministrationRoute(item.allowedRoutes[0] ?? "");
    setAnatomicalSite(item.suggestedSites[0] ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!effectiveVaccineName) {
      onFeedback(
        "error",
        "Selecione uma vacina no catálogo ou informe o nome manualmente.",
      );
      return;
    }

    if (!administeredOn) {
      onFeedback("error", "Informe a data real da aplicação.");
      return;
    }

    // Regra clínica crítica: nunca marcar vacina futura/agendada como aplicada
    if (administeredOn > todayKey) {
      onFeedback(
        "error",
        "Uma vacina futura ou agendada não pode ser marcada como aplicada. Confirme o registro somente após a aplicação real.",
      );
      return;
    }

    const effectiveDoseLabel =
      doseCode === "additional_other" && customDoseLabel.trim()
        ? customDoseLabel.trim()
        : VACCINE_DOSE_LABELS_PT_BR[doseCode];

    const effectiveVerification: VaccineVerificationStatus = receiptFile
      ? "receipt_attached"
      : verificationStatus;

    const autoReviewReasons: string[] = [...conflictWarnings];
    if (potentialDuplicate) {
      autoReviewReasons.push(
        `Possível duplicidade com registro já existente em ${formatIsoDateBR(potentialDuplicate.administered_on)}.`,
      );
    }
    const needsReview = autoReviewReasons.length > 0;
    const reviewReason = needsReview ? autoReviewReasons.join(" ") : null;

    const scheduleMetadata = VACCINE_SCHEDULE_METADATA[activeSchedule];
    const resolvedScheduleSource: "pni" | "sbim" | "other" = selectedCatalogItem
      ? selectedCatalogItem.availableIn.includes(activeSchedule)
        ? activeSchedule
        : selectedCatalogItem.availableIn[0] ?? "other"
      : "other";

    const parsed = createVaccineSchema.safeParse({
      familyId,
      babyId,
      vaccineCode: selectedCatalogItem?.code ?? null,
      vaccineName: effectiveVaccineName,
      administeredOn,
      administeredTime: administeredTime || null,
      doseCode,
      doseLabel: effectiveDoseLabel,
      scheduleSource: resolvedScheduleSource,
      scheduleVersion:
        resolvedScheduleSource === "other" ? null : scheduleMetadata.version,
      manufacturer: effectiveManufacturer || null,
      locationType: locationType || null,
      clinicOrLocation: clinicOrLocation || null,
      lotNumber: lotNumber || null,
      doctorId: doctorId || null,
      professionalName: professionalName || null,
      administrationRoute: administrationRoute || null,
      anatomicalSite: anatomicalSite || null,
      adverseReactionNotes: adverseReactionNotes || null,
      recordOrigin,
      isHistoricalEntry,
      verificationStatus: effectiveVerification,
      needsReview,
      reviewReason,
      notes: notes || null,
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
      const targetVaccineId = editingVaccine?.id ?? crypto.randomUUID();
      let uploadedPath: string | null =
        editingVaccine?.receipt_storage_path ?? null;
      let preparedUploadMeta: {
        path: string;
        mimeType: string;
        sizeBytes: number;
      } | null = null;

      if (receiptFile && canUploadPhotos) {
        const prepared = await preparePrivateImageForUpload(receiptFile);
        const photoId = crypto.randomUUID();
        const path = buildPrivateVaccineReceiptPath({
          familyId,
          babyId,
          vaccineId: targetVaccineId,
          photoId,
          extension: prepared.extension,
        });

        const { error: uploadError } = await supabase.storage
          .from(PRIVATE_MEDIA_BUCKET)
          .upload(path, prepared.blob, {
            contentType: prepared.mimeType,
            upsert: false,
            cacheControl: "3600",
          });

        if (uploadError) {
          onFeedback(
            "error",
            `Não foi possível enviar o comprovante privado: ${translateAuthError(uploadError.message)}`,
          );
          return;
        }
        uploadedPath = path;
        preparedUploadMeta = {
          path,
          mimeType: prepared.mimeType,
          sizeBytes: prepared.sizeBytes,
        };
      }

      const payload = {
        vaccine_code: parsed.data.vaccineCode,
        vaccine_name: parsed.data.vaccineName,
        administered_on: parsed.data.administeredOn,
        administered_time: parsed.data.administeredTime,
        dose_code: parsed.data.doseCode,
        dose_label: parsed.data.doseLabel,
        schedule_source: parsed.data.scheduleSource,
        schedule_version: parsed.data.scheduleVersion,
        manufacturer: parsed.data.manufacturer,
        location_type: parsed.data.locationType,
        clinic_or_location: parsed.data.clinicOrLocation,
        lot_number: parsed.data.lotNumber,
        doctor_id: parsed.data.doctorId,
        professional_name: parsed.data.professionalName,
        administration_route: parsed.data.administrationRoute,
        anatomical_site: parsed.data.anatomicalSite,
        adverse_reaction_notes: parsed.data.adverseReactionNotes,
        record_origin: parsed.data.recordOrigin,
        is_historical_entry: parsed.data.isHistoricalEntry,
        verification_status: parsed.data.verificationStatus,
        needs_review: parsed.data.needsReview,
        review_reason: parsed.data.reviewReason,
        receipt_storage_path: uploadedPath,
        notes: parsed.data.notes,
      };

      if (isEditing && editingVaccine) {
        const { error } = await supabase
          .from("baby_vaccines")
          .update(payload)
          .eq("id", editingVaccine.id)
          .eq("family_id", familyId);

        if (error) {
          onFeedback("error", translateAuthError(error.message));
          return;
        }
      } else {
        const { error } = await supabase.from("baby_vaccines").insert({
          id: targetVaccineId,
          family_id: familyId,
          baby_id: babyId,
          ...payload,
          idempotency_key: parsed.data.idempotencyKey,
          created_by: userId,
        });

        if (error) {
          onFeedback("error", translateAuthError(error.message));
          return;
        }
      }

      if (preparedUploadMeta) {
        const { error: attError } = await supabase
          .from("baby_vaccine_attachments")
          .insert({
            family_id: familyId,
            baby_id: babyId,
            vaccine_id: targetVaccineId,
            storage_path: preparedUploadMeta.path,
            mime_type: preparedUploadMeta.mimeType,
            size_bytes: preparedUploadMeta.sizeBytes,
            attachment_kind: attachmentKind,
            uploaded_by: userId,
          });
        if (attError) {
          // O registro principal já foi salvo e o receipt_storage_path preservado
          onFeedback(
            "success",
            `Vacina salva! Aviso ao registrar anexo adicional: ${translateAuthError(attError.message)}`,
          );
          onSaved();
          return;
        }
      }

      onFeedback(
        "success",
        isEditing
          ? `Registro de ${parsed.data.vaccineName} atualizado com sucesso.`
          : needsReview
            ? `Aplicação de ${parsed.data.vaccineName} confirmada e sinalizada para revisão.`
            : `Aplicação de ${parsed.data.vaccineName} (${effectiveDoseLabel}) confirmada na caderneta de ${babyName}.`,
      );
      onSaved();
    } catch (err) {
      onFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Erro inesperado ao salvar a vacina.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-[24px] border border-[#DDD6FE] bg-white p-5 shadow-[0_8px_24px_-6px_rgba(124,58,237,0.12)] sm:p-6"
    >
      {/* Cabeçalho do formulário */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]"
          >
            {isHistoricalEntry ? (
              <History className="h-5 w-5" />
            ) : (
              <Syringe className="h-5 w-5" />
            )}
          </span>
          <div>
            <h3 className="text-base font-extrabold text-[#172554]">
              {isEditing
                ? "Editar aplicação de vacina"
                : isHistoricalEntry
                  ? `Registrar dose histórica · ${babyName}`
                  : prefillSlot
                    ? `Confirmar aplicação · ${prefillSlot.catalogItem?.displayName ?? prefillSlot.rule.vaccineCode}`
                    : `Registrar vacina aplicada · ${babyName}`}
            </h3>
            <p className="text-xs text-[#64748B]">
              {isHistoricalEntry
                ? "Transcreva aplicações anteriores à criação da conta com a data exata da caderneta física."
                : "Confirme os dados reais da aplicação. Nenhuma vacina prevista é marcada como aplicada automaticamente."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar formulário de vacina"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#172554]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 1. Seleção da vacina (Catálogo pesquisável + opção livre) */}
      <div className="space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="vaccineCatalogSearch"
            className="text-xs font-extrabold text-[#172554]"
          >
            1. Qual vacina foi aplicada? *
          </label>
          <button
            type="button"
            onClick={() => {
              setUseCustomVaccine((prev) => !prev);
            }}
            className="cursor-pointer text-xs font-bold text-[#7C3AED] underline-offset-2 hover:underline"
          >
            {useCustomVaccine
              ? "Voltar para o catálogo pesquisável"
              : "Não encontrou? Digitar manualmente"}
          </button>
        </div>

        {useCustomVaccine ? (
          <div>
            <input
              id="customVaccineName"
              type="text"
              required
              value={customVaccineName}
              onChange={(e) => setCustomVaccineName(e.target.value)}
              placeholder="Ex.: Vacina especial ou imunobiológico fora do catálogo"
              className={FORM_INPUT_CLASS}
            />
            <p className="mt-1 text-[11px] text-[#64748B]">
              Registros manuais em texto livre ficam salvos normalmente no
              histórico e na carteirinha.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              />
              <input
                id="vaccineCatalogSearch"
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Buscar por nome, sigla ou doença (ex.: Pneumo 20, Meningo B, Hexa, BCG...)"
                className={`${FORM_INPUT_CLASS} pl-10`}
              />
            </div>

            {selectedCatalogItem && (
              <div className="rounded-2xl border border-[#7C3AED] bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[#172554]">
                      {selectedCatalogItem.displayName}
                    </p>
                    <p className="text-[11px] font-medium text-[#64748B]">
                      {selectedCatalogItem.valencyOrComposition}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {selectedCatalogItem.availableIn.map((src) => (
                      <span
                        key={src}
                        className="rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#6D28D9]"
                      >
                        {src === "pni" ? "PNI" : "SBIm"}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#475569]">
                  <strong>Protege contra:</strong>{" "}
                  {selectedCatalogItem.preventedDiseases}
                </p>
              </div>
            )}

            <div
              role="listbox"
              aria-label="Catálogo de vacinas"
              className="max-h-52 space-y-1.5 overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-2"
            >
              {filteredCatalog.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[#64748B]">
                  Nenhuma vacina encontrada para &ldquo;{catalogSearch}&rdquo;.
                  Você pode clicar em &ldquo;Digitar manualmente&rdquo; acima.
                </p>
              ) : (
                filteredCatalog.map((item) => {
                  const selected = selectedVaccineCode === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelectCatalogVaccine(item)}
                      className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                        selected
                          ? "border-[#7C3AED] bg-[#F3EEFF]"
                          : "border-transparent hover:border-[#E2E8F0] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#172554]">
                          {item.displayName}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {item.valencyOrComposition}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.availableIn.map((src) => (
                          <span
                            key={src}
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              src === "pni"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-sky-50 text-sky-700"
                            }`}
                          >
                            {src === "pni" ? "PNI" : "SBIm"}
                          </span>
                        ))}
                        {selected && (
                          <Check className="h-4 w-4 text-[#7C3AED]" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Dose contextual e Data real da aplicação */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs font-extrabold text-[#172554]">
              2. Dose aplicada *
            </span>
            {selectedCatalogItem && doseSuggestion.suggestedRule && (
              <span className="rounded-full bg-[#F3EEFF] px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                Sugerida pelo histórico:{" "}
                {VACCINE_DOSE_LABELS_PT_BR[doseSuggestion.suggestedDoseCode]} (
                {doseSuggestion.suggestedRule.phaseLabel})
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {doseSuggestion.availableDoseCodes.map((code) => {
              const active = doseCode === code;
              const isSuggested =
                Boolean(selectedCatalogItem) &&
                code === doseSuggestion.suggestedDoseCode;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setDoseCode(code)}
                  className={`min-h-10 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                      : isSuggested
                        ? "border-[#A78BFA] bg-[#FAF8FF] text-[#6D28D9]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA]"
                  }`}
                >
                  {VACCINE_DOSE_LABELS_PT_BR[code]}
                </button>
              );
            })}
          </div>
          {doseCode === "additional_other" && (
            <input
              type="text"
              value={customDoseLabel}
              onChange={(e) => setCustomDoseLabel(e.target.value)}
              placeholder="Especifique a dose (ex.: Dose de campanha, 4ª dose)"
              className={`mt-2 ${FORM_INPUT_CLASS}`}
            />
          )}
        </div>

        <div>
          <label
            htmlFor="vaccineAdministeredOn"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Data da aplicação *
          </label>
          <input
            id="vaccineAdministeredOn"
            type="date"
            required
            max={todayKey}
            value={administeredOn}
            onChange={(e) => setAdministeredOn(e.target.value)}
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
          <p className="mt-1 text-[11px] text-[#64748B]">
            Aceita qualquer data passada (inclusive anterior à criação da conta).
          </p>
        </div>

        <div>
          <label
            htmlFor="vaccineAdministeredTime"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Horário (opcional)
          </label>
          <input
            id="vaccineAdministeredTime"
            type="time"
            value={administeredTime}
            onChange={(e) => setAdministeredTime(e.target.value)}
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
        </div>
      </div>

      {/* Alertas preventivos (futuro, duplicidade, idade/intervalo mínimo) */}
      {isFutureDate && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-[#FEF2F2] p-3.5 text-xs text-red-900"
        >
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>
            <strong>Data futura não permitida como aplicada:</strong> vacinas
            agendadas ou prescritas só podem ser confirmadas após a aplicação
            real.
          </span>
        </div>
      )}

      {potentialDuplicate && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Possível registro duplicado:</strong> já existe{" "}
            <strong>{potentialDuplicate.vaccine_name}</strong> registrada em{" "}
            <strong>{formatIsoDateBR(potentialDuplicate.administered_on)}</strong>
            . Se confirmar mesmo assim, o registro será salvo e sinalizado para
            revisão.
          </span>
        </div>
      )}

      {conflictWarnings.length > 0 && (
        <div
          role="status"
          className="space-y-1.5 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-xs text-amber-950"
        >
          <div className="flex items-center gap-2 font-extrabold text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Atenção para conferência (não bloqueia o registro)</span>
          </div>
          <ul className="list-disc space-y-1 pl-5">
            {conflictWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 3. Fabricante, Lote e Local da aplicação */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="vaccineManufacturer"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Fabricante / laboratório (opcional)
          </label>
          <select
            id="vaccineManufacturer"
            value={manufacturerSelect}
            onChange={(e) => setManufacturerSelect(e.target.value)}
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          >
            <option value="">Não informado</option>
            {manufacturerOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {manufacturerSelect === "Outro" && (
            <input
              type="text"
              value={customManufacturer}
              onChange={(e) => setCustomManufacturer(e.target.value)}
              placeholder="Digite o nome do fabricante"
              className={`mt-2 ${FORM_INPUT_CLASS}`}
            />
          )}
        </div>

        <div>
          <label
            htmlFor="vaccineLot"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Lote (opcional)
          </label>
          <input
            id="vaccineLot"
            type="text"
            value={lotNumber}
            onChange={(e) => setLotNumber(e.target.value)}
            placeholder="Ex.: L2026A89"
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor="vaccineLocationType"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Tipo de local (opcional)
          </label>
          <select
            id="vaccineLocationType"
            value={locationType}
            onChange={(e) =>
              setLocationType(e.target.value as VaccineLocationType | "")
            }
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          >
            <option value="">Não informado</option>
            {(
              Object.entries(VACCINE_LOCATION_TYPE_LABELS_PT_BR) as Array<
                [VaccineLocationType, string]
              >
            ).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="vaccineClinic"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Nome da clínica, UBS ou hospital (opcional)
          </label>
          <input
            id="vaccineClinic"
            type="text"
            value={clinicOrLocation}
            onChange={(e) => setClinicOrLocation(e.target.value)}
            placeholder="Ex.: UBS Vila Mariana ou Clínica VacinaKids"
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor="vaccineDoctor"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Médico responsável (opcional)
          </label>
          <select
            id="vaccineDoctor"
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          >
            <option value="">Nenhum médico vinculado</option>
            {activeDoctors.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.crm_number && doc.crm_state
                  ? `${doc.full_name} · CRM ${doc.crm_number}/${doc.crm_state}`
                  : doc.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="vaccineProfessional"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Profissional / aplicador (opcional)
          </label>
          <input
            id="vaccineProfessional"
            type="text"
            value={professionalName}
            onChange={(e) => setProfessionalName(e.target.value)}
            placeholder="Ex.: Enf. Carla · COREN 12345"
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor="vaccineRoute"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Via de administração (opcional)
          </label>
          <select
            id="vaccineRoute"
            value={administrationRoute}
            onChange={(e) => setAdministrationRoute(e.target.value)}
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          >
            <option value="">Não informada</option>
            {routeOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="vaccineSite"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Local anatômico (opcional)
          </label>
          <select
            id="vaccineSite"
            value={anatomicalSite}
            onChange={(e) => setAnatomicalSite(e.target.value)}
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          >
            <option value="">Não informado</option>
            {siteOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4. Origem, registro histórico e status de verificação */}
      <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#172554]">
          <input
            type="checkbox"
            checked={isHistoricalEntry}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsHistoricalEntry(checked);
              if (checked && recordOrigin === "manual_family") {
                setRecordOrigin("physical_card");
              }
            }}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7C3AED] focus:ring-[#7C3AED]"
          />
          <span>
            Registro histórico anterior à criação da conta no BabyCare
            <span className="mt-0.5 block font-normal text-[#64748B]">
              Marque quando estiver transcrevendo doses antigas da carteirinha
              física ou de comprovantes anteriores.
            </span>
          </span>
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="vaccineRecordOrigin"
              className="block text-xs font-extrabold text-[#172554]"
            >
              Origem da informação
            </label>
            <select
              id="vaccineRecordOrigin"
              value={recordOrigin}
              onChange={(e) =>
                setRecordOrigin(e.target.value as VaccineRecordOrigin)
              }
              className={`mt-1.5 ${FORM_INPUT_CLASS}`}
            >
              {(
                Object.entries(VACCINE_RECORD_ORIGIN_LABELS_PT_BR) as Array<
                  [VaccineRecordOrigin, string]
                >
              ).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="vaccineVerificationStatus"
              className="block text-xs font-extrabold text-[#172554]"
            >
              Situação de conferência
            </label>
            <select
              id="vaccineVerificationStatus"
              value={receiptFile ? "receipt_attached" : verificationStatus}
              disabled={Boolean(receiptFile)}
              onChange={(e) =>
                setVerificationStatus(
                  e.target.value as VaccineVerificationStatus,
                )
              }
              className={`mt-1.5 ${FORM_INPUT_CLASS}`}
            >
              {(
                Object.entries(VACCINE_VERIFICATION_LABELS_PT_BR) as Array<
                  [VaccineVerificationStatus, string]
                >
              ).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 5. Comprovante privado e Observações */}
      {canUploadPhotos && (
        <div className="space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#172554]">
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              Comprovante privado (foto da carteirinha, selo ou recibo)
            </span>
            <select
              aria-label="Tipo de comprovante"
              value={attachmentKind}
              onChange={(e) =>
                setAttachmentKind(e.target.value as VaccineAttachmentKind)
              }
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#172554]"
            >
              {(
                Object.entries(ATTACHMENT_KIND_LABELS) as Array<
                  [VaccineAttachmentKind, string]
                >
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <PhotoUploader
            file={receiptFile}
            onChange={setReceiptFile}
            disabled={saving}
            label="Anexar imagem privada (metadados EXIF removidos automaticamente)"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="vaccineAdverse"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Reações observadas após a dose (opcional)
          </label>
          <textarea
            id="vaccineAdverse"
            rows={2}
            value={adverseReactionNotes}
            onChange={(e) => setAdverseReactionNotes(e.target.value)}
            placeholder="Ex.: Febre baixa à noite, vermelhidão leve no local"
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
        </div>

        <div>
          <label
            htmlFor="vaccineNotes"
            className="block text-xs font-extrabold text-[#172554]"
          >
            Observações gerais (opcional)
          </label>
          <textarea
            id="vaccineNotes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Aplicada junto com outras doses do mês"
            className={`mt-1.5 ${FORM_INPUT_CLASS}`}
          />
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]" />
        <span>
          O BabyCare organiza e registra informações fornecidas pelos
          responsáveis. Em caso de dúvida sobre esquema vacinal, atraso ou
          reação, consulte o pediatra ou a sala de vacina.
        </span>
      </div>

      {/* Ações */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-11 cursor-pointer rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F8FAFC]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving || isFutureDate}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Check aria-hidden="true" className="h-4 w-4" />
          <span>
            {saving
              ? "Salvando..."
              : isEditing
                ? "Salvar alterações da vacina"
                : "Confirmar vacina aplicada"}
          </span>
        </button>
      </div>
    </form>
  );
}
