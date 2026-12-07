"use client";

import { Camera, ShieldCheck } from "lucide-react";
import type { EventPhotoView, TimelineEventRecord } from "@babycare/types";
import {
  formatIsoDateBR,
  formatTimeBR,
  getLocalDateKey,
} from "@babycare/domain";
import { CATEGORY_TOKENS } from "@/design-system/tokens";
import { CategoryIcon, EmptyState } from "@/components/ui";

export interface GalleryPhotoItem {
  photo: EventPhotoView;
  event: TimelineEventRecord;
  dateKey: string;
  timeLabel: string;
  authorDisplay: string;
  eventTitle: string;
}

interface PrivatePhotoGalleryProps {
  babyName: string;
  timeZone: string;
  events: TimelineEventRecord[];
  canUploadPhotos: boolean;
  onOpenPhoto: (item: GalleryPhotoItem) => void;
  onRegisterWithPhoto?: () => void;
}

/**
 * Tela 23 — Galeria Privada (Colorido Premium).
 * Agrupa fotos privadas reais do bebê por data e evento, usando URLs assinadas temporárias (LGPD).
 */
export function PrivatePhotoGallery({
  babyName,
  timeZone,
  events,
  canUploadPhotos,
  onOpenPhoto,
  onRegisterWithPhoto,
}: PrivatePhotoGalleryProps) {
  const items: GalleryPhotoItem[] = [];

  for (const ev of events) {
    if (!ev.photos || ev.photos.length === 0) continue;
    const token = CATEGORY_TOKENS[ev.event_type];
    const authorDisplay = ev.author_relationship
      ? `${ev.author_relationship} (${ev.author_name})`
      : ev.author_name;
    const dateKey = getLocalDateKey(ev.occurred_at, timeZone);
    const timeLabel = formatTimeBR(ev.occurred_at, timeZone);

    for (const photo of ev.photos) {
      if (!photo.signed_url) continue;
      items.push({
        photo,
        event: ev,
        dateKey,
        timeLabel,
        authorDisplay,
        eventTitle: `${token.label} · ${timeLabel}`,
      });
    }
  }

  // Agrupa por data local (mais recente primeiro)
  const grouped = new Map<string, GalleryPhotoItem[]>();
  for (const item of items) {
    const existing = grouped.get(item.dateKey) ?? [];
    existing.push(item);
    grouped.set(item.dateKey, existing);
  }
  const sortedDateKeys = [...grouped.keys()].sort((a, b) =>
    a < b ? 1 : a > b ? -1 : 0,
  );

  return (
    <section className="space-y-4">
      {/* Cabeçalho transparente de privacidade LGPD */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-[#DDD6FE] bg-[#FAF8FF] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED]">
            <Camera aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-[#172554]">
              Galeria privada · {babyName}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {items.length}{" "}
              {items.length === 1
                ? "foto privada agrupada por data"
                : "fotos privadas agrupadas por data"}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#059669] ring-1 ring-[#D1FAE5]">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Storage privado · Links de 5 min</span>
        </span>
      </div>

      {sortedDateKeys.length === 0 ? (
        <EmptyState
          title="Nenhuma foto privada salva ainda"
          description="Quando você ou outro cuidador anexar fotos em um registro (alimentação, passeio, banho ou rotina), elas aparecerão organizadas aqui por data."
          icon={<Camera aria-hidden="true" className="h-6 w-6" />}
          actionLabel={
            canUploadPhotos && onRegisterWithPhoto
              ? "Registrar atividade com foto"
              : undefined
          }
          onAction={
            canUploadPhotos && onRegisterWithPhoto
              ? onRegisterWithPhoto
              : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {sortedDateKeys.map((dateKey) => {
            const dateItems = grouped.get(dateKey) ?? [];
            return (
              <div key={dateKey} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#7C3AED]">
                    {formatIsoDateBR(dateKey)}
                  </h3>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    {dateItems.length}{" "}
                    {dateItems.length === 1 ? "foto" : "fotos"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {dateItems.map((item) => {
                    const token = CATEGORY_TOKENS[item.event.event_type];
                    return (
                      <button
                        key={item.photo.id}
                        type="button"
                        onClick={() => onOpenPhoto(item)}
                        aria-label={`Abrir foto privada de ${item.eventTitle}`}
                        className="group flex cursor-pointer flex-col overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white text-left shadow-2xs transition hover:border-[#7C3AED] hover:shadow-sm"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F8FAFC]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.photo.signed_url ?? ""}
                            alt={`Foto privada: ${item.eventTitle}`}
                            loading="lazy"
                            className="h-full w-full object-cover transition group-hover:scale-105"
                          />
                          <span
                            className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold shadow-xs ${token.badgeClass}`}
                          >
                            <CategoryIcon
                              type={item.event.event_type}
                              className="h-3 w-3"
                            />
                            <span>{token.shortLabel}</span>
                          </span>
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-extrabold text-[#172554] tabular-nums">
                            {item.timeLabel} · {token.label}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                            {item.authorDisplay}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
