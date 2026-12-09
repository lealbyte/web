"use client";

import {
  Calendar,
  Clock,
  History,
  Info,
  Pencil,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  ACTIVITY_SUBTYPE_OPTIONS_PT_BR,
  BABY_MOOD_LABELS_PT_BR,
  BATH_SUBTYPE_OPTIONS_PT_BR,
  BREAST_SIDE_LABELS_PT_BR,
  DIAPER_KIND_LABELS_PT_BR,
  FEEDING_ACCEPTANCE_LABELS_PT_BR,
  FEEDING_TYPE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  SLEEP_TYPE_LABELS_PT_BR,
  STOOL_CONSISTENCY_OPTIONS_PT_BR,
  type AuditLogRecord,
  type EventPhotoView,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  formatDateTimeBR,
  formatDurationPtBr,
  formatRevisionFieldDiffs,
  formatTimeBR,
} from "@babycare/domain";
import { CATEGORY_TOKENS } from "@/design-system/tokens";
import { CategoryIcon } from "@/components/ui";

const AUDIT_ACTION_LABELS: Record<string, string> = {
  create: "Criação",
  update: "Alteração",
  delete: "Exclusão lógica",
  soft_delete: "Exclusão lógica",
};

interface EventDetailModalProps {
  event: TimelineEventRecord;
  babyName: string;
  timeZone: string;
  isAdmin: boolean;
  canEdit?: boolean;
  canDelete: boolean;
  isDeleting: boolean;
  auditLogs: AuditLogRecord[];
  onClose: () => void;
  onEdit?: (event: TimelineEventRecord) => void;
  onConfirmDelete: (eventId: string) => Promise<void>;
  onOpenPhoto: (photo: EventPhotoView) => void;
}

interface DetailRow {
  label: string;
  value: string;
}

function buildDetailRows(
  ev: TimelineEventRecord,
  timeZone: string,
): DetailRow[] {
  const rows: DetailRow[] = [];

  if (ev.event_type === "sleep") {
    const s = ev.sleep;
    rows.push({
      label: "Tipo de sono",
      value: SLEEP_TYPE_LABELS_PT_BR[s?.sleep_type ?? "nap"],
    });
    rows.push({
      label: "Início",
      value: formatDateTimeBR(s?.started_at ?? ev.occurred_at, timeZone),
    });
    rows.push({
      label: "Término",
      value:
        s?.ended_at ?? ev.ended_at
          ? formatDateTimeBR((s?.ended_at ?? ev.ended_at) as string, timeZone)
          : "Em andamento",
    });
    if (s?.duration_seconds !== null && s?.duration_seconds !== undefined) {
      rows.push({
        label: "Duração concluída",
        value: formatDurationPtBr(s.duration_seconds),
      });
    }
    if (s?.location) {
      rows.push({ label: "Local", value: s.location });
    }
  } else if (ev.event_type === "feeding") {
    const f = ev.feeding;
    if (f) {
      rows.push({
        label: "Tipo",
        value: FEEDING_TYPE_LABELS_PT_BR[f.feeding_type],
      });
      if (f.amount !== null && f.amount !== undefined && f.unit) {
        rows.push({
          label: "Quantidade",
          value: `${f.amount} ${FEEDING_UNIT_LABELS_PT_BR[f.unit]}`,
        });
      }
      if (f.breast_side) {
        rows.push({
          label: "Lado da amamentação",
          value: BREAST_SIDE_LABELS_PT_BR[f.breast_side],
        });
      }
      if (f.left_duration_sec || f.right_duration_sec) {
        const parts: string[] = [];
        if (f.left_duration_sec) {
          parts.push(`Esquerdo: ${Math.round(f.left_duration_sec / 60)} min`);
        }
        if (f.right_duration_sec) {
          parts.push(`Direito: ${Math.round(f.right_duration_sec / 60)} min`);
        }
        rows.push({ label: "Duração por lado", value: parts.join(" · ") });
      }
      if (f.food_description) {
        rows.push({ label: "Alimento", value: f.food_description });
      }
      if (f.acceptance) {
        rows.push({
          label: "Aceitação",
          value: FEEDING_ACCEPTANCE_LABELS_PT_BR[f.acceptance],
        });
      }
    }
  } else if (ev.event_type === "diaper") {
    const d = ev.diaper;
    if (d) {
      rows.push({
        label: "Tipo de ocorrência",
        value: DIAPER_KIND_LABELS_PT_BR[d.diaper_kind],
      });
      if (d.consistency) {
        const found = STOOL_CONSISTENCY_OPTIONS_PT_BR.find(
          (o) => o.value === d.consistency,
        );
        rows.push({
          label: "Característica das fezes",
          value: found?.label ?? d.consistency,
        });
      }
      rows.push({
        label: "Assadura / vermelhidão",
        value: d.rash_observed ? "Observada" : "Não observada",
      });
    }
  } else if (ev.event_type === "bath") {
    const found = BATH_SUBTYPE_OPTIONS_PT_BR.find(
      (o) => o.value === ev.subtype,
    );
    rows.push({
      label: "Tipo de banho",
      value: found?.label ?? ev.subtype ?? "Banho",
    });
  } else if (ev.event_type === "activity") {
    const found = ACTIVITY_SUBTYPE_OPTIONS_PT_BR.find(
      (o) => o.value === ev.subtype,
    );
    rows.push({
      label: "Categoria",
      value: found?.label ?? ev.subtype ?? "Atividade / Passeio",
    });
  } else if (ev.event_type === "medication") {
    const m = ev.medication;
    if (m) {
      rows.push({ label: "Medicamento", value: m.medication_name });
      if (m.dose_value !== null && m.dose_value !== undefined) {
        rows.push({
          label: "Dose informada",
          value: `${m.dose_value}${m.dose_unit ? ` ${m.dose_unit}` : ""}`,
        });
      }
      if (m.scheduled_at) {
        rows.push({
          label: "Horário previsto",
          value: formatDateTimeBR(m.scheduled_at, timeZone),
        });
      }
      if (m.administered_at) {
        rows.push({
          label: "Horário administrado",
          value: formatDateTimeBR(m.administered_at, timeZone),
        });
      }
      if (m.guidance_note) {
        rows.push({
          label: "Orientação informada",
          value: m.guidance_note,
        });
      }
    }
  } else if (ev.event_type === "health_note") {
    const h = ev.health;
    if (h) {
      if (
        h.temperature_celsius !== null &&
        h.temperature_celsius !== undefined
      ) {
        rows.push({
          label: "Temperatura",
          value: `${String(h.temperature_celsius).replace(".", ",")} °C`,
        });
      }
      if (h.mood) {
        rows.push({
          label: "Humor / comportamento",
          value: BABY_MOOD_LABELS_PT_BR[h.mood],
        });
      }
      if (h.symptoms && h.symptoms.length > 0) {
        rows.push({
          label: "Sintomas observados",
          value: h.symptoms.join(", "),
        });
      }
    }
  }

  return rows;
}

