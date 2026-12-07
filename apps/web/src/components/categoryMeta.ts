import type { EventType } from "@babycare/types";

export interface EventCategoryMeta {
  label: string;
  shortLabel: string;
  emoji: string;
  dotColor: string;
  badgeBgClass: string;
  badgeTextClass: string;
  cardTintClass: string;
}

export const EVENT_CATEGORY_META: Record<EventType, EventCategoryMeta> = {
  sleep: {
    label: "Sono",
    shortLabel: "Sono",
    emoji: "🌙",
    dotColor: "#4F46E5",
    badgeBgClass: "bg-indigo-100/80",
    badgeTextClass: "text-indigo-800",
    cardTintClass: "border-indigo-200 bg-indigo-50/70",
  },
  feeding: {
    label: "Alimentação",
    shortLabel: "Mamada",
    emoji: "🍼",
    dotColor: "#EA580C",
    badgeBgClass: "bg-orange-100/80",
    badgeTextClass: "text-orange-800",
    cardTintClass: "border-orange-200 bg-orange-50/70",
  },
  diaper: {
    label: "Fralda",
    shortLabel: "Fralda",
    emoji: "💧",
    dotColor: "#0F766E",
    badgeBgClass: "bg-teal-100/80",
    badgeTextClass: "text-teal-800",
    cardTintClass: "border-teal-200 bg-teal-50/70",
  },
  bath: {
    label: "Banho",
    shortLabel: "Banho",
    emoji: "🛁",
    dotColor: "#0284C7",
    badgeBgClass: "bg-sky-100/80",
    badgeTextClass: "text-sky-800",
    cardTintClass: "border-sky-200 bg-sky-50/70",
  },
  medication: {
    label: "Medicamento",
    shortLabel: "Remédio",
    emoji: "💊",
    dotColor: "#BE123C",
    badgeBgClass: "bg-rose-100/80",
    badgeTextClass: "text-rose-800",
    cardTintClass: "border-rose-200 bg-rose-50/70",
  },
  activity: {
    label: "Atividade",
    shortLabel: "Atividade",
    emoji: "🧸",
    dotColor: "#B45309",
    badgeBgClass: "bg-amber-100/80",
    badgeTextClass: "text-amber-800",
    cardTintClass: "border-amber-200 bg-amber-50/70",
  },
  health_note: {
    label: "Saúde / Obs.",
    shortLabel: "Saúde",
    emoji: "🌡️",
    dotColor: "#475569",
    badgeBgClass: "bg-slate-200/80",
    badgeTextClass: "text-slate-800",
    cardTintClass: "border-slate-200 bg-slate-100/70",
  },
};

export const ORDERED_EVENT_TYPES: EventType[] = [
  "sleep",
  "feeding",
  "diaper",
  "bath",
  "medication",
  "activity",
  "health_note",
];
