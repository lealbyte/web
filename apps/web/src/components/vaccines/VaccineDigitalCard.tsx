"use client";

import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  FileCheck2,
  FileImage,
  FileWarning,
  History,
  Layers,
  ListOrdered,
  Lock,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  VACCINE_LOCATION_TYPE_LABELS_PT_BR,
  VACCINE_RECORD_ORIGIN_LABELS_PT_BR,
  VACCINE_VERIFICATION_LABELS_PT_BR,
  type BabyVaccineRecord,
} from "@babycare/types";
import {
  VACCINE_CLINICAL_DISCLAIMER,
  formatBabyAgePtBr,
  formatDateTimeBR,
  formatIsoDateBR,
  getLocalDateKey,
  getVaccineCatalogItem,
  type EvaluatedVaccinationPlan,
  type EvaluatedVaccineSlot,
} from "@babycare/domain";
import {
  buildVaccinationCardPdfBytes,
  buildVaccinationCardPrintHtml,
} from "@/lib/vaccineCardPdf";

interface VaccineDigitalCardProps {
  familyName: string;
  babyName: string;
  babyNickname?: string | null;
  babyBirthDate: string | null;
  timeZone: string;
  plan: EvaluatedVaccinationPlan;
  vaccines: BabyVaccineRecord[];
  canCreate: boolean;
  canModifyRecord: (record: BabyVaccineRecord) => boolean;
  onRegisterSlot: (slot: EvaluatedVaccineSlot) => void;
  onEditRecord: (record: BabyVaccineRecord) => void;
  onViewReceipt: (record: BabyVaccineRecord) => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

function hasReceiptAttachment(record: BabyVaccineRecord): boolean {
  return Boolean(
    record.receipt_signed_url ||
      record.receipt_storage_path ||
      (record.attachments && record.attachments.length > 0),
  );
}

function slugifyFileName(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "bebe";
}

export function VaccineDigitalCard({
  familyName,
  babyName,
  babyNickname,
  babyBirthDate,
  timeZone,
  plan,
  vaccines,
  canCreate,
  canModifyRecord,
  onRegisterSlot,
  onEditRecord,
  onViewReceipt,
  onFeedback,
}: VaccineDigitalCardProps) {
  const [groupMode, setGroupMode] = useState<"grouped" | "chronological">(
    "grouped",
  );
  const [showFuturePending, setShowFuturePending] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const activeVaccines = useMemo(
    () =>
      [...vaccines]
        .filter((v) => !v.deleted_at)
        .sort((a, b) => b.administered_on.localeCompare(a.administered_on)),
    [vaccines],
  );

  const withReceiptCount = useMemo(
    () => activeVaccines.filter((v) => hasReceiptAttachment(v)).length,
    [activeVaccines],
  );
  const withoutReceiptCount = activeVaccines.length - withReceiptCount;

  const groupedVaccines = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        displayName: string;
        composition: string | null;
        records: BabyVaccineRecord[];
      }
    >();

    for (const rec of activeVaccines) {
      const key = rec.vaccine_code ?? `custom:${rec.vaccine_name.toLowerCase()}`;
      const catalog = rec.vaccine_code
        ? getVaccineCatalogItem(rec.vaccine_code)
        : null;
      const existing = groups.get(key);
      if (existing) {
        existing.records.push(rec);
      } else {
        groups.set(key, {
          key,
          displayName: catalog?.displayName ?? rec.vaccine_name,
          composition: catalog?.valencyOrComposition ?? null,
          records: [rec],
        });
      }
    }

