"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

interface UnsavedChangesBannerProps {
  onContinue: () => void;
  onDiscard: () => void;
  className?: string;
}

/**
 * Aviso explícito e acessível exibido antes de descartar alterações não salvas.
 */
export function UnsavedChangesBanner({
  onContinue,
  onDiscard,
  className = "",
}: UnsavedChangesBannerProps) {
  return (
    <div
      role="alertdialog"
      aria-label="Confirmar descarte de alterações"
      className={`space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 ${className}`.trim()}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
        />
        <div>
          <p className="font-extrabold">
            Você tem alterações não salvas. Deseja descartar?
          </p>
          <p className="mt-0.5 text-[11px] text-amber-900">
            Se fechar agora, as modificações digitadas neste formulário serão
            perdidas e o registro original permanecerá intacto.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onContinue}
          className="min-h-9 cursor-pointer rounded-xl bg-white px-3 py-1.5 font-bold text-[#172554] ring-1 ring-amber-300 hover:bg-amber-100/50"
        >
          Continuar editando
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="min-h-9 cursor-pointer rounded-xl bg-red-700 px-3 py-1.5 font-bold text-white hover:bg-red-800"
        >
          Descartar alterações
        </button>
      </div>
    </div>
  );
}

interface ConcurrentEditBannerProps {
  message: string;
  reloading: boolean;
  onReload: () => void;
  onCloseWithoutOverwrite: () => void;
  className?: string;
}

/**
 * Alerta exibido quando o registro foi modificado por outro responsável no servidor
 * enquanto o formulário de edição estava aberto (lock otimista).
 */
export function ConcurrentEditBanner({
  message,
  reloading,
  onReload,
  onCloseWithoutOverwrite,
  className = "",
}: ConcurrentEditBannerProps) {
  return (
    <div
      role="alert"
      className={`space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 ${className}`.trim()}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
        />
        <div>
          <p className="font-extrabold">Edição simultânea detectada</p>
          <p className="mt-0.5 leading-relaxed">{message}</p>
          <p className="mt-1 text-[11px] text-amber-900">
            Suas alterações digitadas ainda estão preservadas abaixo para que
            você possa conferir antes de recarregar.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={reloading}
          onClick={onReload}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3 py-1.5 font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-60"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${reloading ? "animate-spin" : ""}`}
          />
          <span>
            {reloading ? "Recarregando..." : "Recarregar versão atual"}
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseWithoutOverwrite}
          className="min-h-9 cursor-pointer rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-bold text-[#172554] hover:bg-amber-100/50"
        >
          Fechar sem sobrescrever
        </button>
      </div>
    </div>
  );
}
