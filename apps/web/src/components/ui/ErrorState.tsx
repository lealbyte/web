import { AlertCircle, ShieldAlert } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message: string;
  variant?: "error" | "denied";
  actionLabel?: string;
  onAction?: () => void;
}

export function ErrorState({
  title,
  message,
  variant = "error",
  actionLabel,
  onAction,
}: ErrorStateProps) {
  const isDenied = variant === "denied";
  const resolvedTitle =
    title ?? (isDenied ? "Acesso não autorizado" : "Algo não saiu como esperado");

  return (
    <div
      role="alert"
      className="rounded-[20px] border border-red-200 bg-[#FEF2F2] p-5 text-left"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-700">
          {isDenied ? (
            <ShieldAlert aria-hidden="true" className="h-5 w-5" />
          ) : (
            <AlertCircle aria-hidden="true" className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-red-900">{resolvedTitle}</h3>
          <p className="mt-1 text-xs leading-relaxed text-red-800">{message}</p>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="mt-3 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-800"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
