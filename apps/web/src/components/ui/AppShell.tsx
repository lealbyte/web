"use client";

import {
  BookOpen,
  ChartNoAxesCombined,
  Ellipsis,
  HeartPulse,
  House,
  Plus,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  BottomNavigation,
  type PrimaryNavTab,
} from "@/components/ui/BottomNavigation";
import { BrandIcon } from "@/components/ui/BrandIcon";

interface AppShellProps {
  activeTab: PrimaryNavTab;
  canRegister: boolean;
  onSelectTab: (tab: PrimaryNavTab) => void;
  onOpenRegister: () => void;
  hideBottomNav?: boolean;
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Shell responsivo Colorido Premium (docs/DESIGN-SYSTEM-E-TELAS.md):
 * - Mobile (< lg): barra inferior fixa com 5 itens (Início, Diário, + Registrar, Saúde, Mais).
 * - Tablet (md–lg): largura confortável para grids em 2 colunas + barra inferior fixa.
 * - Desktop (>= lg): barra lateral compacta com os 5 destinos (Início, Diário, Saúde, Relatórios, Mais)
 *   + botão Registrar em destaque e conteúdo centralizado com largura legível.
 */
export function AppShell({
  activeTab,
  canRegister,
  onSelectTab,
  onOpenRegister,
  hideBottomNav = false,
  header,
  children,
  footer,
}: AppShellProps) {
  function handleSelectTab(tab: PrimaryNavTab) {
    const isSameTab = tab === activeTab;
    onSelectTab(tab);

    if (typeof window !== "undefined") {
      const behavior: ScrollBehavior = isSameTab ? "smooth" : "auto";
      window.scrollTo({ top: 0, left: 0, behavior });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior });
      });
    }
  }

  const desktopNavItems: Array<{
    id: PrimaryNavTab;
    label: string;
    description: string;
    icon: ReactNode;
  }> = [
    {
      id: "home",
      label: "Início",
      description: "Resumo e ações",
      icon: <House aria-hidden="true" className="h-5 w-5" />,
    },
    {
      id: "timeline",
      label: "Diário",
      description: "Linha do tempo",
      icon: <BookOpen aria-hidden="true" className="h-5 w-5" />,
    },
    {
      id: "health",
      label: "Saúde",
      description: "Médicos, consultas, crescimento e vacinas",
      icon: <HeartPulse aria-hidden="true" className="h-5 w-5" />,
    },
    {
      id: "reports",
      label: "Relatórios",
      description: "Indicadores",
      icon: <ChartNoAxesCombined aria-hidden="true" className="h-5 w-5" />,
    },
    {
      id: "more",
      label: "Mais",
      description: "Família, bebês e ajustes",
      icon: <Ellipsis aria-hidden="true" className="h-5 w-5" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFDFC] text-[#172554]">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl">
        {/* Navegação lateral compacta no Desktop (>= lg) */}
        <aside
          aria-label="Navegação lateral"
          className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between border-r border-[#E2E8F0] bg-white px-4 py-6 lg:flex"
        >
          <div className="space-y-6">
            <div className="flex items-center gap-2.5 px-2">
              <BrandIcon size={40} priority alt="BabyCare" />
              <div>
                <p className="text-lg font-extrabold leading-none tracking-tight text-[#7C3AED]">
                  BabyCare
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">
                  Rotina compartilhada
                </p>
              </div>
            </div>

            {/* Ação principal destacada: Registrar */}
            <button
              type="button"
              disabled={!canRegister}
              onClick={onOpenRegister}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:shadow-none"
            >
              <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />
              <span>Registrar atividade</span>
            </button>

            <nav aria-label="Destinos principais" className="space-y-1.5">
              {desktopNavItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => handleSelectTab(item.id)}
                    className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition ${
                      active
                        ? "bg-[#F3EEFF] text-[#7C3AED]"
                        : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#172554]"
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold leading-tight">
                        {item.label}
                      </span>
                      <span className="block truncate text-[11px] font-medium text-[#64748B]">
                        {item.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          <p className="rounded-2xl bg-[#F8FAFC] px-3 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
            Dados isolados por família com RLS e fotos privadas conforme LGPD.
          </p>
        </aside>

        {/* Área principal responsiva */}
        <div className="flex min-w-0 flex-1 flex-col justify-between px-4 pb-28 pt-4 sm:px-5 lg:px-8 lg:pb-10 lg:pt-6">
          <div className="mx-auto w-full max-w-4xl space-y-5">
            {header}
            <main className="space-y-5">{children}</main>
          </div>

          {footer && (
            <div className="mx-auto mt-8 w-full max-w-4xl">{footer}</div>
          )}
        </div>
      </div>

      {/* Barra inferior fixa (5 posições) no Mobile e Tablet */}
      <BottomNavigation
        activeTab={activeTab}
        canRegister={canRegister}
        onSelectTab={handleSelectTab}
        onOpenRegister={onOpenRegister}
        hidden={hideBottomNav}
      />
    </div>
  );
}
