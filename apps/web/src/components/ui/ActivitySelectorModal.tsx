"use client";

import { Moon, X } from "lucide-react";
import type { EventType } from "@babycare/types";
import { ActivityQuickAction } from "@/components/ui/ActivityQuickAction";

interface ActivitySelectorModalProps {
  babyName: string;
  categories: EventType[];
  activeSleepStartedLabel?: string | null;
  onSelect: (category: EventType) => void;
  onClose: () => void;
}

const CATEGORY_HINTS: Record<EventType, string> = {
  sleep: "Iniciar ou manual",
  feeding: "Peito, mamadeira, sólidos",
  diaper: "Xixi, cocô ou troca",
  bath: "Registro rápido",
  medication: "Conforme orientação",
  activity: "Passeio ou brincadeira",
  health_note: "Temp., humor, obs.",
};

/**
 * Tela 07 — Seletor "O que vai registrar?" (Colorido Premium).
 * Filtra categorias conforme permissões reais do usuário e destaca sono em andamento.
 */
export function ActivitySelectorModal({
  babyName,
  categories,
  activeSleepStartedLabel,
  onSelect,
  onClose,
}: ActivitySelectorModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="O que vai registrar?"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172554]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[#172554]">
              O que vai registrar?
            </h2>
            <p className="text-xs font-medium text-[#64748B]">
              Para <strong className="text-[#7C3AED]">{babyName}</strong> · um
              toque abre o formulário
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar seletor de atividade"
            onClick={onClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172554]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {activeSleepStartedLabel && categories.includes("sleep") && (
          <button
            type="button"
            onClick={() => onSelect("sleep")}
            className="mt-4 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] px-4 py-3 text-left text-white shadow-xs transition hover:opacity-95"
          >
            <span className="flex items-center gap-2.5">
              <Moon aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>
                <span className="block text-xs font-extrabold">
                  Sono em andamento desde {activeSleepStartedLabel}
                </span>
                <span className="block text-[11px] text-[#DDD6FE]">
                  Toque para registrar o despertar
                </span>
              </span>
            </span>
            <span className="rounded-xl bg-[#FB7185] px-2.5 py-1 text-[11px] font-extrabold text-white">
              Acordou
            </span>
          </button>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {categories.map((cat) => (
            <ActivityQuickAction
              key={cat}
              type={cat}
              subtitle={
                cat === "sleep" && activeSleepStartedLabel
                  ? `Desde ${activeSleepStartedLabel}`
                  : CATEGORY_HINTS[cat]
              }
              size="large"
              onClick={() => onSelect(cat)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
