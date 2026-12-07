"use client";

import {
  Apple,
  Baby,
  Droplet,
  Frown,
  GlassWater,
  Meh,
  Milk,
  Minus,
  Plus,
  Smile,
  Sparkles,
  Utensils,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import {
  BREAST_SIDE_LABELS_PT_BR,
  FEEDING_ACCEPTANCE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  type BreastSide,
  type FeedingAcceptance,
  type FeedingType,
  type FeedingUnit,
} from "@babycare/types";
import { FORM_INPUT_CLASS } from "@/components/ui";

interface FeedingTypeCardMeta {
  type: FeedingType;
  shortLabel: string;
  Icon: LucideIcon;
  defaultUnit: FeedingUnit;
  idleClass: string;
}

const FEEDING_TYPE_CARDS: FeedingTypeCardMeta[] = [
  {
    type: "bottle_formula",
    shortLabel: "Fórmula",
    Icon: Milk,
    defaultUnit: "ml",
    idleClass: "border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]",
  },
  {
    type: "breastfeeding",
    shortLabel: "Peito",
    Icon: Droplet,
    defaultUnit: "ml",
    idleClass: "border-[#FDE68A] bg-[#FEFCE8] text-[#B45309]",
  },
  {
    type: "bottle_breast_milk",
    shortLabel: "Leite mat.",
    Icon: Baby,
    defaultUnit: "ml",
    idleClass: "border-[#FBCFE8] bg-[#FDF2F8] text-[#BE185D]",
  },
  {
    type: "fruit",
    shortLabel: "Frutas",
    Icon: Apple,
    defaultUnit: "portions",
    idleClass: "border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]",
  },
  {
    type: "baby_food",
    shortLabel: "Papinha",
    Icon: Utensils,
    defaultUnit: "g",
    idleClass: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]",
  },
  {
    type: "solid",
    shortLabel: "Refeição",
    Icon: UtensilsCrossed,
    defaultUnit: "g",
    idleClass: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]",
  },
  {
    type: "water",
    shortLabel: "Água",
    Icon: GlassWater,
    defaultUnit: "ml",
    idleClass: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]",
  },
  {
    type: "other",
    shortLabel: "Outros",
    Icon: Sparkles,
    defaultUnit: "portions",
    idleClass: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
  },
];

const UNIT_STEP: Record<FeedingUnit, { step: number; initial: number }> = {
  ml: { step: 10, initial: 120 },
  g: { step: 10, initial: 60 },
  oz: { step: 1, initial: 4 },
  portions: { step: 1, initial: 1 },
};

const ACCEPTANCE_CARDS: Array<{
  value: FeedingAcceptance;
  Icon: LucideIcon;
  activeClass: string;
  idleClass: string;
  iconColorClass: string;
}> = [
  {
    value: "good",
    Icon: Smile,
    activeClass: "border-[#10B981] bg-[#ECFDF5] text-[#065F46] ring-2 ring-[#10B981]/20",
    idleClass: "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#A7F3D0]",
    iconColorClass: "text-[#10B981]",
  },
  {
    value: "partial",
    Icon: Meh,
    activeClass: "border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] ring-2 ring-[#F59E0B]/20",
    idleClass: "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#FDE68A]",
    iconColorClass: "text-[#F59E0B]",
  },
  {
    value: "refused",
    Icon: Frown,
    activeClass: "border-[#FB7185] bg-[#FFF1F2] text-[#9F1239] ring-2 ring-[#FB7185]/20",
    idleClass: "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#FECDD3]",
    iconColorClass: "text-[#FB7185]",
  },
];

interface FeedingFormSectionProps {
  feedingType: FeedingType;
  feedingAmount: string;
  feedingUnit: FeedingUnit;
  breastSide: BreastSide;
  leftMin: string;
  rightMin: string;
  acceptance: FeedingAcceptance;
  foodDescription: string;
  onFeedingTypeChange: (type: FeedingType) => void;
  onFeedingAmountChange: (amount: string) => void;
  onFeedingUnitChange: (unit: FeedingUnit) => void;
  onBreastSideChange: (side: BreastSide) => void;
  onLeftMinChange: (val: string) => void;
  onRightMinChange: (val: string) => void;
  onAcceptanceChange: (val: FeedingAcceptance) => void;
  onFoodDescriptionChange: (val: string) => void;
}

