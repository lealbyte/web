"use client";

import { CheckCircle2, CloudOff, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { RealtimeStatus } from "@/hooks/useFamilyRealtime";

interface SyncStatusProps {
  realtimeStatus: RealtimeStatus;
  pendingCount?: number;
  compact?: boolean;
}

/**
 * Indicador acessível de sincronização e conectividade.
 * Nunca depende apenas de cor: combina ícone Lucide, cor e texto legível.
 */
export function SyncStatus({
  realtimeStatus,
  pendingCount = 0,
  compact = false,
}: SyncStatusProps) {
  const [browserOnline, setBrowserOnline] = useState(true);

  useEffect(() => {
    setBrowserOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (!browserOnline || realtimeStatus === "offline") {
    return (
      <span
        role="status"
        title="Sem conexão em tempo real no momento"
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
      >
        <CloudOff aria-hidden="true" className="h-3.5 w-3.5 text-slate-500" />
        <span>{!browserOnline ? "Sem internet" : "Offline"}</span>
      </span>
    );
  }

  if (pendingCount > 0) {
    return (
      <span
        role="status"
        title="Sincronizando registros pendentes"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-[#FEFCE8] px-2.5 py-1 text-[11px] font-semibold text-amber-900"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-amber-600" />
        <span>Aguardando sincronização ({pendingCount})</span>
      </span>
    );
  }

  if (realtimeStatus === "connecting") {
    return (
      <span
        role="status"
        title="Conectando sincronização em tempo real"
        className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F3EEFF] px-2.5 py-1 text-[11px] font-semibold text-[#5B21B6]"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-[#7C3AED]" />
        <span>Conectando</span>
      </span>
    );
  }

  return (
    <span
      role="status"
      title="Sincronização em tempo real ativa com a família"
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-emerald-900"
    >
      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-[#10B981]" />
      <span>{compact ? "Ao vivo" : "Sincronizado"}</span>
    </span>
  );
}
