"use client";

import {
  Droplets,
  Info,
  Milk,
  Moon,
  Pill,
  Sparkles,
  Thermometer,
} from "lucide-react";
import {
  FEEDING_UNIT_LABELS_PT_BR,
  type EventType,
  type FeedingUnit,
} from "@babycare/types";
import {
  formatDurationPtBr,
  type ReportAnalyticsResult,
  type TemperatureReadingPoint,
} from "@babycare/domain";
import { EVENT_CATEGORY_META } from "@/components/categoryMeta";
import { TemperatureLineChart } from "@/components/reports/TemperatureLineChart";
import { CategoryIcon } from "@/components/ui";

interface DailyAveragesAndCategoriesProps {
  report: ReportAnalyticsResult;
  viewMode: "averages" | "categories" | "distribution";
  onDrillDownCategory: (category: EventType) => void;
  onSelectTemperaturePoint?: (point: TemperatureReadingPoint) => void;
}

function fmtNum(n: number, decimals = 1): string {
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtUnitsMap(map: Partial<Record<FeedingUnit, number>>): string {
  return (Object.entries(map) as Array<[FeedingUnit, number]>)
    .map(([u, v]) => `${fmtNum(v, v % 1 === 0 ? 0 : 1)} ${FEEDING_UNIT_LABELS_PT_BR[u]}`)
    .join(" · ");
}

function MiniSparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  if (values.length === 0) return null;
  const max = Math.max(1, ...values);
  const w = 88;
  const h = 24;
  const slot = w / values.length;
  const barW = Math.max(2, Math.min(8, slot * 0.65));

  return (
    <svg
      aria-hidden="true"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0"
    >
      {values.map((v, i) => {
        const bh = v > 0 ? Math.max(3, Math.round((v / max) * (h - 2))) : 1.5;
        return (
          <rect
            key={i}
            x={i * slot + (slot - barW) / 2}
            y={h - bh}
            width={barW}
            height={bh}
            rx={1.5}
            fill={v > 0 ? color : "#E2E8F0"}
          />
        );
      })}
    </svg>
  );
}

/**
 * Fase 4 — Seção "Médias por dia", Análises específicas das 7 macrocategorias
 * (Fraldas, Alimentação, Sono, Banho, Medicação, Atividades, Saúde/Temperatura)
 * e Distribuição por tipo.
 */
