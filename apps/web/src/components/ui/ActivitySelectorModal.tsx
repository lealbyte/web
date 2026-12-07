"use client";

import { X } from "lucide-react";
import type { EventType } from "@babycare/types";
import { ActivityQuickAction } from "@/components/ui/ActivityQuickAction";

interface ActivitySelectorModalProps {
  babyName: string;
  categories: EventType[];
  onSelect: (category: EventType) => void;
  onClose: () => void;
}

/**
 * Seletor rápido "O que vai registrar?" disparado pelo botão central + Registrar.
 * Filtra automaticamente categorias conforme as permissões reais do usuário.
 */
export function ActivitySelectorModal({
  babyName,
  categories,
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

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {categories.map((cat) => (
            <ActivityQuickAction
              key={cat}
              type={cat}
              size="large"
              onClick={() => onSelect(cat)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