/**
 * Tela 09 — Alimentação (Colorido Premium).
 * Cartões visuais de tipo, stepper de quantidade sem misturar unidades, lados de amamentação e aceitação visual.
 */
export function FeedingFormSection({
  feedingType,
  feedingAmount,
  feedingUnit,
  breastSide,
  leftMin,
  rightMin,
  acceptance,
  foodDescription,
  onFeedingTypeChange,
  onFeedingAmountChange,
  onFeedingUnitChange,
  onBreastSideChange,
  onLeftMinChange,
  onRightMinChange,
  onAcceptanceChange,
  onFoodDescriptionChange,
}: FeedingFormSectionProps) {
  function handleSelectType(card: FeedingTypeCardMeta) {
    onFeedingTypeChange(card.type);
    if (!feedingAmount.trim()) {
      onFeedingUnitChange(card.defaultUnit);
    }
  }

  function stepAmount(direction: -1 | 1) {
    const { step, initial } = UNIT_STEP[feedingUnit];
    const current = Number(feedingAmount);
    if (!feedingAmount.trim() || Number.isNaN(current)) {
      if (direction === 1) {
        onFeedingAmountChange(String(initial));
      }
      return;
    }
    const next = Math.max(0, current + direction * step);
    onFeedingAmountChange(next === 0 ? "" : String(next));
  }

  function stepMinutes(currentStr: string, delta: number, setter: (v: string) => void) {
    const current = Number(currentStr);
    if (!currentStr.trim() || Number.isNaN(current)) {
      if (delta > 0) setter(String(delta));
      return;
    }
    const next = Math.max(0, Math.min(180, current + delta));
    setter(next === 0 ? "" : String(next));
  }

  return (
    <div className="space-y-4">
      {/* Grade visual de tipos de alimentação */}
      <div>
        <span className="block text-xs font-bold text-[#172554]">
          Tipo de alimentação
        </span>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {FEEDING_TYPE_CARDS.map((card) => {
            const active = feedingType === card.type;
            const Icon = card.Icon;
            return (
              <button
                key={card.type}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectType(card)}
                className={`flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border px-1.5 py-2 text-center transition ${
                  active
                    ? "border-[#FB7185] bg-[#FB7185] text-white shadow-sm"
                    : `${card.idleClass} hover:opacity-90`
                }`}
              >
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className="line-clamp-1 text-[11px] font-extrabold leading-tight">
                  {card.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Campos adaptativos: Amamentação (Peito) vs Quantidade/Unidade */}
      {feedingType === "breastfeeding" ? (
        <div className="space-y-3 rounded-[20px] border border-[#FECDD3] bg-[#FFF1F2]/60 p-3.5">
          <div>
            <span className="block text-xs font-bold text-[#172554]">
              Lado da amamentação
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(Object.keys(BREAST_SIDE_LABELS_PT_BR) as BreastSide[]).map(
                (side) => {
                  const active = breastSide === side;
                  const shortSide =
                    side === "left"
                      ? "Esquerdo"
                      : side === "right"
                        ? "Direito"
                        : "Ambos";
                  return (
                    <button
                      key={side}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onBreastSideChange(side)}
                      className={`min-h-11 cursor-pointer rounded-xl border px-2 py-2 text-xs font-extrabold transition ${
                        active
                          ? "border-[#FB7185] bg-[#FB7185] text-white"
                          : "border-[#FECDD3] bg-white text-[#9F1239] hover:bg-[#FFF1F2]"
                      }`}
                    >
                      {shortSide}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#FECDD3] bg-white p-2.5">
              <label
                htmlFor="breast-left-min"
                className="block text-center text-[11px] font-bold text-[#64748B]"
              >
                Esquerdo (min)
              </label>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  aria-label="Diminuir minutos lado esquerdo"
                  onClick={() => stepMinutes(leftMin, -5, onLeftMinChange)}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FFF1F2] text-[#E11D48] transition hover:bg-[#FFE4E6]"
                >
                  <Minus aria-hidden="true" className="h-4 w-4" />
                </button>
                <input
                  id="breast-left-min"
                  type="number"
                  min="0"
                  max="180"
                  value={leftMin}
                  onChange={(e) => onLeftMinChange(e.target.value)}
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent text-center text-sm font-extrabold text-[#172554] tabular-nums outline-none"
                />
                <button
                  type="button"
                  aria-label="Aumentar minutos lado esquerdo"
                  onClick={() => stepMinutes(leftMin, 5, onLeftMinChange)}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FFF1F2] text-[#E11D48] transition hover:bg-[#FFE4E6]"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#FECDD3] bg-white p-2.5">
              <label
                htmlFor="breast-right-min"
                className="block text-center text-[11px] font-bold text-[#64748B]"
              >
                Direito (min)
              </label>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  aria-label="Diminuir minutos lado direito"
                  onClick={() => stepMinutes(rightMin, -5, onRightMinChange)}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FFF1F2] text-[#E11D48] transition hover:bg-[#FFE4E6]"
                >
                  <Minus aria-hidden="true" className="h-4 w-4" />
                </button>
                <input
                  id="breast-right-min"
                  type="number"
                  min="0"
                  max="180"
                  value={rightMin}
                  onChange={(e) => onRightMinChange(e.target.value)}
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent text-center text-sm font-extrabold text-[#172554] tabular-nums outline-none"
                />
                <button
                  type="button"
                  aria-label="Aumentar minutos lado direito"
                  onClick={() => stepMinutes(rightMin, 5, onRightMinChange)}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FFF1F2] text-[#E11D48] transition hover:bg-[#FFE4E6]"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Stepper visual de quantidade + seletor de unidade separada */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="feeding-amount-input"
                className="text-xs font-bold text-[#172554]"
              >
                Quantidade (opcional)
              </label>
              <span className="text-[11px] font-medium text-[#64748B]">
                Unidades nunca são somadas entre si
              </span>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-2">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                onClick={() => stepAmount(-1)}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#EDE9FE] text-[#7C3AED] transition hover:bg-[#DDD6FE]"
              >
                <Minus aria-hidden="true" className="h-5 w-5" />
              </button>

              <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
                <input
                  id="feeding-amount-input"
                  type="number"
                  step="any"
                  min="0"
                  value={feedingAmount}
                  onChange={(e) => onFeedingAmountChange(e.target.value)}
                  placeholder={String(UNIT_STEP[feedingUnit].initial)}
                  className="w-24 bg-transparent text-center text-xl font-extrabold text-[#172554] tabular-nums outline-none placeholder:text-[#CBD5E1]"
                />
                <span className="text-sm font-extrabold text-[#7C3AED]">
                  {FEEDING_UNIT_LABELS_PT_BR[feedingUnit]}
                </span>
              </div>

              <button
                type="button"
                aria-label="Aumentar quantidade"
                onClick={() => stepAmount(1)}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#EDE9FE] text-[#7C3AED] transition hover:bg-[#DDD6FE]"
              >
                <Plus aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {(Object.keys(FEEDING_UNIT_LABELS_PT_BR) as FeedingUnit[]).map(
                (unit) => {
                  const active = feedingUnit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onFeedingUnitChange(unit)}
                      className={`min-h-9 cursor-pointer rounded-xl border text-xs font-bold transition ${
                        active
                          ? "border-[#7C3AED] bg-[#F3EEFF] text-[#7C3AED]"
                          : "border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#C4B5FD]"
                      }`}
                    >
                      {FEEDING_UNIT_LABELS_PT_BR[unit]}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="feeding-food-desc"
              className="block text-xs font-bold text-[#172554]"
            >
              Descrição do alimento (opcional)
            </label>
            <input
              id="feeding-food-desc"
              type="text"
              value={foodDescription}
              onChange={(e) => onFoodDescriptionChange(e.target.value)}
              placeholder="Ex.: Banana amassada, papinha de abóbora, fórmula..."
              className={`mt-1.5 ${FORM_INPUT_CLASS}`}
            />
          </div>
        </div>
      )}

      {/* Aceitação visual (Boa / Parcial / Recusou) */}
      <div>
        <span className="block text-xs font-bold text-[#172554]">
          Aceitação
        </span>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {ACCEPTANCE_CARDS.map((card) => {
            const active = acceptance === card.value;
            const Icon = card.Icon;
            return (
              <button
                key={card.value}
                type="button"
                aria-pressed={active}
                onClick={() => onAcceptanceChange(card.value)}
                className={`flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-extrabold transition ${
                  active ? card.activeClass : card.idleClass
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-5 w-5 ${active ? card.iconColorClass : "text-[#94A3B8]"}`}
                />
                <span>{FEEDING_ACCEPTANCE_LABELS_PT_BR[card.value]}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
