"use client";

import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Images,
  List,
  Milk,
  Moon,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  type BabyRecord,
  type EventPhotoView,
  type EventType,
  type FamilyPermissions,
  type FeedingUnit,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  aggregateFeedingByUnit,
  canUserEditEvent,
  formatBabyAgePtBr,
  formatDateTimeBR,
  formatDurationPtBr,
  formatIsoDateBR,
  formatRelativeElapsedPtBr,
  formatTimeBR,
  getInitials,
  getLocalDateKey,
  sumCompletedSleepSeconds,
} from "@babycare/domain";
import { CATEGORY_TOKENS, ORDERED_CATEGORY_TYPES } from "@/design-system/tokens";
import { EventDetailModal } from "@/components/EventDetailModal";
import { PrivatePhotoGallery } from "@/components/PrivatePhotoGallery";
import { ShiftHandoffCard } from "@/components/ShiftHandoffCard";
import {
  ActivityQuickAction,
  BabySwitcher,
  CategoryIcon,
  EmptyState,
  EventTimelineItem,
  SummaryCard,
} from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface DailyDashboardAndTimelineProps {
  mode: "home" | "timeline";
  babies: BabyRecord[];
  selectedBaby: BabyRecord;
  userId: string;
  permissions: FamilyPermissions;
  isAdmin: boolean;
  timeZone: string;
  events: TimelineEventRecord[];
  auditLogs?: AuditLogRecord[];
  initialDiaryView?: "timeline" | "gallery";
  onSelectBaby: (babyId: string) => void;
  onOpenTimeline: () => void;
  onOpenQuickSheet: (category: EventType) => void;
  onEditEvent: (event: TimelineEventRecord) => void;
  onEventMutated?: () => void;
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
      const l = f.left_duration_sec
        ? `Esq ${Math.round(f.left_duration_sec / 60)}min`
        : null;
      const r = f.right_duration_sec
        ? `Dir ${Math.round(f.right_duration_sec / 60)}min`
        : null;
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
    if (
      h?.temperature_celsius !== null &&
      h?.temperature_celsius !== undefined
    ) {
      parts.push(
        `Temp.: ${String(h.temperature_celsius).replace(".", ",")} °C`,
      );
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
  babies,
  selectedBaby,
  userId,
  permissions,
  isAdmin,
  timeZone,
  events,
  auditLogs = [],
  initialDiaryView = "timeline",
  onSelectBaby,
  onOpenTimeline,
  onOpenQuickSheet,
  onEditEvent,
  onEventMutated,
  onFeedback,
}: DailyDashboardAndTimelineProps) {
  const router = useRouter();
  const todayKey = getLocalDateKey(new Date().toISOString(), timeZone);

  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [diaryView, setDiaryView] = useState<"timeline" | "gallery">(
    initialDiaryView,
  );
  const [filterCategory, setFilterCategory] = useState<
    EventType | "all" | "photos"
  >("all");
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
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

  const detailEvent = detailEventId
    ? (events.find((e) => e.id === detailEventId) ?? null)
    : null;

  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setDiaryView(initialDiaryView);
  }, [initialDiaryView]);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const activeSleep =
    events.find((e) => e.event_type === "sleep" && e.ended_at === null) ?? null;
  const latestEvent = events[0] ?? null;
  const totalPhotosCount = events.reduce(
    (sum, ev) =>
      sum + (ev.photos ?? []).filter((p) => Boolean(p.signed_url)).length,
    0,
  );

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
  const todayActivityCount = todayEvents.filter(
    (e) => e.event_type === "activity" || e.event_type === "bath",
  ).length;

  const elapsedSleepMinutes =
    activeSleep && nowMs !== null
      ? Math.max(
          0,
          Math.floor((nowMs - Date.parse(activeSleep.occurred_at)) / 60_000),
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

  const availableQuickCategories = ORDERED_CATEGORY_TYPES.filter((cat) => {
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
      onEventMutated?.();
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
      onEventMutated?.();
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
      onEventMutated?.();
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
        <EmptyState
          title={
            filterCategory === "photos"
              ? "Nenhuma foto privada nesta data"
              : "Nenhum registro encontrado nesta data"
          }
          description={
            permissions.canCreateEvents
              ? "Toque em Registrar atividade para salvar o primeiro registro de hoje."
              : "Quando os responsáveis ou a babá registrarem atividades, elas aparecerão aqui em ordem cronológica."
          }
          actionLabel={
            permissions.canCreateEvents ? "Registrar primeira atividade" : undefined
          }
          onAction={
            permissions.canCreateEvents
              ? () => onOpenQuickSheet("feeding")
              : undefined
          }
        />
      );
    }

    return (
      <ol className="relative space-y-3 pl-5 before:absolute before:bottom-4 before:left-[9px] before:top-4 before:w-0.5 before:bg-[#E2E8F0]">
        {list.map((ev) => {
          const { title, detail } = describeEvent(ev, timeZone);
          const authorDisplay = ev.author_relationship
            ? `${ev.author_relationship} (${ev.author_name})`
            : ev.author_name;
          const editedDisplay =
            ev.updated_by && ev.editor_name
              ? ev.editor_relationship
                ? `${ev.editor_relationship} (${ev.editor_name})`
                : ev.editor_name
              : null;
          const editedAtLabel =
            editedDisplay && ev.updated_at
              ? formatDateTimeBR(ev.updated_at, timeZone)
              : null;
          const canEditOrDelete = canUserEditEvent({
            isAdmin,
            userId,
            permissions,
            event: ev,
          });

          return (
            <EventTimelineItem
              key={ev.id}
              id={ev.id}
              eventType={ev.event_type}
              title={title}
              detail={detail}
              notes={ev.notes}
              timeLabel={formatTimeBR(ev.occurred_at, timeZone)}
              authorDisplay={authorDisplay}
              savedAtLabel={formatDateTimeBR(ev.created_at, timeZone)}
              editedDisplay={editedDisplay}
              editedAtLabel={editedAtLabel}
              photos={ev.photos}
              canEdit={canEditOrDelete}
              canDelete={canEditOrDelete}
              isConfirmingDelete={confirmDeleteId === ev.id}
              isDeleting={deletingId === ev.id}
              onOpenDetail={() => setDetailEventId(ev.id)}
              onEdit={() => onEditEvent(ev)}
              onToggleConfirmDelete={() =>
                setConfirmDeleteId(confirmDeleteId === ev.id ? null : ev.id)
              }
              onConfirmDelete={() => handleConfirmDelete(ev.id)}
              onOpenPhoto={(photo) => {
                setConfirmDeletePhotoId(null);
                setLightboxPhoto({
                  photo,
                  eventTitle: title,
                  occurredAt: ev.occurred_at,
                  authorDisplay,
                });
              }}
            />
          );
        })}
      </ol>
    );
  }

  return (
    <div className="space-y-5">
      {/* HERO DO BEBÊ (Colorido Premium: gradiente suave lilás/rosa + foto circular + resumo) */}
      <section className="overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-white shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
        <div className="bg-gradient-to-r from-[#F3EEFF] via-[#FFF1F2]/70 to-[#F0F9FF] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#EDE9FE] text-base font-extrabold text-[#7C3AED] shadow-xs">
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
                <h1 className="truncate text-xl font-extrabold tracking-tight text-[#172554]">
                  {selectedBaby.nickname
                    ? `${selectedBaby.name} (${selectedBaby.nickname})`
                    : selectedBaby.name}
                </h1>
                <p className="text-xs font-medium text-[#64748B]">
                  {selectedBaby.birth_date
                    ? `${formatBabyAgePtBr(selectedBaby.birth_date, new Date(), timeZone)} · Nasc. ${formatIsoDateBR(selectedBaby.birth_date)}`
                    : "Rotina diária compartilhada"}
                </p>
              </div>
            </div>

            <BabySwitcher
              babies={babies}
              selectedBabyId={selectedBaby.id}
              onSelectBaby={onSelectBaby}
            />
          </div>
        </div>

        <div className="space-y-4 p-5">
          {/* CARD "AGORA" DINÂMICO — 1) Dormindo agora · 2) Acordado (última atividade) · 3) Primeiro uso */}
          {activeSleep ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] p-4 text-white shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
                  <Moon aria-hidden="true" className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#DDD6FE]">
                    Agora · Dormindo ·{" "}
                    <span className="tabular-nums">
                      {nowMs !== null
                        ? formatDurationPtBr(elapsedSleepMinutes * 60)
                        : "em andamento"}
                    </span>
                  </p>
                  <p className="text-sm font-bold text-white">
                    {
                      SLEEP_TYPE_LABELS_PT_BR[
                        activeSleep.sleep?.sleep_type ?? "nap"
                      ]
                    }{" "}
                    desde{" "}
                    <span className="tabular-nums">
                      {formatTimeBR(activeSleep.occurred_at, timeZone)}
                    </span>
                  </p>
                  <p className="text-xs text-white/80">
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
                  className="min-h-11 cursor-pointer rounded-2xl bg-[#FB7185] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#F43F5E] disabled:opacity-60"
                >
                  {wakingUp ? "Encerrando..." : "Registrar despertar"}
                </button>
              )}
            </div>
          ) : mode === "home" && latestEvent ? (
            (() => {
              const latestToken = CATEGORY_TOKENS[latestEvent.event_type];
              const latestDesc = describeEvent(latestEvent, timeZone);
              const relativeLabel =
                nowMs !== null
                  ? formatRelativeElapsedPtBr(
                      latestEvent.occurred_at,
                      new Date(nowMs),
                    )
                  : null;
              const latestAuthor = latestEvent.author_relationship
                ? `${latestEvent.author_relationship} (${latestEvent.author_name})`
                : latestEvent.author_name;

              return (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#E2E8F0] bg-[#FAF8FF] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${latestToken.iconBgClass} ${latestToken.iconColorClass}`}
                    >
                      <CategoryIcon
                        type={latestEvent.event_type}
                        className="h-5 w-5"
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">
                          Agora · Última atividade
                        </span>
                        {relativeLabel && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#64748B] ring-1 ring-[#E2E8F0]">
                            <Clock aria-hidden="true" className="h-3 w-3" />
                            <span>{relativeLabel}</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-sm font-extrabold text-[#172554]">
                        {latestDesc.title}
                      </p>
                      <p className="truncate text-xs text-[#64748B]">
                        <span className="tabular-nums font-semibold text-[#172554]">
                          {formatTimeBR(latestEvent.occurred_at, timeZone)}
                        </span>
                        {latestDesc.detail ? ` · ${latestDesc.detail}` : ""} ·{" "}
                        {latestAuthor}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenTimeline}
                    className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white px-3.5 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
                  >
                    <span>Ver no diário</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              );
            })()
          ) : mode === "home" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-dashed border-[#C4B5FD] bg-[#FAF8FF] p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#7C3AED]">
                  <Sparkles aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">
                    Agora · Pronto para começar
                  </p>
                  <p className="text-sm font-bold text-[#172554]">
                    Ainda não há registros para {selectedBaby.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Use os atalhos abaixo ou o botão roxo + para salvar o primeiro
                    evento real.
                  </p>
                </div>
              </div>

              {permissions.canCreateEvents && (
                <button
                  type="button"
                  onClick={() => onOpenQuickSheet("feeding")}
                  className="min-h-11 shrink-0 cursor-pointer rounded-2xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9]"
                >
                  Registrar primeira atividade
                </button>
              )}
            </div>
          ) : null}

          {/* RESUMO DE HOJE (modo Início — cards coloridos com ícones Lucide) */}
          {mode === "home" && (
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SummaryCard
                tone="sleep"
                icon={<Moon aria-hidden="true" className="h-5 w-5" />}
                label="Sono hoje"
                value={
                  todayCompletedSleeps.length > 0
                    ? formatDurationPtBr(todaySleepSec)
                    : "Sem registro"
                }
                helper={
                  todayCompletedSleeps.length > 0
                    ? `${todayCompletedSleeps.length} período(s) concluído(s)`
                    : activeSleep
                      ? "Sono em andamento"
                      : "Nenhum sono concluído hoje"
                }
              />

              <SummaryCard
                tone="feeding"
                icon={<Milk aria-hidden="true" className="h-5 w-5" />}
                label="Alimentação"
                value={
                  todayFeedings.length > 0
                    ? `${todayFeedings.length} reg.`
                    : "Sem registro"
                }
                helper={
                  feedingTotalsSummary
                    ? feedingTotalsSummary
                    : lastFeeding
                      ? `Última às ${formatTimeBR(lastFeeding.occurred_at, timeZone)}`
                      : "Nenhuma registrada hoje"
                }
              />

              <SummaryCard
                tone="diaper"
                icon={<Droplets aria-hidden="true" className="h-5 w-5" />}
                label="Fraldas"
                value={
                  todayDiaperCount > 0
                    ? `${todayDiaperCount} troca(s)`
                    : "Sem registro"
                }
                helper={
                  lastDiaper
                    ? `Última às ${formatTimeBR(lastDiaper.occurred_at, timeZone)} · ${DIAPER_KIND_LABELS_PT_BR[lastDiaper.diaper?.diaper_kind ?? "wet"]}`
                    : "Nenhuma troca hoje"
                }
              />

              <SummaryCard
                tone="activity"
                icon={<Sparkles aria-hidden="true" className="h-5 w-5" />}
                label="Ativ. e banho"
                value={
                  todayActivityCount > 0
                    ? `${todayActivityCount} reg.`
                    : "Sem registro"
                }
                helper={
                  todayEvents.length > 0
                    ? `${todayEvents.length} evento(s) no dia`
                    : "Toque abaixo para iniciar"
                }
              />
            </dl>
          )}
        </div>
      </section>

      {/* GRADE DE AÇÕES RÁPIDAS COLORIDAS (ícones Lucide + rótulos) */}
      {permissions.canCreateEvents && (
        <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#172554]">
              Registrar atividade
            </h2>
            <span className="text-xs font-medium text-[#64748B]">
              Um toque para salvar
            </span>
          </div>
          <div className="mt-3.5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-7">
            {availableQuickCategories.map((cat) => (
              <ActivityQuickAction
                key={cat}
                type={cat}
                onClick={() => onOpenQuickSheet(cat)}
              />
            ))}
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

      {/* LINHA DO TEMPO DIÁRIA OU GALERIA PRIVADA (Telas 15 e 23) */}
      <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
        {mode === "home" ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#172554]">
                  Últimas atividades · {formatIsoDateBR(todayKey)}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Linha do tempo compartilhada de {selectedBaby.name}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTimeline}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
              >
                <span>Ver diário</span>
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            {renderTimeline(visibleEvents)}
          </>
        ) : (
          <div className="space-y-4">
            {/* Alternância Linha do tempo vs Galeria privada */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F3EEFF] p-1">
              <button
                type="button"
                aria-pressed={diaryView === "timeline"}
                onClick={() => setDiaryView("timeline")}
                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                  diaryView === "timeline"
                    ? "bg-[#7C3AED] text-white shadow-xs"
                    : "text-[#5B21B6] hover:bg-white/60"
                }`}
              >
                <List aria-hidden="true" className="h-4 w-4" />
                <span>Linha do tempo</span>
              </button>
              <button
                type="button"
                aria-pressed={diaryView === "gallery"}
                onClick={() => setDiaryView("gallery")}
                className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                  diaryView === "gallery"
                    ? "bg-[#7C3AED] text-white shadow-xs"
                    : "text-[#5B21B6] hover:bg-white/60"
                }`}
              >
                <Images aria-hidden="true" className="h-4 w-4" />
                <span>Galeria privada ({totalPhotosCount})</span>
              </button>
            </div>

            {diaryView === "gallery" ? (
              <PrivatePhotoGallery
                babyName={selectedBaby.nickname || selectedBaby.name}
                timeZone={timeZone}
                events={events}
                canUploadPhotos={
                  permissions.canCreateEvents &&
                  (isAdmin || permissions.canUploadPhotos)
                }
                onOpenPhoto={(item) => {
                  setConfirmDeletePhotoId(null);
                  setLightboxPhoto({
                    photo: item.photo,
                    eventTitle: item.eventTitle,
                    occurredAt: item.event.occurred_at,
                    authorDisplay: item.authorDisplay,
                  });
                }}
                onRegisterWithPhoto={() => onOpenQuickSheet("activity")}
              />
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-[#172554]">
                        Diário · {formatIsoDateBR(selectedDateKey)}
                        {selectedDateKey === todayKey ? " (Hoje)" : ""}
                      </h2>
                      <p className="text-[11px] font-medium text-[#64748B]">
                        {visibleEvents.length}{" "}
                        {visibleEvents.length === 1
                          ? "registro exibido"
                          : "registros exibidos"}{" "}
                        · toque em qualquer item para ver detalhes
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDateKey((prev) => shiftDateKey(prev, -1))
                        }
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-semibold text-[#172554] transition hover:bg-white"
                      >
                        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                        <span>Anterior</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDateKey(todayKey)}
                        className={`min-h-10 cursor-pointer rounded-xl px-3.5 font-bold transition ${
                          selectedDateKey === todayKey
                            ? "bg-[#7C3AED] text-white"
                            : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#172554]"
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
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-semibold text-[#172554] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span>Próximo</span>
                        <ChevronRight aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <label className="relative inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-2.5 font-semibold text-[#6D28D9]">
                        <Calendar
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span className="sr-only">Escolher data no calendário</span>
                        <input
                          type="date"
                          aria-label="Escolher data no calendário"
                          max={todayKey}
                          value={selectedDateKey}
                          onChange={(e) => {
                            if (e.target.value) {
                              setSelectedDateKey(e.target.value);
                            }
                          }}
                          className="cursor-pointer bg-transparent text-xs font-bold text-[#6D28D9] outline-none"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Filtros por categoria com ícones Lucide */}
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setFilterCategory("all")}
                      className={`min-h-9 shrink-0 cursor-pointer rounded-full px-3.5 text-xs font-bold transition ${
                        filterCategory === "all"
                          ? "bg-[#7C3AED] text-white"
                          : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#172554]"
                      }`}
                    >
                      Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterCategory("photos")}
                      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                        filterCategory === "photos"
                          ? "bg-[#7C3AED] text-white"
                          : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#172554]"
                      }`}
                    >
                      <Camera aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Fotos</span>
                    </button>
                    {availableQuickCategories.map((cat) => {
                      const token = CATEGORY_TOKENS[cat];
                      const active = filterCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFilterCategory(cat)}
                          className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                            active
                              ? "bg-[#7C3AED] text-white"
                              : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#172554]"
                          }`}
                        >
                          <CategoryIcon type={cat} className="h-3.5 w-3.5" />
                          <span>{token.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {renderTimeline(visibleEvents)}
              </>
            )}
          </div>
        )}
      </section>

      {/* TELA 16 — MODAL DE DETALHE COMPLETO DO EVENTO */}
      {detailEvent && (
        <EventDetailModal
          event={detailEvent}
          babyName={selectedBaby.nickname || selectedBaby.name}
          timeZone={timeZone}
          isAdmin={isAdmin}
          canEdit={canUserEditEvent({
            isAdmin,
            userId,
            permissions,
            event: detailEvent,
          })}
          canDelete={canUserEditEvent({
            isAdmin,
            userId,
            permissions,
            event: detailEvent,
          })}
          isDeleting={deletingId === detailEvent.id}
          auditLogs={auditLogs}
          onClose={() => setDetailEventId(null)}
          onEdit={(ev) => {
            setDetailEventId(null);
            onEditEvent(ev);
          }}
          onConfirmDelete={handleConfirmDelete}
          onOpenPhoto={(photo) => {
            const { title } = describeEvent(detailEvent, timeZone);
            const authorDisplay = detailEvent.author_relationship
              ? `${detailEvent.author_relationship} (${detailEvent.author_name})`
              : detailEvent.author_name;
            setConfirmDeletePhotoId(null);
            setLightboxPhoto({
              photo,
              eventTitle: title,
              occurredAt: detailEvent.occurred_at,
              authorDisplay,
            });
          }}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/80 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[24px] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#172554]">
                  {lightboxPhoto.eventTitle}
                </p>
                <p className="text-[11px] text-[#64748B]">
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
                className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] px-3 text-xs font-bold text-[#64748B] hover:bg-[#F8FAFC]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Fechar</span>
              </button>
            </div>

            <div className="flex max-h-[65vh] items-center justify-center bg-[#0F172A]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.photo.signed_url}
                alt={`Foto privada: ${lightboxPhoto.eventTitle}`}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-4 w-4 text-[#10B981]"
                />
                <span>Link privado temporário · EXIF/GPS removido</span>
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
                        className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1 font-bold text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        {deletingPhotoId === lightboxPhoto.photo.id
                          ? "Excluindo..."
                          : "Confirmar exclusão"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePhotoId(null)}
                        className="min-h-9 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1 font-semibold text-[#172554]"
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
                      className="min-h-9 cursor-pointer rounded-xl border border-red-200 bg-white px-3 py-1 font-semibold text-red-700 hover:bg-red-50"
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