    return [...groups.values()]
      .map((g) => ({
        ...g,
        records: [...g.records].sort((a, b) =>
          a.administered_on.localeCompare(b.administered_on),
        ),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "pt-BR"));
  }, [activeVaccines]);

  const nonAppliedPrioritySlots = useMemo(
    () =>
      plan.slots.filter(
        (s) =>
          !s.appliedRecord &&
          !s.rule.isConditional &&
          (s.status === "in_window" ||
            s.status === "upcoming" ||
            s.status === "overdue_review"),
      ),
    [plan.slots],
  );

  const nonAppliedFutureSlots = useMemo(
    () =>
      plan.slots.filter(
        (s) => !s.appliedRecord && !s.rule.isConditional && s.status === "pending",
      ),
    [plan.slots],
  );

  const ageLabel = babyBirthDate ? formatBabyAgePtBr(babyBirthDate) : null;

  function handleDownloadPdf() {
    setExportingPdf(true);
    try {
      const pdfBytes = buildVaccinationCardPdfBytes({
        familyName,
        babyName,
        babyNickname,
        babyBirthDate,
        timeZone,
        plan,
        vaccines: activeVaccines,
      });

      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carteirinha-vacinacao-${slugifyFileName(babyName)}-${todayKey}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

      onFeedback(
        "success",
        `Carteirinha digital de ${babyName} exportada em PDF A4 paisagem (localmente, sem links públicos).`,
      );
    } catch {
      onFeedback(
        "error",
        "Não foi possível gerar o arquivo PDF da carteirinha.",
      );
    } finally {
      setExportingPdf(false);
    }
  }

  function handlePrintA4() {
    try {
      const html = buildVaccinationCardPrintHtml({
        familyName,
        babyName,
        babyNickname,
        babyBirthDate,
        timeZone,
        plan,
        vaccines: activeVaccines,
      });

      // Em navegadores móveis (iOS Safari / Chrome Android), iframes 0x0 são ignorados ao imprimir.
      // Tenta abrir uma visualização limpa em nova aba; se bloqueada por popup, usa iframe local.
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        window.setTimeout(() => {
          try {
            printWindow.focus();
            printWindow.print();
          } catch {
            // O usuário ainda vê o documento A4 pronto para imprimir manualmente
          }
        }, 250);
        onFeedback(
          "success",
          "Visualização A4 paisagem pronta para impressão.",
        );
        return;
      }

      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.setAttribute("aria-hidden", "true");
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        iframe.remove();
        onFeedback(
          "error",
          "Seu navegador bloqueou a visualização de impressão local. Use o botão Exportar PDF.",
        );
        return;
      }

      doc.open();
      doc.write(html);
      doc.close();

      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => iframe.remove(), 2000);
      }, 250);
    } catch {
      onFeedback(
        "error",
        "Não foi possível abrir a impressão A4. Use o botão Exportar PDF.",
      );
    }
  }

  function renderAppliedRecordRow(rec: BabyVaccineRecord, showVaccineName: boolean) {
    const hasReceipt = hasReceiptAttachment(rec);
    const editable = canModifyRecord(rec);
    const locationText =
      rec.clinic_or_location ||
      (rec.location_type
        ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[rec.location_type]
        : null);

    return (
      <div
        key={rec.id}
        className={`rounded-2xl border p-3.5 ${
          rec.needs_review
            ? "border-red-200 bg-[#FEF2F2]/50"
            : "border-[#E2E8F0] bg-[#FAF8FF]/50"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <CheckCircle2
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-emerald-600"
              />
              {showVaccineName && (
                <span className="text-sm font-extrabold text-[#172554]">
                  {rec.vaccine_name}
                </span>
              )}
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-900">
                {rec.dose_label || "Dose confirmada"}
              </span>
              <span className="text-xs font-extrabold tabular-nums text-[#172554]">
                {formatIsoDateBR(rec.administered_on)}
                {rec.administered_time
                  ? ` às ${rec.administered_time.slice(0, 5)}`
                  : ""}
              </span>
              {rec.is_historical_entry && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                  <History className="h-3 w-3" />
                  Histórica
                </span>
              )}
              {rec.needs_review && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                  <AlertCircle className="h-3 w-3" />
                  Revisão necessária
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#475569]">
              {rec.manufacturer && (
                <span>
                  Fabricante: <strong>{rec.manufacturer}</strong>
                </span>
              )}
              {rec.lot_number && (
                <span className="tabular-nums">
                  Lote: <strong>{rec.lot_number}</strong>
                </span>
              )}
              {locationText && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#64748B]" />
                  {locationText}
                </span>
              )}
              {(rec.doctor_label || rec.professional_name) && (
                <span>
                  Profissional: {rec.doctor_label ?? rec.professional_name}
                </span>
              )}
            </div>

            {(rec.administration_route || rec.anatomical_site) && (
              <p className="text-[11px] text-[#64748B]">
                {[rec.administration_route, rec.anatomical_site]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}

            {rec.adverse_reaction_notes && (
              <p className="text-xs text-amber-900">
                <strong>Reação observada:</strong> {rec.adverse_reaction_notes}
              </p>
            )}

            {rec.notes && (
              <p className="text-xs text-[#475569]">{rec.notes}</p>
            )}

            {rec.review_reason && (
              <p className="rounded-xl border border-red-200 bg-white px-2.5 py-1 text-[11px] text-red-900">
                <strong>Revisão:</strong> {rec.review_reason}
              </p>
            )}

            {/* Conferência + Trilha de auditoria */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-[#64748B]">
              {rec.verification_status && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#172554] ring-1 ring-[#E2E8F0]">
                  {VACCINE_VERIFICATION_LABELS_PT_BR[rec.verification_status]}
                </span>
              )}
              {rec.record_origin && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#64748B] ring-1 ring-[#E2E8F0]">
                  {VACCINE_RECORD_ORIGIN_LABELS_PT_BR[rec.record_origin]}
                </span>
              )}
              {!hasReceipt && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                  <FileWarning className="h-3 w-3" />
                  Sem comprovante anexado
                </span>
              )}
              <span className="tabular-nums">
                · Registrado por {rec.author_name} em{" "}
                {formatDateTimeBR(rec.created_at, timeZone)}
              </span>
              {rec.updated_by && rec.editor_name && (
                <span className="font-semibold text-[#6D28D9] tabular-nums">
                  · Editado por {rec.editor_name} em{" "}
                  {formatDateTimeBR(rec.updated_at, timeZone)}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {hasReceipt ? (
              <button
                type="button"
                onClick={() => onViewReceipt(rec)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
              >
                <FileImage className="h-3.5 w-3.5" />
                <span>Ver comprovante</span>
              </button>
            ) : (
              editable && (
                <button
                  type="button"
                  onClick={() => onEditRecord(rec)}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Anexar comprovante</span>
                </button>
              )
            )}
            {editable && (
              <button
                type="button"
                onClick={() => onEditRecord(rec)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#475569] transition hover:border-[#A78BFA] hover:text-[#172554]"
              >
                <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Editar</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho estilo Carteirinha Digital Oficial Privada */}
      <section className="overflow-hidden rounded-[24px] border border-[#DDD6FE] bg-white shadow-[0_6px_24px_-6px_rgba(124,58,237,0.12)]">
        <div className="bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] px-5 py-4 text-white sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-white/85">
                <ShieldCheck className="h-3.5 w-3.5" />
                Carteirinha Digital de Vacinação · Privada
              </p>
              <h3 className="mt-1 text-lg font-extrabold">
                {babyName}
                {babyNickname && babyNickname !== babyName
                  ? ` (${babyNickname})`
                  : ""}
              </h3>
              <p className="mt-0.5 text-xs text-white/90">
                Família: {familyName}
                {babyBirthDate
                  ? ` · Nasc.: ${formatIsoDateBR(babyBirthDate)}${ageLabel ? ` (${ageLabel})` : ""}`
                  : " · Data de nascimento não informada"}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-[#6D28D9] shadow-xs transition hover:bg-[#FAF8FF] disabled:opacity-60"
              >
                <Download aria-hidden="true" className="h-4 w-4" />
                <span>{exportingPdf ? "Gerando PDF..." : "Exportar PDF"}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintA4}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-white/35 bg-white/10 px-3.5 text-xs font-extrabold text-white transition hover:bg-white/20"
              >
                <Printer aria-hidden="true" className="h-4 w-4" />
                <span>Imprimir A4</span>
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
            <span>
              <strong>Calendário de referência:</strong> {plan.metadata.version}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]">
              <Lock className="h-3.5 w-3.5" />
              PDF gerado localmente · sem link público (LGPD)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-3">
              <span className="block text-[11px] font-bold text-emerald-800">
                Doses confirmadas
              </span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-emerald-950">
                {activeVaccines.length}
              </span>
            </div>

            <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3">
              <span className="block text-[11px] font-bold text-[#6D28D9]">
                Com comprovante
              </span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-[#7C3AED]">
                {withReceiptCount}
              </span>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3">
              <span className="block text-[11px] font-bold text-amber-800">
                Sem comprovante
              </span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-amber-950">
                {withoutReceiptCount}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <span className="block text-[11px] font-bold text-[#475569]">
                Não aplicadas (rotina)
              </span>
              <span className="mt-0.5 block text-xl font-extrabold tabular-nums text-[#172554]">
                {nonAppliedPrioritySlots.length + nonAppliedFutureSlots.length}
              </span>
            </div>
          </div>

          {/* Alternador Agrupada por vacina x Cronológica */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-4">
            <h4 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#172554]">
              <FileCheck2 className="h-4 w-4 text-emerald-600" />
              <span>1. Vacinas aplicadas e confirmadas ({activeVaccines.length})</span>
            </h4>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setGroupMode("grouped")}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  groupMode === "grouped"
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA]"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Agrupada por vacina</span>
              </button>

              <button
                type="button"
                onClick={() => setGroupMode("chronological")}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  groupMode === "chronological"
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA]"
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>Cronológica</span>
              </button>
            </div>
          </div>

          {activeVaccines.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center">
              <p className="text-sm font-bold text-[#172554]">
                Nenhuma vacina aplicada confirmada na carteirinha ainda.
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Somente aplicações confirmadas aparecem aqui. Use &ldquo;Registrar
                vacina&rdquo; ou &ldquo;Doses anteriores&rdquo; para preencher a
                carteirinha de {babyName}.
              </p>
            </div>
          ) : groupMode === "grouped" ? (
            <div className="space-y-4">
              {groupedVaccines.map((group) => (
                <div
                  key={group.key}
                  className="space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="text-sm font-extrabold text-[#172554]">
                        {group.displayName}
                      </h5>
                      {group.composition && (
                        <p className="text-[11px] text-[#64748B]">
                          {group.composition}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                      {group.records.length} dose(s) confirmada(s)
                    </span>
                  </div>
                  <div className="space-y-2">
                    {group.records.map((rec) =>
                      renderAppliedRecordRow(rec, false),
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeVaccines.map((rec) => renderAppliedRecordRow(rec, true))}
            </div>
          )}
        </div>
      </section>

      {/* Seção estritamente separada: Doses previstas / pendentes (NÃO APLICADAS) */}
      <section className="rounded-[24px] border border-amber-200 bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#172554]">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              <span>
                2. Doses futuras e pendentes — NÃO APLICADAS (
                {plan.metadata.shortName})
              </span>
            </h4>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Seção informativa separada da carteirinha aplicada. Nenhum item
              abaixo é considerado aplicado até confirmação explícita.
            </p>
          </div>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
            NÃO APLICADAS
          </span>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Atenção:</strong> os itens abaixo servem apenas como apoio
            de organização para levar ao pediatra ou sala de vacina e{" "}
            <strong>não</strong> comprovam aplicação.
          </span>
        </div>

        {nonAppliedPrioritySlots.length === 0 &&
        nonAppliedFutureSlots.length === 0 ? (
          <p className="mt-4 text-xs font-semibold text-emerald-700">
            Todas as doses de rotina previstas no {plan.metadata.shortName}{" "}
            constam como confirmadas na carteirinha!
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            {nonAppliedPrioritySlots.map((slot) => (
              <div
                key={slot.rule.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#6D28D9] ring-1 ring-[#DDD6FE]">
                      {slot.rule.phaseLabel}
                    </span>
                    <span className="text-xs font-extrabold text-[#172554]">
                      {slot.catalogItem?.displayName ?? slot.rule.vaccineCode} ·{" "}
                      {slot.rule.doseDisplayLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                    {slot.recommendedDateIso
                      ? `Prevista: ${formatIsoDateBR(slot.recommendedDateIso)} · `
                      : ""}
                    {slot.statusLabel}
                  </p>
                </div>

                {canCreate && (
                  <button
                    type="button"
                    onClick={() => onRegisterSlot(slot)}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#7C3AED] bg-white px-3 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Confirmar aplicação</span>
                  </button>
                )}
              </div>
            ))}

            {nonAppliedFutureSlots.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowFuturePending((prev) => !prev)}
                  className="cursor-pointer text-xs font-bold text-[#7C3AED] hover:underline"
                >
                  {showFuturePending
                    ? `Ocultar doses de faixas futuras (${nonAppliedFutureSlots.length})`
                    : `Ver também doses de faixas futuras (${nonAppliedFutureSlots.length})`}
                </button>

                {showFuturePending && (
                  <div className="mt-2.5 space-y-2">
                    {nonAppliedFutureSlots.map((slot) => (
                      <div
                        key={slot.rule.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-3 text-xs"
                      >
                        <div>
                          <span className="font-bold text-[#172554]">
                            {slot.rule.phaseLabel} —{" "}
                            {slot.catalogItem?.displayName ??
                              slot.rule.vaccineCode}{" "}
                            ({slot.rule.doseDisplayLabel})
                          </span>
                          {slot.recommendedDateIso && (
                            <span className="ml-2 text-[11px] tabular-nums text-[#64748B]">
                              Prevista: {formatIsoDateBR(slot.recommendedDateIso)}
                            </span>
                          )}
                        </div>
                        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                          Futura · Não aplicada
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <p className="mt-4 border-t border-[#F1F5F9] pt-3 text-[11px] leading-relaxed text-[#64748B]">
          <strong>Aviso importante:</strong> {VACCINE_CLINICAL_DISCLAIMER}
        </p>
      </section>
    </div>
  );
}
