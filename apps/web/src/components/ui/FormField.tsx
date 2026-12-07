import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  helperText?: string;
  error?: string | null;
  children: ReactNode;
}

/**
 * Wrapper padrão de campo de formulário do Design System Colorido Premium:
 * - Label persistente com alto contraste (#172554)
 * - Mensagem de erro textual acompanhada por ícone acessível
 */
export function FormField({
  id,
  label,
  required = false,
  helperText,
  error,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-[#172554]"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-[#FB7185]">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={`${id}-hint`} className="text-[11px] text-[#64748B]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

export const FORM_INPUT_CLASS =
  "min-h-12 w-full rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#172554] placeholder:text-[#94A3B8] transition focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15 focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B]";
