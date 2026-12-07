import type { EventType } from "@babycare/types";
import { CATEGORY_TOKENS } from "@/design-system/tokens";
import { CategoryIcon } from "@/components/ui/CategoryIcon";

interface ActivityQuickActionProps {
  type: EventType;
  label?: string;
  subtitle?: string;
  onClick: () => void;
  disabled?: boolean;
  size?: "compact" | "large";
}

/**
 * Card colorido de ação rápida (Colorido Premium).
 * Sempre combina cor semântica, ícone Lucide arredondado e rótulo textual.
 * Área de toque >= 48x48 px para uso rápido por pais e babás.
 */
export function ActivityQuickAction({
  type,
  label,
  subtitle,
  onClick,
  disabled = false,
  size = "compact",
}: ActivityQuickActionProps) {
  const token = CATEGORY_TOKENS[type];
  const resolvedLabel = label ?? token.shortLabel;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border text-center transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${
        size === "large" ? "min-h-[108px] p-4" : "min-h-[88px] p-3"
      } ${token.quickCardClass}`}
    >
      <span
        className={`flex items-center justify-center rounded-2xl shadow-2xs transition group-hover:scale-105 ${
          size === "large" ? "h-12 w-12" : "h-11 w-11"
        } ${token.iconBgClass} ${token.iconColorClass}`}
      >
        <CategoryIcon
          type={type}
          className={size === "large" ? "h-6 w-6" : "h-5 w-5"}
        />
      </span>
      <span className="text-xs font-bold leading-tight text-[#172554]">
        {resolvedLabel}
      </span>
      {subtitle && (
        <span className="text-[11px] leading-tight text-[#64748B]">
          {subtitle}
        </span>
      )}
    </button>
  );
}
