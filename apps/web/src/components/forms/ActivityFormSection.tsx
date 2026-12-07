"use client";

import {
  BookOpen,
  Footprints,
  Palette,
  Puzzle,
  Star,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";

interface ActivityCardMeta {
  value: string;
  label: string;
  Icon: LucideIcon;
}

const ACTIVITY_CARDS: ActivityCardMeta[] = [
  { value: "brincadeira", label: "Brincadeiras", Icon: Puzzle },
  { value: "passeio", label: "Passeio", Icon: Footprints },
  { value: "leitura", label: "Leitura", Icon: BookOpen },
  { value: "educativa", label: "Educativa", Icon: Palette },
  { value: "ar_livre", label: "Ar livre", Icon: Sun },
  { value: "visita", label: "Visitas", Icon: Users },
  { value: "outros", label: "Outros", Icon: Star },
];

interface ActivityFormSectionProps {
  activitySubtype: string;
  onActivitySubtypeChange: (value: string) => void;
}

/**
 * Tela 13 — Atividade / Passeio (Colorido Premium).
 * Cartões visuais em amarelo/laranja sem preenchimento excessivo.
 */
export function ActivityFormSection({
  activitySubtype,
  onActivitySubtypeChange,
}: ActivityFormSectionProps) {
  return (
    <div>
      <span className="block text-xs font-bold text-[#172554]">
        Tipo de atividade ou passeio
      </span>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {ACTIVITY_CARDS.map((card) => {
          const active = activitySubtype === card.value;
          const Icon = card.Icon;
          return (
            <button
              key={card.value}
              type="button"
              aria-pressed={active}
              onClick={() => onActivitySubtypeChange(card.value)}
              className={`flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-center transition ${
                active
                  ? "border-[#D97706] bg-[#F59E0B] text-white shadow-sm"
                  : "border-[#FDE68A] bg-[#FEFCE8] text-[#92400E] hover:border-[#F59E0B]"
              }`}
            >
              <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className="line-clamp-1 text-[11px] font-extrabold leading-tight">
                {card.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
