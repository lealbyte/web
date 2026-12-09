"use client";

import { ArrowUpDown, Clock, FilterX, Pencil, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { EventType, TimelineEventRecord } from "@babycare/types";
import {
  REPORT_CATEGORY_LABELS_PT_BR,
  formatDateTimeBR,
  getLocalDateKey,
} from "@babycare/domain";
import { EVENT_CATEGORY_META } from "@/components/categoryMeta";
import { CategoryIcon } from "@/components/ui";
import { describeReportEventTypeAndValue } from "@/lib/reportExport";

export interface ReportDrillDownFilter {
  label: string;
  dateKeys?: string[];
  category?: EventType;
  eventId?: string;
}

interface ReportHistoryTableProps {
  events: TimelineEventRecord[];
  timeZone: string;
  drillDown: ReportDrillDownFilter | null;
  onClearDrillDown: () => void;
  canEditEvent?: (event: TimelineEventRecord) => boolean;
  onEditEvent?: (event: TimelineEventRecord) => void;
}

type SortField = "occurred_at" | "category" | "author";

/**
 * Fase 5 — Histórico detalhado ordenável, sincronizado com filtros globais, drill-down clicável e ação Editar.
 */
export function ReportHistoryTable({
  events,
  timeZone,
  drillDown,
  onClearDrillDown,
  canEditEvent,
  onEditEvent,
}: ReportHistoryTableProps) {
  const [sortField, setSortField] = useState<SortField>("occurred_at");
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const selectedEvent = selectedEventId
    ? (events.find((e) => e.id === selectedEventId) ?? null)
    : null;

  const visibleEvents = useMemo(() => {
    let list = events;
    if (drillDown) {
      list = list.filter((ev) => {
        if (drillDown.eventId && ev.id !== drillDown.eventId) return false;
        if (drillDown.category && ev.event_type !== drillDown.category) {
          return false;
        }
        if (drillDown.dateKeys && drillDown.dateKeys.length > 0) {
          const dk = getLocalDateKey(ev.occurred_at, timeZone);
          if (!drillDown.dateKeys.includes(dk)) return false;
        }
        return true;
      });
    }

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === "occurred_at") {
        cmp = Date.parse(a.occurred_at) - Date.parse(b.occurred_at);
      } else if (sortField === "category") {
        cmp = REPORT_CATEGORY_LABELS_PT_BR[a.event_type].localeCompare(
          REPORT_CATEGORY_LABELS_PT_BR[b.event_type],
          "pt-BR",
        );
      } else {
        cmp = a.author_name.localeCompare(b.author_name, "pt-BR");
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [events, drillDown, timeZone, sortField, sortAsc]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field !== "occurred_at");
    }
  }

  return (
    <section className="space-y-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[#172554]">
            Histórico detalhado ({visibleEvents.length})
          </h2>
          <p className="text-xs text-[#64748B]">
            Toque em qualquer linha para ver o detalhe ou edite diretamente na
            ação ao lado.
          </p>
        </div>

        {drillDown && (
          <button
            type="button"
            onClick={onClearDrillDown}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#7C3AED] bg-[#F3EEFF] px-3 text-xs font-extrabold text-[#6D28D9] hover:bg-[#EDE9FE]"
          >
            <FilterX className="h-3.5 w-3.5" />
            <span>Destaque: {drillDown.label} · Limpar</span>
          </button>
        )}
      </div>

      {visibleEvents.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-xs font-semibold text-[#64748B]">
          Nenhum registro corresponde ao destaque selecionado.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
          <table className="w-full min-w-[660px] text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[11px] font-extrabold uppercase text-[#475569]">
              <tr>
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("occurred_at")}
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-[#172554]"
                  >
                    <span>Data / Hora</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("category")}
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-[#172554]"
                  >
                    <span>Categoria</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Tipo</th>
                <th className="px-3.5 py-2.5">Valor</th>
                <th className="px-3.5 py-2.5">Observação</th>
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort("author")}
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-[#172554]"
                  >
                    <span>Autor</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                {onEditEvent && (
                  <th className="px-3.5 py-2.5 text-right">Ações</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {visibleEvents.map((ev) => {
                const meta = EVENT_CATEGORY_META[ev.event_type];
                const desc = describeReportEventTypeAndValue(ev);
                const editable = Boolean(onEditEvent && canEditEvent?.(ev));
                return (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEventId(ev.id)}
                    className="cursor-pointer transition hover:bg-[#FAF8FF]"
                  >
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold tabular-nums text-[#172554]">
                      {formatDateTimeBR(ev.occurred_at, timeZone)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#172554]">
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 items-center justify-center rounded-lg ${meta.badgeBgClass} ${meta.badgeTextClass}`}
                        >
                          <CategoryIcon
                            type={ev.event_type}
                            className="h-3.5 w-3.5"
                          />
                        </span>
                        <span>{REPORT_CATEGORY_LABELS_PT_BR[ev.event_type]}</span>
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-[#475569]">
                      {desc.typeLabel}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-extrabold tabular-nums text-[#172554]">
                      {desc.valueLabel}
                    </td>
                    <td className="max-w-[200px] truncate px-3.5 py-2.5 text-[#64748B]">
                      {ev.notes || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-[#475569]">
                      <span>{ev.author_name}</span>
                      {ev.updated_by && ev.editor_name && (
                        <span className="block text-[10px] font-semibold text-[#6D28D9]">
                          Editado por {ev.editor_name}
                        </span>
                      )}
                    </td>
                    {onEditEvent && (
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                        {editable ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditEvent(ev);
                            }}
                            aria-label={`Editar registro de ${REPORT_CATEGORY_LABELS_PT_BR[ev.event_type]}`}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#C4B5FD] bg-white px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] transition hover:bg-[#FAF8FF]"
                          >
                            <Pencil aria-hidden="true" className="h-3 w-3" />
                            <span>Editar</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#94A3B8]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de detalhe do registro clicado */}
      {selectedEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalhe do registro do relatório"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setSelectedEventId(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-[24px] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-2xl ${EVENT_CATEGORY_META[selectedEvent.event_type].badgeBgClass} ${EVENT_CATEGORY_META[selectedEvent.event_type].badgeTextClass}`}
                >
                  <CategoryIcon
                    type={selectedEvent.event_type}
                    className="h-5 w-5"
                  />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#172554]">
                    {REPORT_CATEGORY_LABELS_PT_BR[selectedEvent.event_type]}
                  </h3>
                  <p className="inline-flex items-center gap-1 text-xs tabular-nums text-[#64748B]">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDateTimeBR(selectedEvent.occurred_at, timeZone)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar detalhe do registro"
                onClick={() => setSelectedEventId(null)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const desc = describeReportEventTypeAndValue(selectedEvent);
              return (
                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="font-bold text-[#64748B]">Tipo:</dt>
                    <dd className="font-extrabold text-[#172554]">
                      {desc.typeLabel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="font-bold text-[#64748B]">Valor:</dt>
                    <dd className="font-extrabold tabular-nums text-[#7C3AED]">
                      {desc.valueLabel}
                    </dd>
                  </div>
                  {selectedEvent.ended_at && (
                    <div className="flex justify-between gap-2">
                      <dt className="font-bold text-[#64748B]">Término:</dt>
                      <dd className="font-semibold tabular-nums text-[#172554]">
                        {formatDateTimeBR(selectedEvent.ended_at, timeZone)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="font-bold text-[#64748B]">Registrado por:</dt>
                    <dd className="font-semibold text-[#172554]">
                      {selectedEvent.author_name}
                      {selectedEvent.author_relationship
                        ? ` (${selectedEvent.author_relationship})`
                        : ""}
                    </dd>
                  </div>
                  {selectedEvent.updated_by && selectedEvent.editor_name && (
                    <div className="flex justify-between gap-2">
                      <dt className="font-bold text-[#64748B]">Editado por:</dt>
                      <dd className="font-bold text-[#6D28D9]">
                        {selectedEvent.editor_name}
                        {selectedEvent.editor_relationship
                          ? ` (${selectedEvent.editor_relationship})`
                          : ""}
                        {selectedEvent.updated_at
                          ? ` · ${formatDateTimeBR(selectedEvent.updated_at, timeZone)}`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {selectedEvent.notes && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <dt className="font-bold text-[#64748B]">Observação</dt>
                      <dd className="mt-1 leading-relaxed text-[#172554]">
                        {selectedEvent.notes}
                      </dd>
                    </div>
                  )}
                </dl>
              );
            })()}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3">
              {onEditEvent && canEditEvent?.(selectedEvent) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEvent;
                    setSelectedEventId(null);
                    onEditEvent(target);
                  }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#C4B5FD] bg-[#FAF8FF] px-3.5 py-2 text-xs font-extrabold text-[#6D28D9] hover:bg-[#F3EEFF]"
                >
                  <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Editar registro</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEventId(null)}
                className="min-h-10 cursor-pointer rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
