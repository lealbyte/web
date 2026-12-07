"use client";

import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  Info,
  Moon,
} from "lucide-react";
import { useState } from "react";
import type { TimelineEventRecord } from "@babycare/types";
import {
  buildShiftHandoffSummary,
  formatShiftHandoffText,
} from "@babycare/domain";

interface ShiftHandoffCardProps {
  babyName: string;
  dateKey: string;
  timeZone: string;
  events: TimelineEventRecord[];
  defaultExpanded?: boolean;
  onFeedback: (type: "success" | "error", text: string) => void;
}

/**
 * Tela 24 — Passagem de turno (Colorido Premium).
 * Compila os registros reais do período para conferência rápida entre babá e pais,
 * deixando explícito que o resumo não substitui a conferência humana.
 */
export function ShiftHandoffCard({
  babyName,
  dateKey,
  timeZone,
  events,
  defaultExpanded = false,
  onFeedback,
}: ShiftHandoffCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);

  const summary = buildShiftHandoffSummary({
    babyName,
    dateKey,
    timeZone,
    events,
  });

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formatShiftHandoffText(summary));
      setCopied(true);
      onFeedback("success", "Resumo de passagem de turno copiado!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onFeedback(
        "error",
        "Não foi possível copiar automaticamente neste navegador.",
      );
    }
  }

  return (
    <section className="rounded-[24px] border border-[#DDD6FE] bg-[#FAF8FF] p-4 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#7C3AED]">
            <ClipboardList aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold text-[#172554]">
              Passagem de turno · {summary.formattedDateBr}
            </h3>
            <p className="text-xs text-[#64748B]">
              {summary.totalEvents === 0
                ? `Sem registros para ${babyName} nesta data.`
                : `${summary.totalEvents} registro(s) compilados para troca rápida entre responsáveis.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary.totalEvents > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#6D28D9]"
            >
              {copied ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              <span>{copied ? "Copiado!" : "Copiar resumo"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-[#DDD6FE] bg-white px-3.5 py-2 text-xs font-bold text-[#6D28D9] transition hover:bg-[#F3EEFF]"
          >
            <span>{expanded ? "Ocultar resumo" : "Ver resumo"}</span>
            {expanded ? (
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 space-y-3 border-t border-[#EDE9FE] pt-4 text-xs text-[#172554]">
          {summary.activeSleepSummary && (
            <div className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] px-3.5 py-2.5 font-bold text-white">
              <Moon aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{summary.activeSleepSummary}</span>
            </div>
          )}

          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#DDD6FE] bg-white p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-[#7C3AED]">
                Sono concluído
              </dt>
              <dd className="mt-1 text-sm font-extrabold text-[#172554]">
                {summary.completedSleepLabel}{" "}
                <span className="text-xs font-semibold text-[#64748B]">
                  ({summary.completedSleepCount})
                </span>
              </dd>
            </div>
            <div className="rounded-2xl border border-[#FECDD3] bg-white p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-[#E11D48]">
                Alimentação
              </dt>
              <dd className="mt-1 text-sm font-extrabold text-[#172554]">
                {summary.feedingCount} reg.
                {summary.feedingTotalsLabel
                  ? ` · ${summary.feedingTotalsLabel}`
                  : ""}
              </dd>
              {summary.lastFeedingLabel && (
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Última: {summary.lastFeedingLabel}
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-[#BAE6FD] bg-white p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-[#0284C7]">
                Fraldas e banho
              </dt>
              <dd className="mt-1 text-sm font-extrabold text-[#172554]">
                {summary.diaperCount} troca(s)
                {summary.bathCount > 0 ? ` · ${summary.bathCount} banho(s)` : ""}
              </dd>
              {summary.lastDiaperLabel && (
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Última: {summary.lastDiaperLabel}
                </p>
              )}
            </div>
          </dl>

          {summary.medications.length > 0 && (
            <div className="rounded-2xl border border-[#F5D0FE] bg-[#FDF4FF] p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#A21CAF]">
                Medicamentos registrados
              </p>
              <ul className="mt-1 space-y-0.5 text-[#701A75]">
                {summary.medications.map((m, idx) => (
                  <li key={idx}>• {m}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.recentNotes.length > 0 && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#64748B]">
                Observações do turno
              </p>
              <ul className="mt-1 space-y-0.5 text-[#475569]">
                {summary.recentNotes.map((note, idx) => (
                  <li key={idx}>• {note}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.contributors.length > 0 && (
            <p className="text-[11px] text-[#64748B]">
              <strong className="text-[#172554]">Participantes no dia:</strong>{" "}
              {summary.contributors.join(", ")}
            </p>
          )}

          <div className="flex items-start gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] text-[#64748B]">
            <Info
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7C3AED]"
            />
            <span>
              Este resumo é compilado automaticamente dos registros lançados e{" "}
              <strong className="text-[#172554]">
                não substitui a conferência humana
              </strong>{" "}
              na troca de turno.
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
