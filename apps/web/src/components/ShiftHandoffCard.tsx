"use client";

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
  onFeedback: (type: "success" | "error", text: string) => void;
}

export function ShiftHandoffCard({
  babyName,
  dateKey,
  timeZone,
  events,
  onFeedback,
}: ShiftHandoffCardProps) {
  const [expanded, setExpanded] = useState(false);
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
    <section className="rounded-3xl border border-[#dcd4c8] bg-[#faf7f2] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#1c2731]">
            📋 Passagem de turno · {summary.formattedDateBr}
          </h3>
          <p className="text-xs text-[#5a6772]">
            {summary.totalEvents === 0
              ? `Sem registros para ${babyName} nesta data.`
              : `${summary.totalEvents} registro(s) resumidos para troca rápida entre responsáveis.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {summary.totalEvents > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              className="cursor-pointer rounded-xl bg-[#2e6f6d] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#235957]"
            >
              {copied ? "Copiado!" : "Copiar resumo"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="cursor-pointer rounded-xl border border-[#dcd4c8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1c2731] hover:bg-[#f5f0e8]"
          >
            {expanded ? "Ocultar detalhes" : "Ver resumo"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3.5 space-y-2.5 border-t border-[#e9e2d8] pt-3.5 text-xs text-[#1c2731]">
          {summary.activeSleepSummary && (
            <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 font-semibold text-indigo-950">
              🌙 {summary.activeSleepSummary}
            </p>
          )}

          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-[#e9e2d8] bg-white p-2.5">
              <dt className="text-[11px] font-semibold text-[#5a6772]">
                Sono concluído
              </dt>
              <dd className="mt-0.5 font-bold">
                {summary.completedSleepLabel} ({summary.completedSleepCount})
              </dd>
            </div>
            <div className="rounded-xl border border-[#e9e2d8] bg-white p-2.5">
              <dt className="text-[11px] font-semibold text-[#5a6772]">
                Alimentação
              </dt>
              <dd className="mt-0.5 font-bold">
                {summary.feedingCount} registro(s)
                {summary.feedingTotalsLabel
                  ? ` · ${summary.feedingTotalsLabel}`
                  : ""}
              </dd>
              {summary.lastFeedingLabel && (
                <p className="mt-0.5 text-[11px] text-[#5a6772]">
                  Última: {summary.lastFeedingLabel}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-[#e9e2d8] bg-white p-2.5">
              <dt className="text-[11px] font-semibold text-[#5a6772]">
                Fraldas e banho
              </dt>
              <dd className="mt-0.5 font-bold">
                {summary.diaperCount} troca(s)
                {summary.bathCount > 0 ? ` · ${summary.bathCount} banho(s)` : ""}
              </dd>
              {summary.lastDiaperLabel && (
                <p className="mt-0.5 text-[11px] text-[#5a6772]">
                  Última: {summary.lastDiaperLabel}
                </p>
              )}
            </div>
          </dl>

          {summary.medications.length > 0 && (
            <div className="rounded-xl border border-[#e9e2d8] bg-white p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5a6772]">
                Medicamentos registrados
              </p>
              <ul className="mt-1 space-y-0.5">
                {summary.medications.map((m, idx) => (
                  <li key={idx}>• {m}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.recentNotes.length > 0 && (
            <div className="rounded-xl border border-[#e9e2d8] bg-white p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5a6772]">
                Observações do turno
              </p>
              <ul className="mt-1 space-y-0.5 text-[#5a6772]">
                {summary.recentNotes.map((note, idx) => (
                  <li key={idx}>• {note}</li>
                ))}
              </ul>
            </div>
          )}

          {summary.contributors.length > 0 && (
            <p className="text-[11px] text-[#5a6772]">
              <strong>Participantes no dia:</strong>{" "}
              {summary.contributors.join(", ")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
