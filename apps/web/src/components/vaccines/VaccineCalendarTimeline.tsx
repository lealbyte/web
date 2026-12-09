"use client";

import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileImage,
  History,
  Info,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  VACCINE_LOCATION_TYPE_LABELS_PT_BR,
  VACCINE_VERIFICATION_LABELS_PT_BR,
  type BabyVaccineRecord,
} from "@babycare/types";
import {
  formatIsoDateBR,
  type EvaluatedVaccinationPlan,
  type EvaluatedVaccineSlot,
  type VaccineSlotStatus,
} from "@babycare/domain";
import { FORM_INPUT_CLASS } from "@/components/ui";

export type CalendarStatusFilter =
  | "all"
  | "applied"
  | "in_window"
  | "upcoming"
  | "pending"
  | "attention";

interface VaccineCalendarTimelineProps {
  plan: EvaluatedVaccinationPlan;
  statusFilter: CalendarStatusFilter;
  onChangeStatusFilter: (next: CalendarStatusFilter) => void;
  canCreate: boolean;
  canModifyRecord: (record: BabyVaccineRecord) => boolean;
  onRegisterSlot: (slot: EvaluatedVaccineSlot) => void;
  onEditRecord: (record: BabyVaccineRecord) => void;
  onViewReceipt: (record: BabyVaccineRecord) => void;
}

function getStatusVisual(status: VaccineSlotStatus, isConditional?: boolean) {
  switch (status) {
    case "applied":
      return {
        card: "border-emerald-200 bg-[#ECFDF5]/60",
        badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
        icon: <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600" />,
      };
    case "in_window":
      return {
        card: isConditional
          ? "border-sky-200 bg-sky-50/50"
          : "border-[#C4B5FD] bg-[#FAF8FF]",
        badge: isConditional
          ? "bg-sky-100 text-sky-800 border-sky-200"
          : "bg-[#F3EEFF] text-[#6D28D9] border-[#DDD6FE]",
        icon: isConditional ? (
          <Info aria-hidden="true" className="h-4 w-4 text-sky-600" />
        ) : (
          <Sparkles aria-hidden="true" className="h-4 w-4 text-[#7C3AED]" />
        ),
      };
    case "upcoming":
      return {
        card: "border-sky-200 bg-[#EFF6FF]/60",
        badge: "bg-sky-100 text-sky-800 border-sky-200",
        icon: <Clock aria-hidden="true" className="h-4 w-4 text-sky-600" />,
      };
    case "overdue_review":
      return {
        card: "border-amber-300 bg-[#FFFBEB]/80",
        badge: "bg-amber-100 text-amber-900 border-amber-300",
        icon: <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-600" />,
      };
    case "needs_review":
      return {
        card: "border-red-300 bg-[#FEF2F2]/80",
        badge: "bg-red-100 text-red-800 border-red-300",
        icon: <AlertCircle aria-hidden="true" className="h-4 w-4 text-red-600" />,
      };
    case "pending":
    default:
      return {
        card: "border-[#E2E8F0] bg-white",
        badge: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
        icon: <Calendar aria-hidden="true" className="h-4 w-4 text-[#64748B]" />,
      };
  }
}

function matchesStatusFilter(
  slot: EvaluatedVaccineSlot,
  filter: CalendarStatusFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "attention") {
    return slot.status === "overdue_review" || slot.status === "needs_review";
  }
  return slot.status === filter;
}