/**
 * Tela 16 — Detalhe completo do evento (Colorido Premium).
 * Exibe todos os campos reais, anexos privados 4:3, autoria, datas e histórico de auditoria para administradores.
 */
export function EventDetailModal({
  event,
  babyName,
  timeZone,
  isAdmin,
  canEdit = false,
  canDelete,
  isDeleting,
  auditLogs,
  onClose,
  onEdit,
  onConfirmDelete,
  onOpenPhoto,
}: EventDetailModalProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const token = CATEGORY_TOKENS[event.event_type];
  const detailRows = buildDetailRows(event, timeZone);
  const authorDisplay = event.author_relationship
    ? `${event.author_relationship} (${event.author_name})`
    : event.author_name;
  const editorDisplay =
    event.updated_by && event.editor_name
      ? event.editor_relationship
        ? `${event.editor_relationship} (${event.editor_name})`
        : event.editor_name
      : null;
  const eventRevisions = event.revisions ?? [];
  const eventAuditHistory = auditLogs.filter(
    (log) => log.entity_id === event.id,
  );
  const photos = (event.photos ?? []).filter((p) => Boolean(p.signed_url));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172554]/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[#E2E8F0] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${token.iconBgClass} ${token.iconColorClass}`}
            >
              <CategoryIcon type={event.event_type} className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${token.badgeClass}`}
              >
                {token.label}
              </span>
              <h2
                id="event-detail-title"
                className="mt-0.5 truncate text-lg font-extrabold tracking-tight text-[#172554]"
              >
                Detalhe do registro
              </h2>
              <p className="truncate text-xs font-medium text-[#64748B]">
                Bebê: <strong className="text-[#7C3AED]">{babyName}</strong> ·{" "}
                <span className="tabular-nums">
                  {formatTimeBR(event.occurred_at, timeZone)}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar detalhe do registro"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172554]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {/* Campos detalhados do evento */}
        {detailRows.length > 0 && (
          <dl className="mt-5 divide-y divide-[#E2E8F0] rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] px-4">
            {detailRows.map((row) => (
              <div
                key={row.label}
                className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-xs"
              >
                <dt className="font-semibold text-[#64748B]">{row.label}</dt>
                <dd className="text-right font-extrabold text-[#172554]">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {/* Observações */}
        {event.notes && (
          <div className="mt-4 rounded-[20px] border border-[#E2E8F0] bg-white p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
              Observações
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[#172554]">
              {event.notes}
            </p>
          </div>
        )}

        {/* Aviso informativo para medicamento e saúde */}
        {(event.event_type === "medication" ||
          event.event_type === "health_note") && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#0C4A6E]">
            <Info
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7]"
            />
            <span>
              Registro apenas informativo inserido pelos responsáveis. O
              BabyCare não substitui orientação ou diagnóstico profissional.
            </span>
          </div>
        )}

        {/* Anexos / Fotos privadas */}
        {photos.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#172554]">
                Fotos privadas anexadas ({photos.length})
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#10B981]"
                />
                <span>Link temporário</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => onOpenPhoto(photo)}
                  aria-label="Ampliar foto privada"
                  className="group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] transition hover:border-[#7C3AED]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.signed_url ?? ""}
                    alt={`Foto privada de ${token.label}`}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Metadados de autoria e datas */}
        <div className="mt-4 space-y-2 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#64748B]">
              <User aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Registrado por</span>
            </span>
            <strong className="font-extrabold text-[#172554]">
              {authorDisplay}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#64748B]">
              <Calendar
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#7C3AED]"
              />
              <span>Horário da ocorrência</span>
            </span>
            <strong className="font-bold text-[#172554] tabular-nums">
              {formatDateTimeBR(event.occurred_at, timeZone)}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#64748B]">
              <Clock
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#7C3AED]"
              />
              <span>Criado no sistema</span>
            </span>
            <strong className="font-bold text-[#172554] tabular-nums">
              {formatDateTimeBR(event.created_at, timeZone)}
            </strong>
          </div>
          {editorDisplay && event.updated_at && (
            <>
              <div className="flex items-center justify-between gap-2 border-t border-[#EDE9FE] pt-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9]">
                  <Pencil
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#7C3AED]"
                  />
                  <span>Editado por</span>
                </span>
                <strong className="font-extrabold text-[#6D28D9]">
                  {editorDisplay}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#64748B]">
                  <History
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#7C3AED]"
                  />
                  <span>Última alteração</span>
                </span>
                <strong className="font-bold text-[#172554] tabular-nums">
                  {formatDateTimeBR(event.updated_at, timeZone)}
                </strong>
              </div>
            </>
          )}
        </div>

        {/* Histórico completo de revisões (antes → depois) */}
        {eventRevisions.length > 0 && (
          <div className="mt-4 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF]/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#172554]">
              <History
                aria-hidden="true"
                className="h-4 w-4 text-[#7C3AED]"
              />
              <span>
                Histórico de alterações ({eventRevisions.length})
              </span>
            </div>
            <ul className="mt-2.5 space-y-2">
              {eventRevisions.map((rev) => {
                const diffs = formatRevisionFieldDiffs(rev, timeZone);
                const revEditor = rev.editor_relationship
                  ? `${rev.editor_relationship} (${rev.editor_name || "Responsável"})`
                  : rev.editor_name || "Responsável";
                return (
                  <li
                    key={rev.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-extrabold text-[#6D28D9]">
                        Revisão #{rev.revision_number} · {revEditor}
                      </span>
                      <span className="font-medium text-[#64748B] tabular-nums">
                        {formatDateTimeBR(rev.edited_at, timeZone)}
                      </span>
                    </div>
                    {diffs.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-[#F1F5F9] pt-2">
                        {diffs.map((diff) => (
                          <li
                            key={diff.fieldKey}
                            className="flex flex-wrap items-baseline gap-1 text-[11px] leading-snug"
                          >
                            <span className="font-bold text-[#172554]">
                              {diff.label}:
                            </span>
                            <span className="text-[#64748B] line-through">
                              {diff.beforeLabel}
                            </span>
                            <span aria-hidden="true" className="text-[#7C3AED]">
                              →
                            </span>
                            <span className="font-bold text-[#059669]">
                              {diff.afterLabel}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Histórico de auditoria (exclusivo para administradores) */}
        {isAdmin && (
          <div className="mt-4 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#172554]">
              <ShieldCheck
                aria-hidden="true"
                className="h-4 w-4 text-[#7C3AED]"
              />
              <span>Histórico de auditoria (Administrador)</span>
            </div>
            {eventAuditHistory.length === 0 ? (
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                Registro original preservado sem alterações posteriores
                registradas no histórico recente.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {eventAuditHistory.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-[11px]"
                  >
                    <div>
                      <span className="font-bold text-[#172554]">
                        {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                      </span>
                      {log.changed_fields && log.changed_fields.length > 0 && (
                        <span className="ml-1.5 text-[#64748B]">
                          · campos: {log.changed_fields.join(", ")}
                        </span>
                      )}
                    </div>
                    <span className="font-medium text-[#64748B] tabular-nums">
                      {formatDateTimeBR(log.created_at, timeZone)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Ações (somente quando autorizadas) */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
          {canDelete ? (
            confirmingDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={async () => {
                    await onConfirmDelete(event.id);
                    onClose();
                  }}
                  className="min-h-10 cursor-pointer rounded-xl bg-red-700 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-red-800 disabled:opacity-60"
                >
                  {isDeleting ? "Excluindo..." : "Confirmar exclusão"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-10 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#172554] hover:bg-[#F8FAFC]"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                <span>Excluir registro</span>
              </button>
            )
          ) : (
            <span className="text-[11px] font-medium text-[#64748B]">
              Visualização somente leitura
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(event)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#C4B5FD] bg-[#FAF8FF] px-3.5 py-2 text-xs font-extrabold text-[#6D28D9] transition hover:bg-[#F3EEFF]"
              >
                <Pencil aria-hidden="true" className="h-4 w-4" />
                <span>Editar registro</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 cursor-pointer rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#6D28D9]"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
