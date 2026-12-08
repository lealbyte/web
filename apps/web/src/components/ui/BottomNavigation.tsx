"use client";

import {
  BookOpen,
  Ellipsis,
  HeartPulse,
  House,
  Plus,
} from "lucide-react";

export type PrimaryNavTab = "home" | "timeline" | "health" | "reports" | "more";

interface BottomNavigationProps {
  activeTab: PrimaryNavTab;
  canRegister: boolean;
  onSelectTab: (tab: PrimaryNavTab) => void;
  onOpenRegister: () => void;
  hidden?: boolean;
}

/**
 * Navegação inferior fixa com 5 posições equilibradas (Colorido Premium):
 * 1. Início (House)
 * 2. Diário (BookOpen)
 * 3. Registrar (Plus — botão central destacado que não sobrepõe conteúdo)
 * 4. Saúde (HeartPulse — Médicos, Consultas, Crescimento e Vacinas)
 * 5. Mais (Ellipsis — Relatórios, Bebês, Família e Configurações)
 */
export function BottomNavigation({
  activeTab,
  canRegister,
  onSelectTab,
  onOpenRegister,
  hidden = false,
}: BottomNavigationProps) {
  if (hidden) return null;

  const sideBtnClass = (active: boolean) =>
    `flex min-h-12 min-w-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[11px] font-bold transition ${
      active
        ? "bg-[#F3EEFF] text-[#7C3AED]"
        : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172554]"
    }`;

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E2E8F0] bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_20px_-4px_rgba(23,37,84,0.08)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-center gap-1">
        <button
          type="button"
          aria-current={activeTab === "home" ? "page" : undefined}
          onClick={() => onSelectTab("home")}
          className={sideBtnClass(activeTab === "home")}
        >
          <House
            aria-hidden="true"
            className="h-5 w-5"
            strokeWidth={activeTab === "home" ? 2.4 : 2}
          />
          <span>Início</span>
        </button>

        <button
          type="button"
          aria-current={activeTab === "timeline" ? "page" : undefined}
          onClick={() => onSelectTab("timeline")}
          className={sideBtnClass(activeTab === "timeline")}
        >
          <BookOpen
            aria-hidden="true"
            className="h-5 w-5"
            strokeWidth={activeTab === "timeline" ? 2.4 : 2}
          />
          <span>Diário</span>
        </button>

        {/* Posição central destacada: Registrar */}
        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            disabled={!canRegister}
            onClick={onOpenRegister}
            aria-label="Registrar atividade"
            className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#7C3AED] text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.5)] transition hover:bg-[#6D28D9] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:shadow-none"
          >
            <Plus aria-hidden="true" className="h-6 w-6" strokeWidth={2.6} />
          </button>
          <span
            className={`mt-0.5 text-[10px] font-bold ${
              canRegister ? "text-[#7C3AED]" : "text-[#94A3B8]"
            }`}
          >
            Registrar
          </span>
        </div>

        <button
          type="button"
          aria-current={activeTab === "health" ? "page" : undefined}
          onClick={() => onSelectTab("health")}
          className={sideBtnClass(activeTab === "health")}
        >
          <HeartPulse
            aria-hidden="true"
            className="h-5 w-5"
            strokeWidth={activeTab === "health" ? 2.4 : 2}
          />
          <span>Saúde</span>
        </button>

        <button
          type="button"
          aria-current={
            activeTab === "more" || activeTab === "reports" ? "page" : undefined
          }
          onClick={() => onSelectTab("more")}
          className={sideBtnClass(
            activeTab === "more" || activeTab === "reports",
          )}
        >
          <Ellipsis
            aria-hidden="true"
            className="h-5 w-5"
            strokeWidth={activeTab === "more" ? 2.4 : 2}
          />
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}
