import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-5 py-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]">
        {icon ?? <Inbox aria-hidden="true" className="h-6 w-6" />}
      </div>
      <h3 className="mt-3 text-sm font-bold text-[#172554]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#64748B]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#6D28D9]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
