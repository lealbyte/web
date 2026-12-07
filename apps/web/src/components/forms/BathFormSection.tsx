"use client";

import {
  Bath,
  Droplets,
  Sparkles,
  Waves,
  type LucideIcon,
} from "lucide-react";

interface BathCardMeta {
  value: string;
  label: string;
  hint: string;
  Icon: LucideIcon;
}

const BATH_CARDS: BathCardMeta[] = [
  {
    value: "banheira",
    label: "Banheira",
    hint: "Banho tradicional",
    Icon: Bath,
  },
  {
    value: "chuveiro",
    label: "Chuveiro",
    hint: "No colo ou em pé",
    Icon: Droplets,
  },
  {
    value: "ofuro",
    label: "Ofurô / relaxante",
    hint: "Banho de imersão",
    Icon: Waves,
  },
  {
    value: "outro",
    label: "Outro",
    hint: "Higiene ou limpeza",
    Icon: Sparkles,
  },
];

interface BathFormSectionProps {
  bathSubtype: string;
  onBathSubtypeChange: (value: string) => void;
}

/**
 * Tela 11 — Banho (Colorido Premium).
 * Ação rápida com 4 cartões grandes em azul-turquesa e formulário curto.
 */
export function BathFormSection({
  bathSubtype,
  onBathSubtypeChange,
}: BathFormSectionProps) {
  return (
    <div>
      <span className="block text-xs font-bold text-[#172554]">
        Tipo de banho
      </span>
      <div className="mt-2 grid grid-cols-2 gap-2.5">
        {BATH_CARDS.map((card) => {
          const active = bathSubtype === card.value;
          const Icon = card.Icon;
          return (
            <button
              key={card.value}
              type="button"
              aria-pressed={active}
              onClick={() => onBathSubtypeChange(card.value)}
              className={`flex min-h-[82px] cursor-pointer flex-col items-start justify-between gap-2 rounded-[20px] border p-3.5 text-left transition ${
                active
                  ? "border-[#0891B2] bg-[#ECFEFF] text-[#155E75] ring-2 ring-[#06B6D4]/25"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A5F3FC]"
              }`}
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  active
                    ? "bg-[#0891B2] text-white"
                    : "bg-[#CFFAFE] text-[#0891B2]"
                }`}
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <span className="block text-xs font-extrabold leading-tight">
                  {card.label}
                </span>
                <span className="mt-0.5 block text-[11px] opacity-75">
                  {card.hint}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
