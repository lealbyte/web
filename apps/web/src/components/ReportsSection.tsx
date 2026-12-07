"use client";

import {
  BarChart3,
  Droplets,
  Info,
  Milk,
  Moon,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import type { TimelineEventRecord } from "@babycare/types";
import {
  buildPeriodReportSummary,
  formatDurationPtBr,
  type ReportPeriod,
} from "@babycare/domain";
import { EmptyState, SummaryCard } from "@/components/ui";

interface ReportsSectionProps {
  babyName: string;
  timeZone: string;
  events: TimelineEventRecord[];
  canRegisterEvents: boolean;
  onOpenRegister: () => void;
}

const PERIOD_TABS: Array<{ id: ReportPeriod; label: string }> = [
  { id: "today", label: "Hoje" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
];

/**
 * Tela 17 — Relatórios (Colorido Premium).
 * Abas Hoje / Semana / Mês com indicadores reais, gráfico SVG simples e descrição textual acessível.
 * Nunca mistura unidades incompatíveis e nunca oferece interpretação clínica.
 */
export function ReportsSection({
  babyName,
  timeZone,
  events,
  canRegisterEvents,
  onOpenRegister,
}: ReportsSectionProps) {
  const [period, setPeriod] = useState<ReportPeriod>("today");
  const [chartMetric, setChartMetric] = useState<"sleep" | "events">("sleep");

  const report = buildPeriodReportSummary({
    events,
    period,
    timeZone,
  });

  const categoryBreakdown = [
    {
      label: "Sono concluído",
      count: report.completedSleepCount,
      color: "#7C3AED",
    },
    { label: "Alimentação", count: report.feedingCount, color: "#FB7185" },
    { label: "Fraldas", count: report.diaperCount, color: "#38BDF8" },
    { label: "Banho", count: report.bathCount, color: "#06B6D4" },
    { label: "Atividades", count: report.activityCount, color: "#F59E0B" },
    { label: "Medicamentos", count: report.medicationCount, color: "#C026D3" },
    { label: "Saúde / Obs.", count: report.healthNoteCount, color: "#0284C7" },
  ].filter((item) => item.count > 0);

  const maxCategoryCount = Math.max(
    1,
    ...categoryBreakdown.map((item) => item.count),
  );

  // Para Semana/Mês, calcula a escala máxima do gráfico SVG vertical
  const maxDailyValue = Math.max(
    1,
    ...report.dailyBuckets.map((b) =>
      chartMetric === "sleep" ? b.completedSleepMinutes : b.totalEvents,
    ),
  );

  return (
    <section className="space-y-5">
      <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
        {/* Cabeçalho + Seletor Hoje / Semana / Mês */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#172554]">
              Relatórios · {babyName}
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {period === "today"
                ? `Indicadores reais de hoje (${report.endDateBr})`
                : `Período: ${report.startDateBr} até ${report.endDateBr}`}
            </p>
          </div>

          <span className="rounded-full bg-[#F3EEFF] px-3 py-1 text-[11px] font-extrabold text-[#6D28D9]">
            {report.totalEvents}{" "}
            {report.totalEvents === 1 ? "registro" : "registros"}
          </span>
        </div>

        {/* Abas Hoje | Semana | Mês */}
        <div
          role="tablist"
          aria-label="Período do relatório"
          className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#F3EEFF] p-1"
        >
          {PERIOD_TABS.map((tab) => {
            const active = period === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeriod(tab.id)}
                className={`min-h-11 cursor-pointer rounded-xl px-2.5 text-xs font-extrabold transition ${
                  active
                    ? "bg-[#7C3AED] text-white shadow-xs"
                    : "text-[#5B21B6] hover:bg-white/60"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {report.totalEvents === 0 ? (
          <div className="mt-5">
            <EmptyState
              title={`Sem registros em ${report.periodLabel.toLowerCase()}`}
              description="Os indicadores e gráficos aparecem automaticamente conforme sono, alimentação, fraldas e atividades são registrados."
              icon={<BarChart3 aria-hidden="true" className="h-6 w-6" />}
              actionLabel={
                canRegisterEvents ? "Registrar atividade" : undefined
              }
              onAction={canRegisterEvents ? onOpenRegister : undefined}
            />
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Cards de indicadores principais */}
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <SummaryCard
                tone="sleep"
                icon={<Moon aria-hidden="true" className="h-5 w-5" />}
                label="Sono"
                value={report.completedSleepLabel}
                helper={
                  report.completedSleepCount > 0
                    ? `${report.completedSleepCount} período(s)${
                        report.averageSleepLabel
                          ? ` · média ${report.averageSleepLabel}`
                          : ""
                      }`
                    : "Nenhum sono concluído"
                }
              />

              <SummaryCard
                tone="feeding"
                icon={<Milk aria-hidden="true" className="h-5 w-5" />}
                label="Refeições"
                value={
                  report.feedingCount > 0
                    ? `${report.feedingCount} reg.`
                    : "Sem registro"
                }
                helper={
                  report.feedingTotalsLabel ||
                  (report.feedingCount > 0
                    ? "Sem quantidade informada"
                    : "Nenhum registro no período")
                }
              />

              <SummaryCard
                tone="diaper"
                icon={<Droplets aria-hidden="true" className="h-5 w-5" />}
                label="Fraldas"
                value={
                  report.diaperCount > 0
                    ? `${report.diaperCount} troca(s)`
                    : "Sem registro"
                }
                helper={`${report.periodLabel}`}
              />

              <SummaryCard
                tone="activity"
                icon={<Sparkles aria-hidden="true" className="h-5 w-5" />}
                label="Atividades"
                value={
                  report.bathCount + report.activityCount > 0
                    ? `${report.bathCount + report.activityCount} reg.`
                    : "Sem registro"
                }
                helper={`${report.bathCount} banho(s) · ${report.activityCount} ativ.`}
              />
            </dl>

            {/* Detalhamento de sono (sonecas vs noturno) quando houver sono concluído */}
            {report.completedSleepCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-4 py-3 text-xs">
                <span className="font-bold text-[#5B21B6]">
                  Composição do sono concluído:
                </span>
                <span className="font-semibold text-[#172554]">
                  {report.napCount} soneca(s) · {report.nightSleepCount} sono(s)
                  noturno(s)
                  {report.averageSleepLabel
                    ? ` · Duração média: ${report.averageSleepLabel}`
                    : ""}
                </span>
              </div>
            )}

            {/* Gráfico simples, legível e acessível em SVG */}
            <div className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              {period === "today" ? (
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#172554]">
                      Distribuição de registros de hoje
                    </h2>
                    <p className="text-[11px] text-[#64748B]">
                      Quantidade de eventos registrados por categoria.
                    </p>
                  </div>

                  <div
                    role="img"
                    aria-label={report.chartAccessibleSummary}
                    className="space-y-2.5"
                  >
                    {categoryBreakdown.map((item) => {
                      const widthPct = Math.max(
                        8,
                        Math.round((item.count / maxCategoryCount) * 100),
                      );
                      return (
                        <div key={item.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#172554]">
                              {item.label}
                            </span>
                            <span className="font-extrabold text-[#64748B] tabular-nums">
                              {item.count}
                            </span>
                          </div>
                          <div className="h-3 w-full overflow-hidden rounded-full bg-white ring-1 ring-[#E2E8F0]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold text-[#172554]">
                        Evolução diária ({report.periodLabel})
                      </h2>
                      <p className="text-[11px] text-[#64748B]">
                        {chartMetric === "sleep"
                          ? "Minutos de sono concluído por dia"
                          : "Total de registros salvos por dia"}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        aria-pressed={chartMetric === "sleep"}
                        onClick={() => setChartMetric("sleep")}
                        className={`min-h-8 cursor-pointer rounded-full px-3 text-[11px] font-bold transition ${
                          chartMetric === "sleep"
                            ? "bg-[#7C3AED] text-white"
                            : "border border-[#E2E8F0] bg-white text-[#64748B]"
                        }`}
                      >
                        Sono
                      </button>
                      <button
                        type="button"
                        aria-pressed={chartMetric === "events"}
                        onClick={() => setChartMetric("events")}
                        className={`min-h-8 cursor-pointer rounded-full px-3 text-[11px] font-bold transition ${
                          chartMetric === "events"
                            ? "bg-[#7C3AED] text-white"
                            : "border border-[#E2E8F0] bg-white text-[#64748B]"
                        }`}
                      >
                        Eventos
                      </button>
                    </div>
                  </div>

                  {/* Gráfico de barras SVG responsivo e acessível */}
                  <div className="overflow-x-auto pb-1">
                    <svg
                      role="img"
                      aria-label={report.chartAccessibleSummary}
                      viewBox={`0 0 ${report.dailyBuckets.length <= 7 ? 280 : report.dailyBuckets.length * 24} 150`}
                      className={`h-40 w-full ${report.dailyBuckets.length > 7 ? "min-w-[560px]" : ""}`}
                    >
                      <title>
                        Gráfico de evolução diária — {report.periodLabel}
                      </title>
                      <desc>{report.chartAccessibleSummary}</desc>
                      {/* Linhas de grade sutis */}
                      <line
                        x1="0"
                        y1="20"
                        x2={
                          report.dailyBuckets.length <= 7
                            ? 280
                            : report.dailyBuckets.length * 24
                        }
                        y2="20"
                        stroke="#E2E8F0"
                        strokeDasharray="4 4"
                      />
                      <line
                        x1="0"
                        y1="70"
                        x2={
                          report.dailyBuckets.length <= 7
                            ? 280
                            : report.dailyBuckets.length * 24
                        }
                        y2="70"
                        stroke="#E2E8F0"
                        strokeDasharray="4 4"
                      />
                      <line
                        x1="0"
                        y1="120"
                        x2={
                          report.dailyBuckets.length <= 7
                            ? 280
                            : report.dailyBuckets.length * 24
                        }
                        y2="120"
                        stroke="#CBD5E1"
                      />

                      {report.dailyBuckets.map((bucket, idx) => {
                        const val =
                          chartMetric === "sleep"
                            ? bucket.completedSleepMinutes
                            : bucket.totalEvents;
                        const totalWidth =
                          report.dailyBuckets.length <= 7
                            ? 280
                            : report.dailyBuckets.length * 24;
                        const slotWidth = totalWidth / report.dailyBuckets.length;
                        const barWidth = Math.min(20, Math.max(8, slotWidth * 0.55));
                        const barHeight =
                          val > 0
                            ? Math.max(6, Math.round((val / maxDailyValue) * 96))
                            : 3;
                        const x = idx * slotWidth + (slotWidth - barWidth) / 2;
                        const y = 120 - barHeight;
                        const showLabel =
                          report.dailyBuckets.length <= 7 ||
                          idx % 5 === 0 ||
                          idx === report.dailyBuckets.length - 1;

                        return (
                          <g key={bucket.dateKey}>
                            <rect
                              x={x}
                              y={y}
                              width={barWidth}
                              height={barHeight}
                              rx={4}
                              fill={
                                val > 0
                                  ? chartMetric === "sleep"
                                    ? "#7C3AED"
                                    : "#FB7185"
                                  : "#E2E8F0"
                              }
                            >
                              <title>
                                {bucket.shortLabel}:{" "}
                                {chartMetric === "sleep"
                                  ? formatDurationPtBr(
                                      bucket.completedSleepMinutes * 60,
                                    )
                                  : `${bucket.totalEvents} evento(s)`}
                              </title>
                            </rect>
                            {showLabel && (
                              <text
                                x={x + barWidth / 2}
                                y={138}
                                textAnchor="middle"
                                fontSize="9.5"
                                fill="#64748B"
                                fontWeight="600"
                              >
                                {bucket.shortLabel}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}

              {/* Descrição textual obrigatória (acessibilidade e clareza) */}
              <p className="mt-3 border-t border-[#E2E8F0] pt-2.5 text-xs leading-relaxed text-[#475569]">
                <strong className="text-[#172554]">Resumo textual:</strong>{" "}
                {report.chartAccessibleSummary}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Nota não-clínica obrigatória */}
      <div className="flex items-start gap-2.5 rounded-[20px] border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3 text-xs leading-relaxed text-[#0C4A6E]">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]"
        />
        <span>
          <strong>Nota informativa:</strong> os relatórios do BabyCare
          consolidam exclusivamente os registros inseridos pela família, sem
          interpretação clínica, sem comparação com padrões médicos e sem
          misturar unidades incompatíveis (ml, g, oz, porções).
        </span>
      </div>
    </section>
  );
}
