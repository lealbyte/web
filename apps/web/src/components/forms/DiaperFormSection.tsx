"use client";

import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Droplets,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  STOOL_CONSISTENCY_OPTIONS_PT_BR,
  type DiaperKind,
} from "@babycare/types";

interface DiaperCardMeta {
  kind: DiaperKind;
  title: string;
  subtitle: string;
  Icon: LucideIcon;
  activeClass: string;
  idleClass: string;
  iconActiveClass: string;
  iconIdleClass: string;
}

const DIAPER_CARDS: DiaperCardMeta[] = [
  {
    kind: "wet",
    title: "Apenas xixi",
    subtitle: "Fralda molhada",
    Icon: Droplets,
    activeClass:
      "border-[#0284C7] bg-[#E0F2FE] text-[#0C4A6E] ring-2 ring-[#38BDF8]/30",
    idleClass:
      "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#BAE6FD]",
    iconActiveClass: "bg-[#0284C7] text-white",
    iconIdleClass: "bg-[#E0F2FE] text-[#0284C7]",
  },
  {
    kind: "dirty",
    title: "Apenas cocô",
    subtitle: "Evacuação registrada",
    Icon: CircleDot,
    activeClass:
      "border-[#D97706] bg-[#FEF3C7] text-[#78350F] ring-2 ring-[#FACC15]/35",
    idleClass:
      "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#FDE68A]",
    iconActiveClass: "bg-[#D97706] text-white",
    iconIdleClass: "bg-[#FEF3C7] text-[#D97706]",
  },
  {
    kind: "both",
    title: "Xixi e cocô",
    subtitle: "Ambos na mesma troca",
    Icon: Sparkles,
    activeClass:
      "border-[#7C3AED] bg-[#F3EEFF] text-[#4C1D95] ring-2 ring-[#7C3AED]/20",
    idleClass:
      "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#DDD6FE]",
    iconActiveClass: "bg-[#7C3AED] text-white",
    iconIdleClass: "bg-[#EDE9FE] text-[#7C3AED]",
  },
  {
    kind: "dry_change",
    title: "Sem ocorrência",
    subtitle: "Troca preventiva / seca",
    Icon: CheckCircle2,
    activeClass:
      "border-[#059669] bg-[#ECFDF5] text-[#065F46] ring-2 ring-[#34D399]/30",
    idleClass:
      "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#A7F3D0]",
    iconActiveClass: "bg-[#059669] text-white",
    iconIdleClass: "bg-[#ECFDF5] text-[#059669]",
  },
];

interface DiaperFormSectionProps {
  diaperKind: DiaperKind;
  stoolConsistency: string;
  rashObserved: boolean;
  onDiaperKindChange: (kind: DiaperKind) => void;
  onStoolConsistencyChange: (val: string) => void;
  onRashObservedChange: (val: boolean) => void;
}

/**
 * Tela 10 — Fralda (Colorido Premium).
 * 4 cartões grandes de 1 toque, consistência informativa em chips e alerta visual de assadura.
 */
export function DiaperFormSection({
  diaperKind,
  stoolConsistency,
  rashObserved,
  onDiaperKindChange,
  onStoolConsistencyChange,
  onRashObservedChange,
}: DiaperFormSectionProps) {
  return (
    <div className="space-y-4">
      <div>
        <span className="block text-xs font-bold text-[#172554]">
          Tipo de ocorrência
        </span>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          {DIAPER_CARDS.map((card) => {
            const active = diaperKind === card.kind;
            const Icon = card.Icon;
            return (
              <button
                key={card.kind}
                type="button"
                aria-pressed={active}
                onClick={() => onDiaperKindChange(card.kind)}
                className={`flex min-h-[84px] cursor-pointer flex-col items-start justify-between gap-2 rounded-[20px] border p-3.5 text-left transition ${
                  active ? card.activeClass : card.idleClass
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    active ? card.iconActiveClass : card.iconIdleClass
                  }`}
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <span className="block text-xs font-extrabold leading-tight">
                    {card.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] opacity-75">
                    {card.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Característica das fezes (opcional, não diagnóstica) */}
      {(diaperKind === "dirty" || diaperKind === "both") && (
        <div className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <span className="block text-xs font-bold text-[#172554]">
            Característica das fezes (opcional)
          </span>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Registro apenas informativo para a rotina familiar, sem avaliação
            médica.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={stoolConsistency === ""}
              onClick={() => onStoolConsistencyChange("")}
              className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs font-bold transition ${
                stoolConsistency === ""
                  ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                  : "border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#C4B5FD]"
              }`}
            >
              Não informar
            </button>
            {STOOL_CONSISTENCY_OPTIONS_PT_BR.map((opt) => {
              const active = stoolConsistency === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onStoolConsistencyChange(opt.value)}
                  className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs font-bold transition ${
                    active
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                      : "border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#C4B5FD]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Alerta visual acessível de assadura */}
      <label
        className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition ${
          rashObserved
            ? "border-[#FB7185] bg-[#FFF1F2] text-[#9F1239]"
            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#FECDD3]"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <AlertCircle
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 ${
              rashObserved ? "text-[#E11D48]" : "text-[#94A3B8]"
            }`}
          />
          <span className="text-xs font-bold">
            Assadura / vermelhidão observada
          </span>
        </span>
        <input
          type="checkbox"
          checked={rashObserved}
          onChange={(e) => onRashObservedChange(e.target.checked)}
          className="h-4 w-4 accent-[#FB7185]"
        />
      </label>
    </div>
  );
}
