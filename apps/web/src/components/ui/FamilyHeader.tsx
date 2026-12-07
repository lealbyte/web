"use client";

import { Bell, LogOut } from "lucide-react";
import type { BabyRecord } from "@babycare/types";
import { formatBabyAgePtBr, getInitials } from "@babycare/domain";
import type { RealtimeStatus } from "@/hooks/useFamilyRealtime";
import { SyncStatus } from "@/components/ui/SyncStatus";

interface FamilyOption {
  id: string;
  name: string;
}

interface FamilyHeaderProps {
  families: FamilyOption[];
  activeFamilyId: string | null;
  roleBadgeLabel: string | null;
  selectedBaby: BabyRecord | null;
  timeZone: string;
  userDisplayName: string;
  realtimeStatus: RealtimeStatus;
  unreadNotificationsCount: number;
  onSwitchFamily: (familyId: string) => void;
  onOpenNotifications: () => void;
  onSignOut: () => void;
}

/**
 * Cabeçalho global Colorido Premium:
 * Compacto no mobile (linha 1 marca + ações; linha 2 família + papel + status)
 * mantendo família ativa e bebê selecionado sempre claros.
 */
export function FamilyHeader({
  families,
  activeFamilyId,
  roleBadgeLabel,
  selectedBaby,
  timeZone,
  userDisplayName,
  realtimeStatus,
  unreadNotificationsCount,
  onSwitchFamily,
  onOpenNotifications,
  onSignOut,
}: FamilyHeaderProps) {
  return (
    <header className="rounded-[22px] border border-[#E2E8F0] bg-white px-4 py-3.5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:px-5">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        {/* Linha 1 no mobile: Marca + Ações (Sino e Sair) */}
        <div className="flex items-center justify-between gap-2 lg:order-2">
          <span className="inline-flex items-center gap-1.5 text-base font-extrabold tracking-tight text-[#7C3AED] lg:hidden">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full bg-[#FB7185]"
            />
            BabyCare
          </span>

          <div className="flex items-center gap-2">
            {activeFamilyId && (
              <button
                type="button"
                aria-label={
                  unreadNotificationsCount > 0
                    ? `Notificações (${unreadNotificationsCount} não lidas)`
                    : "Notificações"
                }
                onClick={onOpenNotifications}
                className="relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-bold text-[#172554] transition hover:border-[#A78BFA] hover:bg-[#F3EEFF]"
              >
                <Bell aria-hidden="true" className="h-4 w-4 text-[#7C3AED]" />
                <span className="hidden sm:inline">Alertas</span>
                {unreadNotificationsCount > 0 && (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#FB7185] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    {unreadNotificationsCount > 99
                      ? "99+"
                      : unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            <span className="hidden text-xs font-medium text-[#64748B] xl:inline">
              {userDisplayName}
            </span>

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sair da conta"
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#172554] transition hover:bg-[#F8FAFC]"
            >
              <LogOut aria-hidden="true" className="h-4 w-4 text-[#64748B]" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Linha 2 no mobile (esquerda no desktop): Família + Papel + SyncStatus */}
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:order-1">
          {families.length > 0 ? (
            <>
              <select
                id="family-switcher"
                aria-label="Família selecionada"
                value={activeFamilyId ?? ""}
                onChange={(e) => onSwitchFamily(e.target.value)}
                className="min-h-10 cursor-pointer rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#172554] transition hover:border-[#A78BFA] focus:border-[#7C3AED] focus:outline-none"
              >
                {families.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.name}
                  </option>
                ))}
              </select>

              {roleBadgeLabel && (
                <span className="rounded-full bg-[#F3EEFF] px-2.5 py-1 text-[11px] font-bold text-[#6D28D9]">
                  {roleBadgeLabel}
                </span>
              )}

              <SyncStatus realtimeStatus={realtimeStatus} compact />
            </>
          ) : (
            <span className="text-xs font-medium text-[#64748B]">
              Sem família ativa
            </span>
          )}
        </div>
      </div>

      {/* Faixa compacta de contexto do bebê selecionado */}
      {selectedBaby && (
        <div className="mt-2.5 flex items-center gap-2.5 border-t border-[#F1F5F9] pt-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#DDD6FE] bg-[#F3EEFF] text-[10px] font-extrabold text-[#7C3AED]">
            {selectedBaby.avatar_signed_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={selectedBaby.avatar_signed_url}
                alt={`Foto de ${selectedBaby.name}`}
                className="h-full w-full object-cover"
              />
            ) : (
              getInitials(selectedBaby.name)
            )}
          </div>
          <p className="min-w-0 flex-1 truncate text-xs font-bold text-[#172554]">
            Bebê ativo:{" "}
            <span className="text-[#7C3AED]">
              {selectedBaby.nickname
                ? `${selectedBaby.name} (${selectedBaby.nickname})`
                : selectedBaby.name}
            </span>
            {selectedBaby.birth_date && (
              <span className="font-medium text-[#64748B]">
                {" "}
                ·{" "}
                {formatBabyAgePtBr(
                  selectedBaby.birth_date,
                  new Date(),
                  timeZone,
                )}
              </span>
            )}
          </p>
        </div>
      )}
    </header>
  );
}