export function VaccineCalendarTimeline({
  plan,
  statusFilter,
  onChangeStatusFilter,
  canCreate,
  canModifyRecord,
  onRegisterSlot,
  onEditRecord,
  onViewReceipt,
}: VaccineCalendarTimelineProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPhase, setSelectedPhase] = useState<string>("all");

  const phaseOptions = useMemo(
    () => plan.phases.map((p) => p.phaseLabel),
    [plan.phases],
  );

  const normalizedQuery = searchTerm.trim().toLowerCase();

  const filteredPhases = useMemo(() => {
    return plan.phases
      .filter(
        (phase) =>
          selectedPhase === "all" || phase.phaseLabel === selectedPhase,
      )
      .map((phase) => ({
        ...phase,
        slots: phase.slots.filter((slot) => {
          if (!matchesStatusFilter(slot, statusFilter)) return false;
          if (!normalizedQuery) return true;
          const haystack = [
            slot.catalogItem?.displayName ?? slot.rule.vaccineCode,
            slot.rule.doseDisplayLabel,
            slot.rule.phaseLabel,
            slot.rule.officialNotes,
            slot.catalogItem?.valencyOrComposition ?? "",
            slot.catalogItem?.preventedDiseases ?? "",
            ...(slot.catalogItem?.synonyms ?? []),
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(normalizedQuery);
        }),
      }))
      .filter((phase) => phase.slots.length > 0);
  }, [plan.phases, selectedPhase, statusFilter, normalizedQuery]);

  const statusChips: Array<{ id: CalendarStatusFilter; label: string }> = [
    { id: "all", label: "Todas" },
    { id: "in_window", label: `No período (${plan.summary.inWindow})` },
    { id: "upcoming", label: `Próximas (${plan.summary.upcoming})` },
    {
      id: "attention",
      label: `Conferir / Revisão (${plan.summary.overdueReview + plan.summary.needsReview})`,
    },
    { id: "applied", label: `Aplicadas (${plan.summary.applied})` },
    { id: "pending", label: `Pendentes (${plan.summary.pending})` },
  ];

  return (
    <div className="space-y-4">
      {/* Filtros do calendário */}
      <div className="space-y-3 rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
        <div className="flex flex-wrap gap-1.5">
          {statusChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onChangeStatusFilter(chip.id)}
                className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                  active
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            />
            <input
              type="search"
              aria-label="Filtrar vacina ou doença no calendário"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar vacina ou doença (ex.: Pneumo, Meningo, Rotavírus...)"
              className={`${FORM_INPUT_CLASS} pl-10`}
            />
          </div>

          <select
            aria-label="Filtrar por faixa etária"
            value={selectedPhase}
            onChange={(e) => setSelectedPhase(e.target.value)}
            className={FORM_INPUT_CLASS}
          >
            <option value="all">Todas as faixas etárias ({phaseOptions.length})</option>
            {phaseOptions.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Fases do calendário */}
      {filteredPhases.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[#CBD5E1] bg-white p-6 text-center">
          <p className="text-sm font-bold text-[#172554]">
            Nenhuma dose encontrada para os filtros selecionados.
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Limpe a busca ou troque o filtro de status para ver todas as faixas
            etárias do calendário {plan.metadata.shortName}.
          </p>
          <button
            type="button"
            onClick={() => {
              onChangeStatusFilter("all");
              setSearchTerm("");
              setSelectedPhase("all");
            }}
            className="mt-3 min-h-10 cursor-pointer rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-4 text-xs font-bold text-[#7C3AED] hover:bg-[#F3EEFF]"
          >
            Mostrar todas as doses
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPhases.map((phase) => {
            const appliedInPhase = phase.slots.filter(
              (s) => s.status === "applied",
            ).length;
            const firstRecDate =
              phase.slots.find((s) => s.recommendedDateIso)
                ?.recommendedDateIso ?? null;

            return (
              <section
                key={`${phase.phaseOrder}-${phase.phaseLabel}`}
                className="rounded-[24px] border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)] sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-[#F3EEFF] px-3 py-1 text-xs font-extrabold text-[#6D28D9]">
                      {phase.phaseLabel}
                    </span>
                    {firstRecDate && (
                      <span className="text-xs font-semibold tabular-nums text-[#64748B]">
                        Prevista a partir de {formatIsoDateBR(firstRecDate)}
                      </span>
                    )}
                  </div>
                  <span className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-bold text-[#475569] ring-1 ring-[#E2E8F0]">
                    {appliedInPhase}/{phase.slots.length} aplicada(s)
                  </span>
                </div>

                <ul className="mt-3 space-y-2.5">
                  {phase.slots.map((slot) => {
                    const visual = getStatusVisual(
                      slot.status,
                      slot.rule.isConditional,
                    );
                    const rec = slot.appliedRecord;
                    const hasReceipt = Boolean(
                      rec &&
                        (rec.receipt_signed_url ||
                          rec.receipt_storage_path ||
                          (rec.attachments && rec.attachments.length > 0)),
                    );

                    return (
                      <li
                        key={slot.rule.id}
                        className={`rounded-2xl border p-3.5 transition ${visual.card}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {visual.icon}
                              <h4 className="text-sm font-extrabold text-[#172554]">
                                {slot.catalogItem?.displayName ??
                                  slot.rule.vaccineCode}
                              </h4>
                              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#172554] ring-1 ring-[#E2E8F0]">
                                {slot.rule.doseDisplayLabel}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${visual.badge}`}
                              >
                                {slot.statusLabel}
                              </span>
                              {slot.rule.isConditional && (
                                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 ring-1 ring-sky-200">
                                  Condicional
                                </span>
                              )}
                            </div>

                            {slot.catalogItem && (
                              <p className="text-[11px] leading-relaxed text-[#475569]">
                                <strong>{slot.catalogItem.valencyOrComposition}</strong>
                                {" · "}
                                {slot.catalogItem.preventedDiseases}
                              </p>
                            )}

                            {slot.rule.officialNotes && (
                              <p className="text-[11px] text-[#64748B]">
                                {slot.rule.officialNotes}
                              </p>
                            )}

                            {/* Datas recomendadas quando ainda não aplicada */}
                            {!rec && slot.recommendedDateIso && (
                              <p className="text-xs font-semibold tabular-nums text-[#475569]">
                                Data prevista:{" "}
                                <strong>
                                  {formatIsoDateBR(slot.recommendedDateIso)}
                                </strong>
                                {slot.windowEndDateIso &&
                                  slot.windowEndDateIso !==
                                    slot.recommendedDateIso && (
                                    <span className="font-normal text-[#64748B]">
                                      {" "}
                                      (janela de rotina até{" "}
                                      {formatIsoDateBR(slot.windowEndDateIso)})
                                    </span>
                                  )}
                              </p>
                            )}

                            {/* Detalhes quando já aplicada */}
                            {rec && (
                              <div className="mt-2 space-y-1 rounded-xl border border-white/80 bg-white/85 p-2.5 text-xs text-[#172554]">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <span className="font-extrabold text-emerald-800 tabular-nums">
                                    Aplicada em {formatIsoDateBR(rec.administered_on)}
                                    {rec.administered_time
                                      ? ` às ${rec.administered_time.slice(0, 5)}`
                                      : ""}
                                  </span>
                                  {rec.manufacturer && (
                                    <span className="text-[#475569]">
                                      Fab.: <strong>{rec.manufacturer}</strong>
                                    </span>
                                  )}
                                  {rec.lot_number && (
                                    <span className="tabular-nums text-[#475569]">
                                      Lote: <strong>{rec.lot_number}</strong>
                                    </span>
                                  )}
                                </div>

                                {(rec.clinic_or_location ||
                                  rec.location_type ||
                                  rec.doctor_label ||
                                  rec.professional_name) && (
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#64748B]">
                                    {(rec.clinic_or_location ||
                                      rec.location_type) && (
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="h-3 w-3" />
                                        {rec.clinic_or_location ||
                                          (rec.location_type
                                            ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[
                                                rec.location_type
                                              ]
                                            : "")}
                                      </span>
                                    )}
                                    {(rec.doctor_label ||
                                      rec.professional_name) && (
                                      <span>
                                        Profissional:{" "}
                                        {rec.doctor_label ??
                                          rec.professional_name}
                                      </span>
                                    )}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {rec.verification_status && (
                                    <span className="rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold text-[#475569] ring-1 ring-[#E2E8F0]">
                                      {
                                        VACCINE_VERIFICATION_LABELS_PT_BR[
                                          rec.verification_status
                                        ]
                                      }
                                    </span>
                                  )}
                                  {rec.is_historical_entry && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                                      <History className="h-3 w-3" />
                                      Dose histórica
                                    </span>
                                  )}
                                  {!hasReceipt && (
                                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                      Sem comprovante anexado
                                    </span>
                                  )}
                                  {rec.updated_by && rec.editor_name && (
                                    <span className="text-[10px] font-semibold text-[#6D28D9]">
                                      · Editado por {rec.editor_name}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Alertas de revisão do slot */}
                            {slot.reviewMessages.length > 0 && (
                              <div className="mt-1.5 rounded-xl border border-red-200 bg-white/90 px-2.5 py-2 text-[11px] text-red-900">
                                <strong>Revisão sugerida:</strong>{" "}
                                {slot.reviewMessages.join(" ")}
                              </div>
                            )}
                          </div>

                          {/* Botões de ação do slot */}
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {!rec && canCreate && (
                              <button
                                type="button"
                                onClick={() => onRegisterSlot(slot)}
                                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#6D28D9]"
                              >
                                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                                <span>Registrar aplicação</span>
                              </button>
                            )}

                            {rec && hasReceipt && (
                              <button
                                type="button"
                                onClick={() => onViewReceipt(rec)}
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white px-2.5 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                              >
                                <FileImage className="h-3.5 w-3.5" />
                                <span>Comprovante</span>
                              </button>
                            )}

                            {rec && canModifyRecord(rec) && (
                              <button
                                type="button"
                                onClick={() => onEditRecord(rec)}
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#475569] transition hover:border-[#A78BFA] hover:text-[#172554]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Editar</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {/* Registros fora do calendário ativo (ex.: SBIm visualizando PNI, ou texto livre) */}
      {plan.unmatchedRecords.length > 0 && statusFilter === "all" && (
        <section className="rounded-[24px] border border-[#DDD6FE] bg-[#FAF8FF]/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-[#172554]">
                Outras vacinas aplicadas ({plan.unmatchedRecords.length})
              </h4>
              <p className="text-xs text-[#64748B]">
                Aplicações de outro calendário (ex.: rede privada/SBIm ou
                campanhas) ou registros manuais sem vínculo direto a uma dose do{" "}
                {plan.metadata.shortName}.
              </p>
            </div>
            <span className="rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
              Não prevista neste calendário
            </span>
          </div>

          <ul className="mt-3 space-y-2">
            {plan.unmatchedRecords.map((rec) => {
              const hasReceipt = Boolean(
                rec.receipt_signed_url ||
                  rec.receipt_storage_path ||
                  (rec.attachments && rec.attachments.length > 0),
              );
              return (
                <li
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[#172554]">
                        {rec.vaccine_name}
                      </span>
                      {rec.dose_label && (
                        <span className="rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9]">
                          {rec.dose_label}
                        </span>
                      )}
                      {rec.needs_review && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                          Revisão necessária
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                      Aplicada em {formatIsoDateBR(rec.administered_on)}
                      {rec.manufacturer ? ` · ${rec.manufacturer}` : ""}
                      {rec.clinic_or_location
                        ? ` · ${rec.clinic_or_location}`
                        : ""}
                      {rec.updated_by && rec.editor_name ? (
                        <span className="ml-1.5 font-semibold text-[#6D28D9]">
                          · Editado por {rec.editor_name}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasReceipt && (
                      <button
                        type="button"
                        onClick={() => onViewReceipt(rec)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white px-2.5 text-xs font-bold text-[#7C3AED]"
                      >
                        <FileImage className="h-3.5 w-3.5" />
                        <span>Comprovante</span>
                      </button>
                    )}
                    {canModifyRecord(rec) && (
                      <button
                        type="button"
                        onClick={() => onEditRecord(rec)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#475569]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
