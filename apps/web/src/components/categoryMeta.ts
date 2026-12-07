import type { EventType } from "@babycare/types";
import {
  CATEGORY_TOKENS,
  ORDERED_CATEGORY_TYPES,
} from "@/design-system/tokens";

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
    label: CATEGORY_TOKENS.sleep.label,
    shortLabel: CATEGORY_TOKENS.sleep.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.sleep.accentHex,
    badgeBgClass: CATEGORY_TOKENS.sleep.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.sleep.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.sleep.surfaceClass,
  },
  feeding: {
    label: CATEGORY_TOKENS.feeding.label,
    shortLabel: CATEGORY_TOKENS.feeding.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.feeding.accentHex,
    badgeBgClass: CATEGORY_TOKENS.feeding.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.feeding.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.feeding.surfaceClass,
  },
  diaper: {
    label: CATEGORY_TOKENS.diaper.label,
    shortLabel: CATEGORY_TOKENS.diaper.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.diaper.accentHex,
    badgeBgClass: CATEGORY_TOKENS.diaper.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.diaper.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.diaper.surfaceClass,
  },
  bath: {
    label: CATEGORY_TOKENS.bath.label,
    shortLabel: CATEGORY_TOKENS.bath.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.bath.accentHex,
    badgeBgClass: CATEGORY_TOKENS.bath.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.bath.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.bath.surfaceClass,
  },
  medication: {
    label: CATEGORY_TOKENS.medication.label,
    shortLabel: CATEGORY_TOKENS.medication.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.medication.accentHex,
    badgeBgClass: CATEGORY_TOKENS.medication.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.medication.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.medication.surfaceClass,
  },
  activity: {
    label: CATEGORY_TOKENS.activity.label,
    shortLabel: CATEGORY_TOKENS.activity.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.activity.accentHex,
    badgeBgClass: CATEGORY_TOKENS.activity.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.activity.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.activity.surfaceClass,
  },
  health_note: {
    label: CATEGORY_TOKENS.health_note.label,
    shortLabel: CATEGORY_TOKENS.health_note.shortLabel,
    emoji: "",
    dotColor: CATEGORY_TOKENS.health_note.accentHex,
    badgeBgClass: CATEGORY_TOKENS.health_note.iconBgClass,
    badgeTextClass: CATEGORY_TOKENS.health_note.iconColorClass,
    cardTintClass: CATEGORY_TOKENS.health_note.surfaceClass,
  },
};

export const ORDERED_EVENT_TYPES: EventType[] = ORDERED_CATEGORY_TYPES;