export function DailyAveragesAndCategories({
  report,
  viewMode,
  onDrillDownCategory,
  onSelectTemperaturePoint,
}: DailyAveragesAndCategoriesProps) {
  const selectedSet = new Set<EventType>(report.selectedCategories);
  const days = report.calendarDaysCount;
  const periodLabel = `${report.startDateBr} a ${report.endDateBr}`;

  const showAveragesSection = viewMode === "averages" || viewMode === "categories";
  const showDeepDive =
    viewMode === "categories" ||
    viewMode === "distribution" ||
    viewMode === "averages";

  return (
    <div className="space-y-5">
      {/* 1. Seção Médias por dia */}
      {showAveragesSection && (
        <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#172554]">
                Médias por dia ({days} {days === 1 ? "dia" : "dias"})
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Total do intervalo dividido pelos {days} dias-calendário
                selecionados ({report.daysWithAnyRecord} com registro ·{" "}
                {report.daysWithoutAnyRecord} sem registro). Toque em qualquer
                card para abrir os registros.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {report.categoryTotals.map((row) => {
              const meta = EVENT_CATEGORY_META[row.category];
              const sparkValues = report.series.map((b) =>
                row.category === "sleep"
                  ? b.sleepMinutes
                  : b.countsByCategory[row.category],
              );

              let headlineValue = `${fmtNum(row.dailyAverage)}/dia`;
              let detailLine = `Total: ${row.count} reg. em ${days} dia(s)`;

              if (row.category === "sleep" && report.sleep.totalAllocatedSeconds > 0) {
                headlineValue = `${fmtNum(report.sleep.avgHoursPerDay)} h/dia`;
                detailLine = `Total: ${formatDurationPtBr(report.sleep.totalAllocatedSeconds)} · ${report.sleep.completedSessionsCount} sessão(ões)`;
              } else if (
                row.category === "feeding" &&
                report.feeding.bottleFormula.totalMl > 0
              ) {
                headlineValue = `${fmtNum(report.feeding.bottleFormula.avgMlPerDay, 0)} ml/dia`;
                detailLine = `Fórmula: ${fmtNum(report.feeding.bottleFormula.totalMl, 0)} ml · Total geral: ${row.count} ref.`;
              } else if (row.category === "diaper") {
                headlineValue = `${fmtNum(report.diaper.totalPerDay)} trocas/dia`;
                detailLine = `Total: ${report.diaper.totalChanges} troca(s) em ${days} dia(s)`;
              }

              return (
                <button
                  key={row.category}
                  type="button"
                  onClick={() => onDrillDownCategory(row.category)}
                  className="flex cursor-pointer flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/60 p-4 text-left transition hover:border-[#A78BFA] hover:bg-white hover:shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.badgeBgClass} ${meta.badgeTextClass}`}
                      >
                        <CategoryIcon type={row.category} className="h-4 w-4" />
                      </span>
                      <div>
                        <span className="block text-xs font-extrabold text-[#172554]">
                          {row.label}
                        </span>
                        <span className="block text-[11px] text-[#64748B]">
                          {row.daysWithRecords}/{days} dia(s) com registro
                        </span>
                      </div>
                    </div>
                    <MiniSparkline
                      values={sparkValues}
                      color={meta.dotColor}
                    />
                  </div>

                  <div className="mt-3">
                    <p className="text-lg font-extrabold tabular-nums text-[#172554]">
                      {headlineValue}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">
                      {detailLine}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Análises específicas das macrocategorias selecionadas */}
      {showDeepDive && (
        <div className="space-y-4">
          {/* FRALDAS */}
          {selectedSet.has("diaper") && (
            <section className="rounded-[24px] border border-[#BAE6FD] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F0F9FF] text-[#0284C7]">
                    <Droplets className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#172554]">
                      Análise de Fraldas · {report.diaper.totalChanges} troca(s)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Média geral: <strong>{fmtNum(report.diaper.totalPerDay)} trocas/dia</strong> em {days} dia(s). Evento combinado (xixi + cocô) é contado 1× no total, sem dupla contagem.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDrillDownCategory("diaper")}
                  className="min-h-9 cursor-pointer rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 text-xs font-bold text-[#0284C7] hover:bg-[#E0F2FE]"
                >
                  Ver registros
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  {
                    label: "Cocô",
                    total: report.diaper.dirtyCount,
                    avg: report.diaper.dirtyPerDay,
                    color: "#B45309",
                    bg: "bg-amber-50 border-amber-200",
                  },
                  {
                    label: "Xixi",
                    total: report.diaper.wetCount,
                    avg: report.diaper.wetPerDay,
                    color: "#0284C7",
                    bg: "bg-sky-50 border-sky-200",
                  },
                  {
                    label: "Xixi + cocô (combinado)",
                    total: report.diaper.bothCount,
                    avg: report.diaper.bothPerDay,
                    color: "#7C3AED",
                    bg: "bg-[#FAF8FF] border-[#DDD6FE]",
                  },
                  {
                    label: "Fralda seca (registrada)",
                    total: report.diaper.dryChangeCount,
                    avg: report.diaper.dryChangePerDay,
                    color: "#059669",
                    bg: "bg-emerald-50 border-emerald-200",
                  },
                ].map((item) => {
                  const pct =
                    report.diaper.totalChanges > 0
                      ? Math.round(
                          (item.total / report.diaper.totalChanges) * 100,
                        )
                      : 0;
                  return (
                    <div
                      key={item.label}
                      className={`rounded-2xl border p-3.5 ${item.bg}`}
                    >
                      <dt className="text-[11px] font-bold text-[#475569]">
                        {item.label}
                      </dt>
                      <dd className="mt-1">
                        <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                          {fmtNum(item.avg)}/dia
                        </span>
                        <span className="block text-[11px] font-semibold tabular-nums text-[#64748B]">
                          Total: {item.total} ({pct}%)
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[#64748B]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
                <span>
                  <strong>Regra de transparência:</strong> fralda seca conta
                  apenas quando registrada explicitamente. Os{" "}
                  <strong>{report.diaper.daysWithoutRecords} dia(s) sem registro</strong>{" "}
                  entram no denominador da média diária, mas não significam
                  fralda seca.
                  {report.diaper.rashObservedCount > 0
                    ? ` Assadura observada em ${report.diaper.rashObservedCount} registro(s).`
                    : ""}
                </span>
              </p>
            </section>
          )}

          {/* ALIMENTAÇÃO */}
          {selectedSet.has("feeding") && (
            <section className="rounded-[24px] border border-[#FECDD3] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF1F2] text-[#E11D48]">
                    <Milk className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#172554]">
                      Análise de Alimentação · {report.feeding.totalEvents}{" "}
                      registro(s)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Média geral:{" "}
                      <strong>
                        {fmtNum(report.feeding.totalEventsPerDay)} reg./dia
                      </strong>{" "}
                      em {days} dia(s). Unidades diferentes nunca são somadas.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDrillDownCategory("feeding")}
                  className="min-h-9 cursor-pointer rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 text-xs font-bold text-[#E11D48] hover:bg-[#FFE4E6]"
                >
                  Ver registros
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2]/60 p-3.5">
                  <dt className="text-[11px] font-bold text-[#9F1239]">
                    Mamadeira / fórmula (ml)
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.feeding.bottleFormula.volumeRecordsCount > 0
                        ? `${fmtNum(report.feeding.bottleFormula.avgMlPerDay, 0)} ml/dia`
                        : "Sem volume em ml"}
                    </span>
                    <span className="block text-[11px] font-semibold tabular-nums text-[#64748B]">
                      {report.feeding.bottleFormula.volumeRecordsCount > 0
                        ? `Total: ${fmtNum(report.feeding.bottleFormula.totalMl, 0)} ml em ${days} dia(s) · `
                        : ""}
                      {report.feeding.bottleFormula.count} registro(s)
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5">
                  <dt className="text-[11px] font-bold text-[#6D28D9]">
                    Leite materno (mamadeira · ml)
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.feeding.bottleBreastmilk.volumeRecordsCount > 0
                        ? `${fmtNum(report.feeding.bottleBreastmilk.avgMlPerDay, 0)} ml/dia`
                        : "Sem volume em ml"}
                    </span>
                    <span className="block text-[11px] font-semibold tabular-nums text-[#64748B]">
                      {report.feeding.bottleBreastmilk.volumeRecordsCount > 0
                        ? `Total: ${fmtNum(report.feeding.bottleBreastmilk.totalMl, 0)} ml em ${days} dia(s) · `
                        : ""}
                      {report.feeding.bottleBreastmilk.count} registro(s)
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F8]/60 p-3.5">
                  <dt className="text-[11px] font-bold text-[#BE185D]">
                    Peito (amamentação)
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {fmtNum(report.feeding.breast.countPerDay)} sessões/dia
                    </span>
                    <span className="block text-[11px] font-semibold tabular-nums text-[#64748B]">
                      Total: {report.feeding.breast.count} sessão(ões)
                      {report.feeding.breast.totalDurationSeconds > 0
                        ? ` · ${formatDurationPtBr(report.feeding.breast.totalDurationSeconds)} total (média ${formatDurationPtBr(report.feeding.breast.avgDurationPerSessionSeconds ?? 0)}/sessão)`
                        : ""}
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-[#FFFBEB]/70 p-3.5">
                  <dt className="text-[11px] font-bold text-amber-900">
                    Frutas, papinhas e sólidos
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {fmtNum(report.feeding.solidsAndFruits.countPerDay)}{" "}
                      ref./dia
                    </span>
                    <span className="block text-[11px] font-semibold text-[#64748B]">
                      Total: {report.feeding.solidsAndFruits.count} (
                      {report.feeding.solidsAndFruits.fruitCount} frutas ·{" "}
                      {report.feeding.solidsAndFruits.pureeCount} papinhas ·{" "}
                      {report.feeding.solidsAndFruits.solidMealCount} refeições)
                      {fmtUnitsMap(report.feeding.solidsAndFruits.totalsByUnit)
                        ? ` · ${fmtUnitsMap(report.feeding.solidsAndFruits.totalsByUnit)}`
                        : ""}
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5">
                  <dt className="text-[11px] font-bold text-sky-900">
                    Água (ml)
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.feeding.water.volumeRecordsCount > 0
                        ? `${fmtNum(report.feeding.water.avgMlPerDay, 0)} ml/dia`
                        : `${fmtNum(report.feeding.water.countPerDay)} reg./dia`}
                    </span>
                    <span className="block text-[11px] font-semibold tabular-nums text-[#64748B]">
                      {report.feeding.water.volumeRecordsCount > 0
                        ? `Total: ${fmtNum(report.feeding.water.totalMl, 0)} ml · `
                        : ""}
                      {report.feeding.water.count} registro(s)
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <dt className="text-[11px] font-bold text-[#475569]">
                    Outros alimentos
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {fmtNum(report.feeding.other.countPerDay)} reg./dia
                    </span>
                    <span className="block text-[11px] font-semibold text-[#64748B]">
                      Total: {report.feeding.other.count}
                      {fmtUnitsMap(report.feeding.other.totalsByUnit)
                        ? ` · ${fmtUnitsMap(report.feeding.other.totalsByUnit)}`
                        : ""}
                    </span>
                  </dd>
                </div>
              </dl>

              {report.feeding.totalsByUnit.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-3 text-[11px]">
                  <span className="font-extrabold text-[#172554]">
                    Totais separados por unidade:
                  </span>
                  {report.feeding.totalsByUnit.map((u) => (
                    <span
                      key={u.unit}
                      className="rounded-full bg-[#FFF1F2] px-2.5 py-0.5 font-bold tabular-nums text-[#9F1239] ring-1 ring-[#FECDD3]"
                    >
                      {fmtNum(u.total, u.total % 1 === 0 ? 0 : 1)} {u.unitLabel}{" "}
                      ({fmtNum(u.dailyAverage, u.dailyAverage % 1 === 0 ? 0 : 1)}{" "}
                      {u.unitLabel}/dia)
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* SONO */}
          {selectedSet.has("sleep") && (
            <section className="rounded-[24px] border border-[#DDD6FE] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]">
                    <Moon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#172554]">
                      Análise de Sono ·{" "}
                      {report.sleep.totalAllocatedSeconds > 0
                        ? formatDurationPtBr(report.sleep.totalAllocatedSeconds)
                        : "Sem sono concluído"}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Média diária:{" "}
                      <strong>{fmtNum(report.sleep.avgHoursPerDay)} h/dia</strong>{" "}
                      ({formatDurationPtBr(report.sleep.avgSecondsPerDay)}/dia) em{" "}
                      {days} dia(s).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDrillDownCategory("sleep")}
                  className="min-h-9 cursor-pointer rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 text-xs font-bold text-[#7C3AED] hover:bg-[#F3EEFF]"
                >
                  Ver registros
                </button>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-3.5">
                  <dt className="text-[11px] font-bold text-[#6D28D9]">
                    Sessões concluídas
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.sleep.completedSessionsCount}
                    </span>
                    <span className="block text-[11px] font-semibold text-[#64748B]">
                      {fmtNum(report.sleep.completedSessionsPerDay)} sessões/dia
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <dt className="text-[11px] font-bold text-[#475569]">
                    Duração média / sessão
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.sleep.avgSessionSeconds !== null
                        ? report.sleep.avgSessionSeconds < 60
                          ? `${report.sleep.avgSessionSeconds}s`
                          : formatDurationPtBr(report.sleep.avgSessionSeconds)
                        : "—"}
                    </span>
                    <span className="block text-[11px] font-semibold text-[#64748B]">
                      {report.sleep.inProgressCount > 0
                        ? `${report.sleep.inProgressCount} em andamento (não somado)`
                        : "Somente sessões encerradas"}
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-[#FFFBEB]/60 p-3.5">
                  <dt className="text-[11px] font-bold text-amber-900">
                    Sonecas (diurno)
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.sleep.napCount}
                    </span>
                    <span className="block text-[11px] font-semibold text-[#64748B]">
                      {report.sleep.napSeconds > 0
                        ? formatDurationPtBr(report.sleep.napSeconds)
                        : "0min"}
                    </span>
                  </dd>
                </div>

                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                  <dt className="text-[11px] font-bold text-indigo-900">
                    Sono noturno
                  </dt>
                  <dd className="mt-1">
                    <span className="block text-lg font-extrabold tabular-nums text-[#172554]">
                      {report.sleep.nightCount}
                    </span>
                    <span className="block text-[11px] font-semibold text-[#64748B]">
                      {report.sleep.nightSeconds > 0
                        ? formatDurationPtBr(report.sleep.nightSeconds)
                        : "0min"}
                    </span>
                  </dd>
                </div>
              </dl>

              {report.sleep.midnightCrossingCount > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[#64748B]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7C3AED]" />
                  <span>
                    {report.sleep.midnightCrossingCount} sessão(ões) atravessaram
                    a meia-noite e tiveram suas horas rateadas proporcionalmente
                    entre os dias civis (preservando a sessão original no
                    histórico).
                  </span>
                </p>
              )}
            </section>
          )}

          {/* BANHO, MEDICAÇÃO E ATIVIDADES */}
          {(selectedSet.has("bath") ||
            selectedSet.has("medication") ||
            selectedSet.has("activity")) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {selectedSet.has("bath") && (
                <section className="rounded-[24px] border border-[#A5F3FC] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#172554]">
                      Banho e higiene
                    </h3>
                    <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-cyan-800">
                      {fmtNum(report.bath.dailyAverage)}/dia
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Total: <strong>{report.bath.totalCount}</strong> em {days}{" "}
                    dia(s).
                  </p>
                  {report.bath.bySubtype.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {report.bath.bySubtype.map((row) => (
                        <li
                          key={row.key}
                          className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2"
                        >
                          <span className="font-semibold text-[#172554]">
                            {row.label}
                          </span>
                          <span className="font-bold tabular-nums text-[#64748B]">
                            {row.count} ({fmtNum(row.dailyAverage)}/dia)
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {selectedSet.has("medication") && (
                <section className="rounded-[24px] border border-[#F5D0FE] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#172554]">
                      <Pill className="h-4 w-4 text-[#C026D3]" />
                      <span>Medicação</span>
                    </h3>
                    <span className="rounded-full bg-fuchsia-50 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-[#A21CAF]">
                      {fmtNum(report.medication.dailyAverage)}/dia
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Total: <strong>{report.medication.totalCount}</strong>{" "}
                    administração(ões) registrada(s). Sem sugestão de dose.
                  </p>
                  {report.medication.byMedication.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {report.medication.byMedication.map((med) => (
                        <li
                          key={med.name}
                          className="rounded-xl bg-[#FDF4FF]/70 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#172554]">
                              {med.name}
                            </span>
                            <span className="font-bold tabular-nums text-[#A21CAF]">
                              {med.count}× ({fmtNum(med.dailyAverage)}/dia)
                            </span>
                          </div>
                          {med.recordedDoses.length > 0 && (
                            <p className="mt-0.5 text-[11px] text-[#64748B]">
                              Dose registrada: {med.recordedDoses.join(", ")}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {selectedSet.has("activity") && (
                <section className="rounded-[24px] border border-[#FDE68A] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#172554]">
                      <Sparkles className="h-4 w-4 text-[#D97706]" />
                      <span>Atividades e passeios</span>
                    </h3>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-amber-900">
                      {fmtNum(report.activity.dailyAverage)}/dia
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Total: <strong>{report.activity.totalCount}</strong>
                    {report.activity.totalDurationSeconds > 0
                      ? ` · Duração registrada: ${formatDurationPtBr(report.activity.totalDurationSeconds)}`
                      : ""}
                  </p>
                  {report.activity.bySubtype.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {report.activity.bySubtype.map((row) => (
                        <li
                          key={row.key}
                          className="flex items-center justify-between rounded-xl bg-[#FFFBEB]/60 px-3 py-2"
                        >
                          <span className="font-semibold text-[#172554]">
                            {row.label}
                          </span>
                          <span className="font-bold tabular-nums text-[#64748B]">
                            {row.count} ({fmtNum(row.dailyAverage)}/dia)
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          )}

          {/* SAÚDE E OBSERVAÇÕES + GRÁFICO SEPARADO DE TEMPERATURA (°C) */}
          {selectedSet.has("health_note") && (
            <div className="space-y-4">
              <section className="rounded-[24px] border border-[#BAE6FD] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0F9FF] text-[#0284C7]">
                      <Thermometer className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-[#172554]">
                        Saúde e observações · {report.health.totalCount}{" "}
                        registro(s)
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Média: {fmtNum(report.health.dailyAverage)}/dia
                        {report.health.temperatureSummary
                          ? ` · ${report.health.temperatureSummary.count} temperatura(s) registrada(s) (mín. ${fmtNum(report.health.temperatureSummary.minCelsius)} °C · máx. ${fmtNum(report.health.temperatureSummary.maxCelsius)} °C)`
                          : " · Nenhuma temperatura informada no período"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDrillDownCategory("health_note")}
                    className="min-h-9 cursor-pointer rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 text-xs font-bold text-[#0284C7] hover:bg-[#E0F2FE]"
                  >
                    Ver registros
                  </button>
                </div>

                {(report.health.byMood.length > 0 ||
                  report.health.bySymptom.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    {report.health.byMood.map((m) => (
                      <span
                        key={`mood-${m.key}`}
                        className="rounded-full bg-[#F0F9FF] px-3 py-1 font-bold text-[#0369A1]"
                      >
                        Humor ({m.label}): {m.count}
                      </span>
                    ))}
                    {report.health.bySymptom.map((s) => (
                      <span
                        key={`sym-${s.key}`}
                        className="rounded-full bg-[#F8FAFC] px-3 py-1 font-bold text-[#475569] ring-1 ring-[#E2E8F0]"
                      >
                        {s.label}: {s.count}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {report.health.temperaturePoints.length > 0 && (
                <TemperatureLineChart
                  points={report.health.temperaturePoints}
                  periodLabel={periodLabel}
                  onSelectPoint={onSelectTemperaturePoint}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
