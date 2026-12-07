import { Loader2 } from "lucide-react";

interface LoadingStateProps {
  label?: string;
  rows?: number;
}

export function LoadingState({
  label = "Carregando informações da rotina...",
  rows = 3,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-3 rounded-[20px] border border-[#E2E8F0] bg-white p-5"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-[#7C3AED]" />
        <span>{label}</span>
      </div>
      <div className="space-y-2.5" aria-hidden="true">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-14 animate-pulse rounded-2xl bg-[#F1F5F9]"
          />
        ))}
      </div>
    </div>
  );
}
