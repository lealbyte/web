"use client";

import { useRouter } from "next/navigation";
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
  type BabyRecord,
  type EventPhotoView,
  type EventType,
  type FamilyPermissions,
  type FeedingUnit,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  aggregateFeedingByUnit,
  formatBabyAgePtBr,
  formatDateTimeBR,
  formatDurationPtBr,
  formatIsoDateBR,
  formatTimeBR,
  getInitials,
  getLocalDateKey,
  sumCompletedSleepSeconds,
} from "@babycare/domain";
import {
  EVENT_CATEGORY_META,
  ORDERED_EVENT_TYPES,
} from "@/components/categoryMeta";
import { QuickEventSheet } from "@/components/QuickEventSheet";
import { ShiftHandoffCard } from "@/components/ShiftHandoffCard";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface DailyDashboardAndTimelineProps {
  mode: "home" | "timeline";
  familyId: string;
  babies: BabyRecord[];
  selectedBaby: BabyRecord;
  userId: string;
  permissions: FamilyPermissions;
  isAdmin: boolean;
  timeZone: string;
  events: TimelineEventRecord[];
  onSelectBaby: (babyId: string) => void;
  onOpenTimeline: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

function describeEvent(
  ev: TimelineEventRecord,
  timeZone: string,
): { title: string; detail: string } {
  if (ev.event_type === "sleep") {
    const s = ev.sleep;
    const typeLabel = SLEEP_TYPE_LABELS_PT_BR[s?.sleep_type ?? "nap"];
    const isOpen = (s?.ended_at ?? ev.ended_at) === null;
    const dur =
      !isOpen && s?.duration_seconds !== null && s?.duration_seconds !== undefined
        ? formatDurationPtBr(s.duration_seconds)
        : null;
    const title = isOpen
      ? `${typeLabel} em andamento`
      : dur
        ? `${typeLabel} · ${dur}`
        : `${typeLabel} concluída`;
    const parts = [
      `${formatTimeBR(ev.occurred_at, timeZone)}${ev.ended_at ? ` → ${formatTimeBR(ev.ended_at, timeZone)}` : ""}`,
    ];
    if (s?.location) parts.push(s.location);
    return { title, detail: parts.join(" · ") };
  }

  if (ev.event_type === "feeding") {
    const f = ev.feeding;
    const typeLabel = f
      ? FEEDING_TYPE_LABELS_PT_BR[f.feeding_type]
      : "Alimentação";
    const qty =
      f?.amount !== null && f?.amount !== undefined && f?.unit
        ? `${f.amount} ${FEEDING_UNIT_LABELS_PT_BR[f.unit]}`
        : null;
    const title = qty ? `${typeLabel} · ${qty}` : typeLabel;
    const parts: string[] = [];
    if (f?.breast_side) {
      parts.push(BREAST_SIDE_LABELS_PT_BR[f.breast_side]);
    }
    if (f?.left_duration_sec || f?.right_duration_sec) {
      const l = f.left_duration_sec ? `Esq ${Math.round(f.left_duration_sec / 60)}min` : null;
      const r = f.right_duration_sec ? `Dir ${Math.round(f.right_duration_sec / 60)}min` : null;
      parts.push([l, r].filter(Boolean).join(" / "));
    }
    if (f?.food_description) parts.push(f.food_description);
    if (f?.acceptance) {
      parts.push(`Aceitação: ${FEEDING_ACCEPTANCE_LABELS_PT_BR[f.acceptance]}`);
    }
    return { title, detail: parts.join(" · ") };
  }

  if (ev.event_type === "diaper") {
    const d = ev.diaper;
    const kindLabel = d ? DIAPER_KIND_LABELS_PT_BR[d.diaper_kind] : "Fralda";
    const parts: string[] = [];
    if (d?.consistency) {
      const found = STOOL_CONSISTENCY_OPTIONS_PT_BR.find(
        (o) => o.value === d.consistency,
      );
      parts.push(`Fezes: ${found?.label ?? d.consistency}`);
    }
    if (d?.rash_observed) parts.push("Assadura observada");
    return { title: `Fralda · ${kindLabel}`, detail: parts.join(" · ") };
  }

  if (ev.event_type === "bath") {
    const found = BATH_SUBTYPE_OPTIONS_PT_BR.find((o) => o.value === ev.subtype);
    return {
      title: found ? `Banho · ${found.label}` : "Banho",
      detail: "",
    };
  }

  if (ev.event_type === "activity") {
    const found = ACTIVITY_SUBTYPE_OPTIONS_PT_BR.find(
      (o) => o.value === ev.subtype,
    );
    return {
      title: found ? `Atividade · ${found.label}` : "Atividade / Passeio",
      detail: "",
    };
  }

  if (ev.event_type === "medication") {
    const m = ev.medication;
    const dose =
      m?.dose_value !== null && m?.dose_value !== undefined
        ? `${m.dose_value}${m.dose_unit ? ` ${m.dose_unit}` : ""}`
        : null;
    const title = m
      ? dose
        ? `${m.medication_name} · ${dose}`
        : m.medication_name
      : "Medicamento";
    return { title, detail: m?.guidance_note ?? "" };
  }

  if (ev.event_type === "health_note") {
    const h = ev.health;
    const parts: string[] = [];
    if (h?.temperature_celsius !== null && h?.temperature_celsius !== undefined) {
      parts.push(`Temp.: ${String(h.temperature_celsius).replace(".", ",")} °C`);
    }
    if (h?.mood) parts.push(`Humor: ${BABY_MOOD_LABELS_PT_BR[h.mood]}`);
    if (h?.symptoms && h.symptoms.length > 0) {
      parts.push(`Sintomas: ${h.symptoms.join(", ")}`);
    }
    return {
      title: "Saúde / Observação",
      detail: parts.join(" · "),
    };
  }

  return { title: "Registro", detail: "" };
}

export function DailyDashboardAndTimeline({
  mode,
  familyId,
  babies,
  selectedBaby,
  userId,
  permissions,
  isAdmin,
  timeZone,
  events,
  onSelectBaby,
  onOpenTimeline,
  onFeedback,
}: DailyDashboardAndTimelineProps) {
  const router = useRouter();
  const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);

  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [filterCategory, setFilterCategory] = useState<
    EventType | "all" | "photos"
  >("all");
  const [sheetCategory, setSheetCategory] = useState<EventType | null>(null);
  const [wakingUp, setWakingUp] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    photo: EventPhotoView;
    eventTitle: string;
    occurredAt: string;
    authorDisplay: string;
  } | null>(null);
  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState<
    string | null
  >(null);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);

  const canUploadPhotos = isAdmin || permissions.canUploadPhotos;

  const activeSleep =
    events.find((e) => e.event_type === "sleep" && e.ended_at === null) ?? null;

  const todayEvents = events.filter(
    (e) => getLocalDateKey(e.occurred_at, timeZone) === todayKey,
  );
  const todayCompletedSleeps = todayEvents.filter(
    (e) => e.event_type === "sleep" && e.ended_at !== null,
  );
  const todaySleepSec = sumCompletedSleepSeconds(
    todayCompletedSleeps.map((s) => ({
      startedAt: s.occurred_at,
      endedAt: s.ended_at,
    })),
  );
  const todayFeedings = todayEvents.filter((e) => e.event_type === "feeding");
  const feedingTotalsByUnit = aggregateFeedingByUnit(
    todayFeedings.map((f) => ({
      amount: f.feeding?.amount,
      unit: f.feeding?.unit,
    })),
  );
  const feedingTotalsSummary = (
    Object.entries(feedingTotalsByUnit) as Array<[FeedingUnit, number]>
  )
    .map(([unit, val]) => `${val} ${FEEDING_UNIT_LABELS_PT_BR[unit]}`)
    .join(" · ");

  const lastFeeding = events.find((e) => e.event_type === "feeding") ?? null;
  const lastDiaper = events.find((e) => e.event_type === "diaper") ?? null;
  const todayDiaperCount = todayEvents.filter(
    (e) => e.event_type === "diaper",
  ).length;

  const elapsedSleepMinutes = activeSleep
    ? Math.max(
        0,
        Math.floor((Date.now() - Date.parse(activeSleep.occurred_at)) / 60_000),
      )
    : 0;

  const visibleEvents =
    mode === "home"
      ? todayEvents.slice(0, 6)
      : events.filter((e) => {
          if (getLocalDateKey(e.occurred_at, timeZone) !== selectedDateKey) {
            return false;
          }
          if (filterCategory === "all") return true;
          if (filterCategory === "photos") {
            return Boolean(e.photos && e.photos.length > 0);
          }
          return e.event_type === filterCategory;
        });

  const availableQuickCategories = ORDERED_EVENT_TYPES.filter((cat) => {
    if (
      (cat === "health_note" || cat === "medication") &&
      !isAdmin &&
      !permissions.canViewHealthNotes
    ) {
      return false;
    }
    return true;
  });

  async function handleQuickWakeUp() {
    if (!activeSleep) return;
    setWakingUp(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("finish_sleep_event", {
        p_event_id: activeSleep.id,
        p_ended_at: new Date().toISOString(),
        p_notes: null,
      });
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      onFeedback("success", `Sono de ${selectedBaby.name} encerrado!`);
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao encerrar o sono.");
    } finally {
      setWakingUp(false);
    }
  }

  async function handleConfirmDelete(eventId: string) {
    setDeletingId(eventId);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("soft_delete_baby_event", {
        p_event_id: eventId,
      });
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      setConfirmDeleteId(null);
      onFeedback(
        "success",
        "Registro removido da linha do tempo (histórico preservado em auditoria).",
      );
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao excluir o registro.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleConfirmDeletePhoto(photoId: string) {
    setDeletingPhotoId(photoId);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("soft_delete_event_photo", {
        p_photo_id: photoId,
      });
      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }
      setConfirmDeletePhotoId(null);
      setLightboxPhoto(null);
      onFeedback(
        "success",
        "Foto removida do diário (auditoria preservada conforme LGPD).",
      );
      router.refresh();
    } catch {
      onFeedback("error", "Erro inesperado ao excluir a foto.");
    } finally {
      setDeletingPhotoId(null);
    }
  }

  function renderTimeline(list: TimelineEventRecord[]) {
    if (list.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-[#dcd4c8] bg-[#faf7f2] p-5 text-center text-xs text-[#5a6772]">
          {filterCategory === "photos"
            ? "Nenhuma foto privada registrada nesta data."
            : "Nenhum registro encontrado para esta data."}
        </div>
      );
    }

    return (
      <ol className="relative space-y-3 pl-5 before:absolute before:bottom-3 before:left-[9px] before:top-3 before:w-0.5 before:bg-[#e9e2d8]">
        {list.map((ev) => {
          const meta = EVENT_CATEGORY_META[ev.event_type];
          const { title, detail } = describeEvent(ev, timeZone);
          const authorDisplay = ev.author_relationship
            ? `${ev.author_relationship} (${ev.author_name})`
            : ev.author_name;
          const canDelete =
            isAdmin ||
            permissions.canEditAnyEvent ||
            (ev.created_by === userId && permissions.canEditOwnEvents);
          const isConfirming = confirmDeleteId === ev.id;
          const photos = ev.photos ?? [];

          return (
            <li
              key={ev.id}
              className="relative rounded-2xl border border-[#e9e2d8] bg-[#faf7f2]/70 p-3.5 transition hover:bg-[#faf7f2]"
            >
              <span
                aria-hidden="true"
                className="absolute -left-[16px] top-4 h-3 w-3 rounded-full border-2 border-white"
                style={{ backgroundColor: meta.dotColor }}
              />

              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base ${meta.badgeBgClass}`}
                  >
                    {meta.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug text-[#1c2731]">
                      {title}
                    </p>
                    {detail && (
                      <p className="mt-0.5 text-xs text-[#5a6772]">{detail}</p>
                    )}
                    {ev.notes && (
                      <p className="mt-0.5 text-xs text-[#5a6772]">
                        Obs.: {ev.notes}
                      </p>
                    )}

                    {photos.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {photos.map((photo) =>
                          photo.signed_url ? (
                            <button
                              key={photo.id}
                              type="button"
                              onClick={() => {
                                setConfirmDeletePhotoId(null);
                                setLightboxPhoto({
                                  photo,
                                  eventTitle: title,
                                  occurredAt: ev.occurred_at,
                                  authorDisplay,
                                });
                              }}
                              aria-label={`Abrir foto privada de ${title}`}
                              className="group relative h-16 w-16 cursor-pointer overflow-hidden rounded-xl border border-[#dcd4c8] bg-white shadow-2xs transition hover:border-[#2e6f6d]"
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

                    <p className="mt-1.5 text-[11px] text-[#5a6772]">
                      Registrado por{" "}
                      <strong className="text-[#1c2731]">{authorDisplay}</strong>{" "}
                      · salvo em {formatDateTimeBR(ev.created_at, timeZone)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-mono text-xs font-bold text-[#1c2731]">
                    {formatTimeBR(ev.occurred_at, timeZone)}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId(isConfirming ? null : ev.id)
                      }
                      className="cursor-pointer rounded-lg border border-red-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                    >
                      Excluir
                    </button>
                  )}
                </div>
              </div>

              {isConfirming && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e9e2d8] pt-2.5 text-xs">
                  <span className="font-medium text-red-800">
                    Confirmar exclusão deste registro?
                  </span>
                  <button
                    type="button"
                    disabled={deletingId === ev.id}
                    onClick={() => handleConfirmDelete(ev.id)}
                    className="cursor-pointer rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                  >
                    {deletingId === ev.id ? "Excluindo..." : "Confirmar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="cursor-pointer rounded-lg border border-[#dcd4c8] bg-white px-3 py-1 font-semibold text-[#1c2731]"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="space-y-5">
      {/* HERO DO BEBÊ (Avatar + Nome + Idade detalhada + Troca rápida) */}
      <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#e6f2f1] text-base font-extrabold text-[#2e6f6d]">
              {selectedBaby.avatar_signed_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={selectedBaby.avatar_signed_url}
                  alt={`Foto de ${selectedBaby.name}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(selectedBaby.name)
              )}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-[#1c2731] sm:text-xl">
                {selectedBaby.nickname
                  ? `${selectedBaby.name} (${selectedBaby.nickname})`
                  : selectedBaby.name}
              </h1>
              <p className="text-xs font-medium text-[#5a6772]">
                {selectedBaby.birth_date
                  ? `${formatBabyAgePtBr(selectedBaby.birth_date, new Date(), timeZone)} · Nasc. ${formatIsoDateBR(selectedBaby.birth_date)}`
                  : "Rotina diária compartilhada"}
              </p>
            </div>
          </div>

          {babies.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {babies.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBaby(b.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                    b.id === selectedBaby.id
                      ? "bg-[#2e6f6d] text-white"
                      : "border border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772] hover:text-[#1c2731]"
                  }`}
                >
                  {b.nickname || b.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* CARD DE SONO EM ANDAMENTO EM DESTAQUE */}
        {activeSleep && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl"
              >
                🌙
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                  Dormindo agora · {formatDurationPtBr(elapsedSleepMinutes * 60)}
                </p>
                <p className="text-sm font-bold text-indigo-950">
                  {SLEEP_TYPE_LABELS_PT_BR[activeSleep.sleep?.sleep_type ?? "nap"]}{" "}
                  desde {formatTimeBR(activeSleep.occurred_at, timeZone)}
                </p>
                <p className="text-xs text-indigo-900/80">
                  {activeSleep.sleep?.location
                    ? `${activeSleep.sleep.location} · `
                    : ""}
                  Registrado por {activeSleep.author_name}
                </p>
              </div>
            </div>

            {permissions.canCreateEvents && (
              <button
                type="button"
                disabled={wakingUp}
                onClick={handleQuickWakeUp}
                className="cursor-pointer rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {wakingUp ? "Encerrando..." : "Acordou"}
              </button>
            )}
          </div>
        )}

        {/* RESUMO DO DIA (modo Início) */}
        {mode === "home" && (
          <dl className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6772]">
                Sono hoje
              </dt>
              <dd className="mt-1 text-base font-extrabold text-[#1c2731]">
                {todaySleepSec > 0 ? formatDurationPtBr(todaySleepSec) : "0min"}
              </dd>
              <p className="text-[11px] text-[#5a6772]">
                {todayCompletedSleeps.length} período(s) concluído(s)
              </p>
            </div>

            <div className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6772]">
                Alimentação hoje
              </dt>
              <dd className="mt-1 text-base font-extrabold text-[#1c2731]">
                {todayFeedings.length} registro(s)
              </dd>
              <p className="truncate text-[11px] text-[#5a6772]">
                {feedingTotalsSummary
                  ? feedingTotalsSummary
                  : lastFeeding
                    ? `Última às ${formatTimeBR(lastFeeding.occurred_at, timeZone)}`
                    : "Sem registro ainda"}
              </p>
            </div>

            <div className="rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6772]">
                Fraldas hoje
              </dt>
              <dd className="mt-1 text-base font-extrabold text-[#1c2731]">
                {todayDiaperCount} troca(s)
              </dd>
              <p className="truncate text-[11px] text-[#5a6772]">
                {lastDiaper
                  ? `Última às ${formatTimeBR(lastDiaper.occurred_at, timeZone)} · ${DIAPER_KIND_LABELS_PT_BR[lastDiaper.diaper?.diaper_kind ?? "wet"]}`
                  : "Sem registro ainda"}
              </p>
            </div>
          </dl>
        )}
      </section>

      {/* GRADE DE BOTÕES GRANDES DE AÇÃO RÁPIDA (para babá e pais) */}
      {permissions.canCreateEvents && (
        <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1c2731]">
              Registrar rápido
            </h2>
            <span className="text-xs text-[#5a6772]">Em poucos toques</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-7">
            {availableQuickCategories.map((cat) => {
              const meta = EVENT_CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSheetCategory(cat)}
                  className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3 transition hover:border-[#2e6f6d]/40 hover:bg-white active:scale-95"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl ${meta.badgeBgClass}`}
                  >
                    {meta.emoji}
                  </span>
                  <span className="text-center text-xs font-bold leading-tight text-[#1c2731]">
                    {meta.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* PASSAGEM DE TURNO / RESUMO DIÁRIO (modo Diário) */}
      {mode === "timeline" && (
        <ShiftHandoffCard
          babyName={selectedBaby.name}
          dateKey={selectedDateKey}
          timeZone={timeZone}
          events={events}
          onFeedback={onFeedback}
        />
      )}

      {/* LINHA DO TEMPO DIÁRIA */}
      <section className="rounded-3xl border border-[#e9e2d8] bg-white p-5 shadow-2xs">
        {mode === "home" ? (
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#1c2731]">
                Linha do tempo · Hoje ({formatIsoDateBR(todayKey)})
              </h2>
              <p className="text-xs text-[#5a6772]">
                Últimas atividades de {selectedBaby.name}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenTimeline}
              className="cursor-pointer text-xs font-bold text-[#2e6f6d] hover:underline"
            >
              Ver diário completo →
            </button>
          </div>
        ) : (
          <div className="mb-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#1c2731]">
                Diário · {formatIsoDateBR(selectedDateKey)}
                {selectedDateKey === todayKey ? " (Hoje)" : ""}
              </h2>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDateKey((prev) => shiftDateKey(prev, -1))
                  }
                  className="cursor-pointer rounded-xl border border-[#e9e2d8] bg-[#faf7f2] px-3 py-1.5 font-semibold text-[#1c2731] hover:bg-white"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(todayKey)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 font-semibold ${
                    selectedDateKey === todayKey
                      ? "bg-[#2e6f6d] text-white"
                      : "border border-[#e9e2d8] bg-[#faf7f2] text-[#1c2731]"
                  }`}
                >
                  Hoje
                </button>
                <button
                  type="button"
                  disabled={selectedDateKey >= todayKey}
                  onClick={() =>
                    setSelectedDateKey((prev) => shiftDateKey(prev, 1))
                  }
                  className="cursor-pointer rounded-xl border border-[#e9e2d8] bg-[#faf7f2] px-3 py-1.5 font-semibold text-[#1c2731] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Próximo →
                </button>
              </div>
            </div>

            {/* Filtros por categoria */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setFilterCategory("all")}
                className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filterCategory === "all"
                    ? "bg-[#2e6f6d] text-white"
                    : "border border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setFilterCategory("photos")}
                className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filterCategory === "photos"
                    ? "bg-[#2e6f6d] text-white"
                    : "border border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                }`}
              >
                📷 Fotos
              </button>
              {availableQuickCategories.map((cat) => {
                const meta = EVENT_CATEGORY_META[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCategory(cat)}
                    className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      filterCategory === cat
                        ? "bg-[#2e6f6d] text-white"
                        : "border border-[#e9e2d8] bg-[#faf7f2] text-[#5a6772]"
                    }`}
                  >
                    {meta.emoji} {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {renderTimeline(visibleEvents)}
      </section>

      {sheetCategory && (
        <QuickEventSheet
          familyId={familyId}
          baby={selectedBaby}
          userId={userId}
          canUploadPhotos={canUploadPhotos}
          category={sheetCategory}
          timeZone={timeZone}
          activeSleep={activeSleep}
          onClose={() => setSheetCategory(null)}
          onFeedback={onFeedback}
        />
      )}

      {/* LIGHTBOX PRIVADO PARA VISUALIZAÇÃO DE FOTO DO DIÁRIO */}
      {lightboxPhoto && lightboxPhoto.photo.signed_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualizar foto privada"
          onClick={() => {
            setLightboxPhoto(null);
            setConfirmDeletePhotoId(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#e9e2d8] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#1c2731]">
                  {lightboxPhoto.eventTitle}
                </p>
                <p className="text-[11px] text-[#5a6772]">
                  {formatDateTimeBR(lightboxPhoto.occurredAt, timeZone)} ·{" "}
                  {lightboxPhoto.authorDisplay}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar foto"
                onClick={() => {
                  setLightboxPhoto(null);
                  setConfirmDeletePhotoId(null);
                }}
                className="cursor-pointer rounded-xl border border-[#e9e2d8] px-3 py-1 text-xs font-bold text-[#5a6772] hover:bg-[#faf7f2]"
              >
                Fechar
              </button>
            </div>

            <div className="flex max-h-[65vh] items-center justify-center bg-[#1c2731]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.photo.signed_url}
                alt={`Foto privada: ${lightboxPhoto.eventTitle}`}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
              <span className="text-[11px] text-[#5a6772]">
                🔒 Link privado temporário · EXIF/GPS removido
              </span>

              {(isAdmin || lightboxPhoto.photo.uploaded_by === userId) && (
                <div>
                  {confirmDeletePhotoId === lightboxPhoto.photo.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingPhotoId === lightboxPhoto.photo.id}
                        onClick={() =>
                          handleConfirmDeletePhoto(lightboxPhoto.photo.id)
                        }
                        className="cursor-pointer rounded-lg bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        {deletingPhotoId === lightboxPhoto.photo.id
                          ? "Excluindo..."
                          : "Confirmar exclusão"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePhotoId(null)}
                        className="cursor-pointer rounded-lg border border-[#dcd4c8] bg-white px-2.5 py-1 font-semibold text-[#1c2731]"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeletePhotoId(lightboxPhoto.photo.id)
                      }
                      className="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                    >
                      Excluir foto
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
