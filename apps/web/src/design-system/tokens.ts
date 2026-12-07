import type { EventType } from "@babycare/types";

/**
 * BabyCare — Tokens oficiais do Design System "Colorido Premium"
 * Fonte de verdade: docs/DESIGN-SYSTEM-E-TELAS.md
 */
export const COLORS = {
  // Marca e destaques
  purple: "#7C3AED",
  purpleHover: "#6D28D9",
  purpleSoft: "#F3EEFF",
  lilac: "#A78BFA",
  coral: "#FB7185",
  coralSoft: "#FFF1F2",
  yellow: "#FACC15",
  yellowSoft: "#FEFCE8",
  blue: "#38BDF8",
  blueSoft: "#F0F9FF",
  green: "#34D399",
  greenSoft: "#ECFDF5",

  // Superfícies, texto e bordas
  canvas: "#FFFDFC",
  canvasSubtle: "#F8FAFC",
  surface: "#FFFFFF",
  inkPrimary: "#172554",
  inkSecondary: "#64748B",
  border: "#E2E8F0",

  // Erro acessível (nunca usar vermelho clínico para medicamento)
  error: "#DC2626",
  errorSoft: "#FEF2F2",
} as const;

export const RADIUS = {
  sm: "12px",
  md: "16px",
  card: "20px",
  lg: "24px",
  pill: "9999px",
} as const;

export const SHADOWS = {
  card: "0 2px 12px -2px rgba(23, 37, 84, 0.06), 0 1px 3px 0 rgba(23, 37, 84, 0.04)",
  nav: "0 -4px 20px -4px rgba(23, 37, 84, 0.08)",
  fab: "0 8px 20px -4px rgba(124, 58, 237, 0.45)",
} as const;

export type CategoryIconName =
  | "moon"
  | "milk"
  | "droplets"
  | "bath"
  | "pill"
  | "sparkles"
  | "thermometer";

export interface CategoryDesignToken {
  type: EventType;
  label: string;
  shortLabel: string;
  icon: CategoryIconName;
  accentHex: string;
  surfaceClass: string;
  iconBgClass: string;
  iconColorClass: string;
  badgeClass: string;
  quickCardClass: string;
}

/**
 * Uso semântico oficial (docs/DESIGN-SYSTEM-E-TELAS.md):
 * - Sono: lilás/roxo + lua
 * - Alimentação: coral + mamadeira
 * - Fralda: azul + gota/fralda
 * - Banho: azul-turquesa + banheira
 * - Medicamento: rosa/roxo + cápsula (nunca vermelho clínico)
 * - Atividade: amarelo/laranja + estrela/brinquedo
 * - Saúde/observação: azul + termômetro
 */
export const CATEGORY_TOKENS: Record<EventType, CategoryDesignToken> = {
  sleep: {
    type: "sleep",
    label: "Sono",
    shortLabel: "Sono",
    icon: "moon",
    accentHex: "#7C3AED",
    surfaceClass: "bg-[#F3EEFF] border-[#DDD6FE]",
    iconBgClass: "bg-[#EDE9FE]",
    iconColorClass: "text-[#7C3AED]",
    badgeClass: "bg-[#EDE9FE] text-[#5B21B6]",
    quickCardClass:
      "border-[#DDD6FE] bg-[#F5F3FF] hover:border-[#A78BFA] hover:bg-[#EDE9FE]/80",
  },
  feeding: {
    type: "feeding",
    label: "Alimentação",
    shortLabel: "Alimentação",
    icon: "milk",
    accentHex: "#FB7185",
    surfaceClass: "bg-[#FFF1F2] border-[#FECDD3]",
    iconBgClass: "bg-[#FFE4E6]",
    iconColorClass: "text-[#E11D48]",
    badgeClass: "bg-[#FFE4E6] text-[#9F1239]",
    quickCardClass:
      "border-[#FECDD3] bg-[#FFF1F2] hover:border-[#FB7185] hover:bg-[#FFE4E6]/80",
  },
  diaper: {
    type: "diaper",
    label: "Fralda",
    shortLabel: "Fralda",
    icon: "droplets",
    accentHex: "#38BDF8",
    surfaceClass: "bg-[#F0F9FF] border-[#BAE6FD]",
    iconBgClass: "bg-[#E0F2FE]",
    iconColorClass: "text-[#0284C7]",
    badgeClass: "bg-[#E0F2FE] text-[#075985]",
    quickCardClass:
      "border-[#BAE6FD] bg-[#F0F9FF] hover:border-[#38BDF8] hover:bg-[#E0F2FE]/80",
  },
  bath: {
    type: "bath",
    label: "Banho",
    shortLabel: "Banho",
    icon: "bath",
    accentHex: "#14B8A6",
    surfaceClass: "bg-[#F0FDFA] border-[#99F6E4]",
    iconBgClass: "bg-[#CCFBF1]",
    iconColorClass: "text-[#0F766E]",
    badgeClass: "bg-[#CCFBF1] text-[#115E59]",
    quickCardClass:
      "border-[#99F6E4] bg-[#F0FDFA] hover:border-[#2DD4BF] hover:bg-[#CCFBF1]/80",
  },
  medication: {
    type: "medication",
    label: "Medicamento",
    shortLabel: "Medicamento",
    icon: "pill",
    accentHex: "#C026D3",
    surfaceClass: "bg-[#FDF4FF] border-[#F5D0FE]",
    iconBgClass: "bg-[#FAE8FF]",
    iconColorClass: "text-[#A21CAF]",
    badgeClass: "bg-[#FAE8FF] text-[#86198F]",
    quickCardClass:
      "border-[#F5D0FE] bg-[#FDF4FF] hover:border-[#E879F9] hover:bg-[#FAE8FF]/80",
  },
  activity: {
    type: "activity",
    label: "Atividade",
    shortLabel: "Atividade",
    icon: "sparkles",
    accentHex: "#EAB308",
    surfaceClass: "bg-[#FEFCE8] border-[#FEF08A]",
    iconBgClass: "bg-[#FEF9C3]",
    iconColorClass: "text-[#A16207]",
    badgeClass: "bg-[#FEF9C3] text-[#854D0E]",
    quickCardClass:
      "border-[#FEF08A] bg-[#FEFCE8] hover:border-[#FACC15] hover:bg-[#FEF9C3]/80",
  },
  health_note: {
    type: "health_note",
    label: "Saúde / Obs.",
    shortLabel: "Saúde",
    icon: "thermometer",
    accentHex: "#2563EB",
    surfaceClass: "bg-[#EFF6FF] border-[#BFDBFE]",
    iconBgClass: "bg-[#DBEAFE]",
    iconColorClass: "text-[#1D4ED8]",
    badgeClass: "bg-[#DBEAFE] text-[#1E40AF]",
    quickCardClass:
      "border-[#BFDBFE] bg-[#EFF6FF] hover:border-[#60A5FA] hover:bg-[#DBEAFE]/80",
  },
};

export const ORDERED_CATEGORY_TYPES: EventType[] = [
  "sleep",
  "feeding",
  "diaper",
  "bath",
  "medication",
  "activity",
  "health_note",
];
