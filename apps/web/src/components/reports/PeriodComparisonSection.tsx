"use client";

import { ArrowDownRight, ArrowUpRight, GitCompareArrows, Minus } from "lucide-react";
import type { MetricDelta, PeriodComparisonSummary } from "@babycare/domain";

interface PeriodComparisonSectionProps {
  comparison: PeriodComparisonSummary;
}

function fmt(n: number, decimals = 1): string {
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function DeltaBadge({
  delta,
  unit = "",
  decimals = 1,
}: {
  delta: MetricDelta;
  unit?: string;
  decimals?: number;
}) {
  if (delta.absoluteDelta === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-bold text-[#475569]">
        <Minus className="h-3 w-3" />
        <span>Sem variação</span>
      </span>
    );
  }
  const positive = delta.absoluteDelta > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
        positive
          ? "bg-[#F3EEFF] text-[#6D28D9]"
          : "bg-[#FFF1F2] text-[#BE123C]"
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3 w-3" />
      ) : (
        <ArrowDownRight className="h-3 w-3" />
      )}
      <span>
        {positive ? "+" : ""}
        {fmt(delta.absoluteDelta, decimals)}
        {unit}
        {delta.percentDelta !== null
          ? ` (${positive ? "+" : ""}${fmt(delta.percentDelta, 1)}%)`
          : ""}
      </span>
    </span>
  );
}

/**
 * Fase 5 — Comparativo entre períodos equivalentes (mesma quantidade de dias-calendário e mesmas categorias).
 */
export function PeriodComparisonSection({
  comparison,
}: PeriodComparisonSectionProps) {
  return (
    <section className="space-y-4 rounded-[24px] border border-[#DDD6FE] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]"
          >
            <GitCompareArrows className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#172554]">
              Comparativo de períodos equivalentes
            </h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              Atual: <strong>{comparison.currentRangeLabel}</strong> vs
              Anterior: <strong>{comparison.previousRangeLabel}</strong>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/60 p-3.5">
          <p className="text-[11px] font-bold text-[#64748B]">
            Total de registros
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#172554]">
            {comparison.totalEvents.current}{" "}
            <span className="text-xs font-semibold text-[#64748B]">
              vs {comparison.totalEvents.previous}
            </span>
          </p>
          <div className="mt-2">
            <DeltaBadge delta={comparison.totalEvents} decimals={0} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5">
          <p className="text-[11px] font-bold text-[#6D28D9]">Sono (h/dia)</p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#172554]">
            {fmt(comparison.sleepHoursPerDay.current)}h{" "}
            <span className="text-xs font-semibold text-[#64748B]">
              vs {fmt(comparison.sleepHoursPerDay.previous)}h
            </span>
          </p>
          <div className="mt-2">
            <DeltaBadge delta={comparison.sleepHoursPerDay} unit="h" />
          </div>
        </div>

        <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2]/60 p-3.5">
          <p className="text-[11px] font-bold text-[#9F1239]">
            Fórmula (ml/dia)
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#172554]">
            {fmt(comparison.formulaMlPerDay.current, 0)} ml{" "}
            <span className="text-xs font-semibold text-[#64748B]">
              vs {fmt(comparison.formulaMlPerDay.previous, 0)} ml
            </span>
          </p>
          <div className="mt-2">
            <DeltaBadge
              delta={comparison.formulaMlPerDay}
              unit=" ml"
              decimals={0}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF]/60 p-3.5">
          <p className="text-[11px] font-bold text-[#0369A1]">
            Fraldas (trocas/dia)
          </p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#172554]">
            {fmt(comparison.diaperChangesPerDay.current)}{" "}
            <span className="text-xs font-semibold text-[#64748B]">
              vs {fmt(comparison.diaperChangesPerDay.previous)}
            </span>
          </p>
          <div className="mt-2">
            <DeltaBadge delta={comparison.diaperChangesPerDay} unit="/dia" />
          </div>
        </div>
      </div>

      {/* Tabela comparativa por macrocategoria */}
      <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
        <table className="w-full min-w-[460px] text-left text-xs">
          <thead className="bg-[#F8FAFC] text-[11px] font-extrabold uppercase text-[#475569]">
            <tr>
              <th className="px-3.5 py-2.5">Macrocategoria</th>
              <th className="px-3.5 py-2.5 text-right">Período atual</th>
              <th className="px-3.5 py-2.5 text-right">Período anterior</th>
              <th className="px-3.5 py-2.5 text-right">Variação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {comparison.byCategory.map((row) => (
              <tr key={row.category} className="hover:bg-[#FAF8FF]/60">
                <td className="px-3.5 py-2.5 font-bold text-[#172554]">
                  {row.label}
                </td>
                <td className="px-3.5 py-2.5 text-right font-extrabold tabular-nums text-[#172554]">
                  {row.total.current}{" "}
                  <span className="font-normal text-[#64748B]">
                    ({fmt(row.dailyAverage.current)}/dia)
                  </span>
                </td>
                <td className="px-3.5 py-2.5 text-right tabular-nums text-[#475569]">
                  {row.total.previous}{" "}
                  <span className="text-[#94A3B8]">
                    ({fmt(row.dailyAverage.previous)}/dia)
                  </span>
                </td>
                <td className="px-3.5 py-2.5 text-right">
                  <DeltaBadge delta={row.total} decimals={0} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
