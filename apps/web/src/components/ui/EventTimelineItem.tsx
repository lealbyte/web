"use client";

import { ChevronRight, Pencil, Trash2 } from "lucide-react";
import type { EventPhotoView, EventType } from "@babycare/types";
import { CATEGORY_TOKENS } from "@/design-system/tokens";
import { CategoryIcon } from "@/components/ui/CategoryIcon";

interface EventTimelineItemProps {
  id: string;
  eventType: EventType;
  title: string;
  detail?: string;
  notes?: string | null;
  timeLabel: string;
  authorDisplay: string;
  savedAtLabel: string;
  editedDisplay?: string | null;
  editedAtLabel?: string | null;
  photos?: EventPhotoView[];
  canEdit?: boolean;
  canDelete?: boolean;
  isConfirmingDelete?: boolean;
  isDeleting?: boolean;
  onOpenDetail?: () => void;
  onEdit?: () => void;
  onToggleConfirmDelete?: () => void;
  onConfirmDelete?: () => void;
  onOpenPhoto?: (photo: EventPhotoView) => void;
}

/**
 * Item cronológico da linha do tempo (Colorido Premium).
 * Thumbnails privadas em proporção 4:3, ícone Lucide + cor semântica,
 * horário tabular 24h, acesso ao detalhe completo, autoria original e indicação de edição.
 */
export function EventTimelineItem({
  eventType,
  title,
  detail,
  notes,
  timeLabel,
  authorDisplay,
  savedAtLabel,
  editedDisplay = null,
  editedAtLabel = null,
  photos = [],
  canEdit = false,
  canDelete = false,
  isConfirmingDelete = false,
  isDeleting = false,
  onOpenDetail,
  onEdit,
  onToggleConfirmDelete,
  onConfirmDelete,
  onOpenPhoto,
}: EventTimelineItemProps) {
  const token = CATEGORY_TOKENS[eventType];

  return (
    <li className="relative rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-2xs transition hover:border-[#C4B5FD]">
      <span
        aria-hidden="true"
        className="absolute -left-[18px] top-5 h-3 w-3 rounded-full border-2 border-white shadow-2xs"
        style={{ backgroundColor: token.accentHex }}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${token.iconBgClass} ${token.iconColorClass}`}
          >
            <CategoryIcon type={eventType} className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${token.badgeClass}`}
              >
                {token.shortLabel}
              </span>
            </div>
            {onOpenDetail ? (
              <button
                type="button"
                onClick={onOpenDetail}
                className="mt-1 block cursor-pointer text-left text-sm font-bold leading-snug text-[#172554] transition hover:text-[#7C3AED]"
              >
                {title}
              </button>
            ) : (
              <p className="mt-1 text-sm font-bold leading-snug text-[#172554]">
                {title}
              </p>
            )}
            {detail && (
              <p className="mt-0.5 text-xs text-[#64748B]">{detail}</p>
            )}
            {notes && (
              <p className="mt-1 rounded-xl bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#475569]">
                {notes}
              </p>
            )}

            {photos.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {photos.map((photo) =>
                  photo.signed_url ? (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => onOpenPhoto?.(photo)}
                      aria-label={`Abrir foto privada de ${title}`}
                      className="group relative aspect-[4/3] w-24 cursor-pointer overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] shadow-2xs transition hover:border-[#7C3AED]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.signed_url}
                        alt={`Foto privada: ${title}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    </button>
                  ) : null,
                )}
              </div>
            )}

            <p className="mt-2 text-[11px] text-[#64748B]">
              Por <strong className="text-[#172554]">{authorDisplay}</strong> ·{" "}
              <span className="tabular-nums">salvo em {savedAtLabel}</span>
            </p>
            {editedDisplay && editedAtLabel && (
              <p className="mt-0.5 text-[11px] text-[#6D28D9]">
                Editado por <strong>{editedDisplay}</strong> ·{" "}
                <span className="tabular-nums">{editedAtLabel}</span>
              </p>
            )}
          </div>
        </div>

        <span className="shrink-0 rounded-lg bg-[#F8FAFC] px-2 py-1 font-mono text-xs font-bold tabular-nums text-[#172554]">
          {timeLabel}
        </span>
      </div>

      {(onOpenDetail || (canEdit && onEdit) || (canDelete && onToggleConfirmDelete)) && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#F1F5F9] pt-2.5">
          {onOpenDetail && (
            <button
              type="button"
              onClick={onOpenDetail}
              aria-label={`Ver detalhes de ${title}`}
              className="inline-flex min-h-9 cursor-pointer items-center gap-0.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 py-1 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
            >
              <span>Detalhes</span>
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Editar registro ${title}`}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#C4B5FD] bg-white px-3 py-1 text-xs font-bold text-[#6D28D9] transition hover:bg-[#FAF8FF]"
            >
              <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Editar</span>
            </button>
          )}
          {canDelete && onToggleConfirmDelete && (
            <button
              type="button"
              onClick={onToggleConfirmDelete}
              aria-label={`Excluir registro ${title}`}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Excluir</span>
            </button>
          )}
        </div>
      )}

      {isConfirmingDelete && onConfirmDelete && onToggleConfirmDelete && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3 text-xs">
          <span className="font-semibold text-red-900">
            Confirmar exclusão deste registro?
          </span>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirmDelete}
            className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3.5 py-1.5 font-bold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {isDeleting ? "Excluindo..." : "Confirmar"}
          </button>
          <button
            type="button"
            onClick={onToggleConfirmDelete}
            className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-1.5 font-semibold text-[#172554] hover:bg-[#F8FAFC]"
          >
            Cancelar
          </button>
        </div>
      )}
    </li>
  );
}
