"use client";

import type { BabyRecord } from "@babycare/types";
import { getInitials } from "@babycare/domain";

interface BabySwitcherProps {
  babies: BabyRecord[];
  selectedBabyId: string | null;
  onSelectBaby: (babyId: string) => void;
}

/**
 * Seletor rápido de bebês autorizados com avatar circular e alto contraste.
 */
export function BabySwitcher({
  babies,
  selectedBabyId,
  onSelectBaby,
}: BabySwitcherProps) {
  if (babies.length <= 1) return null;

  return (
    <div
      role="group"
      aria-label="Alternar bebê selecionado"
      className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5"
    >
      {babies.map((baby) => {
        const active = baby.id === selectedBabyId;
        return (
          <button
            key={baby.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelectBaby(baby.id)}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              active
                ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                : "border-[#E2E8F0] bg-white text-[#172554] hover:border-[#A78BFA] hover:bg-[#F3EEFF]"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-extrabold ${
                active
                  ? "bg-white/20 text-white"
                  : "bg-[#F3EEFF] text-[#7C3AED]"
              }`}
            >
              {baby.avatar_signed_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={baby.avatar_signed_url}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(baby.name)
              )}
            </span>
            <span>{baby.nickname || baby.name}</span>
          </button>
        );
      })}
    </div>
  );
}
