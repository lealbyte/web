"use client";

import {
  AlertCircle,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  GitCompareArrows,
  Info,
  Layers,
  ListOrdered,
  Loader2,
  PieChart,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  BabyRecord,
  EventType,
  FamilyMemberRecord,
  FamilyPermissions,
  TimelineEventRecord,
} from "@babycare/types";
import {
  REPORT_CATEGORY_LABELS_PT_BR,
  buildPeriodComparison,
  buildReportAnalytics,
  canUserEditEvent,
  createAllCategoriesSelection,
  formatDurationPtBr,
  formatIsoDateBR,
  getEffectiveSelectedCategories,
  resolveReportDatePreset,
  toggleReportCategorySelection,
  validateReportDateRange,
  type ReportCategorySelection,
  type ReportDatePreset,
  type ReportGrouping,
} from "@babycare/domain";
import { EVENT_CATEGORY_META } from "@/components/categoryMeta";
import { DailyAveragesAndCategories } from "@/components/reports/DailyAveragesAndCategories";
import { PeriodComparisonSection } from "@/components/reports/PeriodComparisonSection";
import { ReportFiltersBar } from "@/components/reports/ReportFiltersBar";
import {
  ReportHistoryTable,
  type ReportDrillDownFilter,
} from "@/components/reports/ReportHistoryTable";
import {
  ResponsiveBarChart,
  type ChartBarDatum,
} from "@/components/reports/ResponsiveBarChart";
import { TemperatureLineChart } from "@/components/reports/TemperatureLineChart";
import { useReportEvents } from "@/components/reports/useReportEvents";
import { EmptyState } from "@/components/ui";
import { buildReportCsvContent, buildReportPdfBytes } from "@/lib/reportExport";

interface ReportsSectionProps {
  familyId: string;
  familyName: string;
  babies: BabyRecord[];
  selectedBabyId: string;
  babyName: string;
  timeZone: string;
  members: FamilyMemberRecord[];
  userId?: string;
  isAdmin?: boolean;
  permissions?: FamilyPermissions;
  eventsVersion?: number;
  initialEvents?: TimelineEventRecord[];
  canRegisterEvents: boolean;
  onSelectBaby: (babyId: string) => void;
  onOpenRegister: () => void;
  onEditEvent?: (event: TimelineEventRecord) => void;
}

type ReportViewTab =
  | "overview"
  | "evolution"
  | "categories"
  | "distribution"
  | "comparison"
  | "history";

type ChartMetricId =
  | "total_events"
  | "sleep_hours"
  | "formula_ml"
  | "breastmilk_ml"
  | "water_ml"
  | "diaper_total"
  | "feeding_count";

function slugify(raw: string): string {
  return (
    raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "bebe"
  );
}

/**
 * Módulo de Relatórios Evoluído — BabyCare Colorido Premium (Fases 2, 3, 4 e 5).
 * Filtros globais sincronizados, multisseleção das 7 macrocategorias, gráficos responsivos
 * com eixo Y/unidade/legenda/tooltip, médias diárias, análises específicas, comparativo,
 * histórico clicável com edição direta e exportação local CSV/PDF (LGPD).
 */
export function ReportsSection({
  familyId,
  familyName,
  babies,
  selectedBabyId,
  babyName,
  timeZone,
  members,
  userId = "",
  isAdmin = false,
  permissions,
  eventsVersion = 0,
  canRegisterEvents,
  onSelectBaby,
  onOpenRegister,
  onEditEvent,
}: ReportsSectionProps) {
  const defaultRange = useMemo(
    () => resolveReportDatePreset("last_7_days", timeZone),
    [timeZone],
  );

  const [reportBabyId, setReportBabyId] = useState<string>(selectedBabyId);
  const [preset, setPreset] = useState<ReportDatePreset>("last_7_days");
  const [startDate, setStartDate] = useState<string>(defaultRange.startDate);
  const [endDate, setEndDate] = useState<string>(defaultRange.endDate);
  const [categorySelection, setCategorySelection] =
    useState<ReportCategorySelection>(() => createAllCategoriesSelection());
  const [grouping, setGrouping] = useState<ReportGrouping>("day");
  const [comparePrevious, setComparePrevious] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<ReportViewTab>("overview");
  const [selectedMetric, setSelectedMetric] =
    useState<ChartMetricId>("total_events");
  const [drillDown, setDrillDown] = useState<ReportDrillDownFilter | null>(
    null,
  );
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const activeBaby =
    babies.find((b) => b.id === reportBabyId) ??
    babies.find((b) => b.id === selectedBabyId) ??
    babies[0] ??
    null;
  const activeBabyId = activeBaby?.id ?? selectedBabyId;
  const activeBabyName = activeBaby
    ? activeBaby.nickname || activeBaby.name
    : babyName;

  const memberRelationships = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const m of members) {
      map.set(m.user_id, m.relationship_label ?? null);
    }
    return map;
  }, [members]);

  const validation = useMemo(
    () => validateReportDateRange(startDate, endDate),
    [startDate, endDate],
  );

  const { events, loading, error, truncated, refetch } = useReportEvents({
    familyId,
    babyId: activeBabyId,
    startDate,
    endDate,
    comparePrevious,
    timeZone,
    validRange: validation.valid,
    memberRelationships,
    refreshSignal: eventsVersion,
  });

  const effectiveCategories = useMemo(
    () => getEffectiveSelectedCategories(categorySelection),
    [categorySelection],
  );

  const report = useMemo(() => {
    if (!validation.valid) return null;
    return buildReportAnalytics({
      events,
      startDate,
      endDate,
      selectedCategories: effectiveCategories,
      grouping,
      timeZone,
    });
  }, [
    validation.valid,
    events,
    startDate,
    endDate,
    effectiveCategories,
    grouping,
    timeZone,
  ]);

  const comparison = useMemo(() => {
    if (!report || !comparePrevious) return null;
    return buildPeriodComparison({ events, currentReport: report });
  }, [report, comparePrevious, events]);

  // Métricas de gráfico estritamente compatíveis com as categorias selecionadas (zero mistura de unidades!)
  const availableMetrics = useMemo(() => {
    const cats = new Set<EventType>(effectiveCategories);
    const list: Array<{ id: ChartMetricId; label: string; unit: string }> = [
      { id: "total_events", label: "Registros", unit: "reg." },
    ];
    if (cats.has("sleep")) {
      list.push({ id: "sleep_hours", label: "Sono (h)", unit: "h" });
    }
    if (cats.has("feeding")) {
      list.push({ id: "formula_ml", label: "Fórmula (ml)", unit: "ml" });
      list.push({
        id: "breastmilk_ml",
        label: "Leite mat. (ml)",
        unit: "ml",
      });
      list.push({ id: "water_ml", label: "Água (ml)", unit: "ml" });
      list.push({ id: "feeding_count", label: "Refeições", unit: "reg." });
    }
    if (cats.has("diaper")) {
      list.push({ id: "diaper_total", label: "Fraldas", unit: "trocas" });
    }
    return list;
  }, [effectiveCategories]);

  const effectiveMetric: ChartMetricId = availableMetrics.some(
    (m) => m.id === selectedMetric,
  )
    ? selectedMetric
    : "total_events";

  const chartConfig = useMemo(() => {
    if (!report) return null;
    const periodSubtitle = `${report.startDateBr} até ${report.endDateBr} (${report.calendarDaysCount} ${report.calendarDaysCount === 1 ? "dia" : "dias"})`;
    const isDayGrouping = grouping === "day";

    switch (effectiveMetric) {
      case "sleep_hours": {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.sleepHours,
          hasAnyRecord: b.sleepMinutes > 0,
          formattedValue:
            b.sleepMinutes > 0
              ? `${formatDurationPtBr(b.sleepMinutes * 60)} (${b.sleepHours.toFixed(1).replace(".", ",")} h)`
              : "Sem sono concluído",
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Evolução do sono concluído (horas)",
          subtitle: `${periodSubtitle} · Sessões que atravessam meia-noite são rateadas por dia civil.`,
          unitLabel: "horas",
          barColor: "#7C3AED",
          data,
          dailyAverageValue: isDayGrouping ? report.sleep.avgHoursPerDay : null,
          dailyAverageLabel: isDayGrouping
            ? `${report.sleep.avgHoursPerDay.toFixed(1).replace(".", ",")} h/dia`
            : null,
          formatTick: (v: number) => `${v.toFixed(v % 1 === 0 ? 0 : 1).replace(".", ",")}h`,
          accessibleSummary: `Sono concluído de ${periodSubtitle}: total de ${report.sleep.totalAllocatedSeconds > 0 ? formatDurationPtBr(report.sleep.totalAllocatedSeconds) : "0min"}, média de ${report.sleep.avgHoursPerDay.toFixed(1).replace(".", ",")} h/dia.`,
        };
      }
      case "formula_ml": {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.formulaMl,
          hasAnyRecord: b.formulaMl > 0,
          formattedValue: `${b.formulaMl.toLocaleString("pt-BR")} ml`,
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Mamadeira / fórmula (ml)",
          subtitle: `${periodSubtitle} · Apenas volumes registrados em ml.`,
          unitLabel: "ml",
          barColor: "#FB7185",
          data,
          dailyAverageValue: isDayGrouping
            ? report.feeding.bottleFormula.avgMlPerDay
            : null,
          dailyAverageLabel: isDayGrouping
            ? `${Math.round(report.feeding.bottleFormula.avgMlPerDay)} ml/dia`
            : null,
          formatTick: (v: number) => `${Math.round(v)}`,
          accessibleSummary: `Mamadeira/fórmula em ml de ${periodSubtitle}: total ${report.feeding.bottleFormula.totalMl} ml, média ${Math.round(report.feeding.bottleFormula.avgMlPerDay)} ml/dia.`,
        };
      }
      case "breastmilk_ml": {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.breastmilkMl,
          hasAnyRecord: b.breastmilkMl > 0,
          formattedValue: `${b.breastmilkMl.toLocaleString("pt-BR")} ml`,
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Leite materno em mamadeira (ml)",
          subtitle: `${periodSubtitle} · Apenas volumes registrados em ml.`,
          unitLabel: "ml",
          barColor: "#8B5CF6",
          data,
          dailyAverageValue: isDayGrouping
            ? report.feeding.bottleBreastmilk.avgMlPerDay
            : null,
          dailyAverageLabel: isDayGrouping
            ? `${Math.round(report.feeding.bottleBreastmilk.avgMlPerDay)} ml/dia`
            : null,
          formatTick: (v: number) => `${Math.round(v)}`,
          accessibleSummary: `Leite materno em mamadeira de ${periodSubtitle}: total ${report.feeding.bottleBreastmilk.totalMl} ml, média ${Math.round(report.feeding.bottleBreastmilk.avgMlPerDay)} ml/dia.`,
        };
      }
      case "water_ml": {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.waterMl,
          hasAnyRecord: b.waterMl > 0,
          formattedValue: `${b.waterMl.toLocaleString("pt-BR")} ml`,
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Água ingerida (ml)",
          subtitle: `${periodSubtitle} · Apenas volumes registrados em ml.`,
          unitLabel: "ml",
          barColor: "#0EA5E9",
          data,
          dailyAverageValue: isDayGrouping
            ? report.feeding.water.avgMlPerDay
            : null,
          dailyAverageLabel: isDayGrouping
            ? `${Math.round(report.feeding.water.avgMlPerDay)} ml/dia`
            : null,
          formatTick: (v: number) => `${Math.round(v)}`,
          accessibleSummary: `Água em ml de ${periodSubtitle}: total ${report.feeding.water.totalMl} ml, média ${Math.round(report.feeding.water.avgMlPerDay)} ml/dia.`,
        };
      }
      case "feeding_count": {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.feedingCount,
          hasAnyRecord: b.feedingCount > 0,
          formattedValue: `${b.feedingCount} registro(s)`,
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Registros de alimentação (quantidade)",
          subtitle: `${periodSubtitle} · Contagem de registros (sem misturar unidades de volume).`,
          unitLabel: "reg.",
          barColor: "#E11D48",
          data,
          dailyAverageValue: isDayGrouping
            ? report.feeding.totalEventsPerDay
            : null,
          dailyAverageLabel: isDayGrouping
            ? `${report.feeding.totalEventsPerDay.toFixed(1).replace(".", ",")}/dia`
            : null,
          formatTick: (v: number) => `${Math.round(v)}`,
          accessibleSummary: `Alimentação de ${periodSubtitle}: ${report.feeding.totalEvents} registro(s), média ${report.feeding.totalEventsPerDay.toFixed(1).replace(".", ",")}/dia.`,
        };
      }
      case "diaper_total": {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.diaperTotal,
          hasAnyRecord: b.diaperTotal > 0,
          formattedValue: `${b.diaperTotal} troca(s) (${b.diaperWet} xixi · ${b.diaperDirty} cocô · ${b.diaperBoth} ambos · ${b.diaperDry} seca)`,
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Trocas de fralda (quantidade)",
          subtitle: `${periodSubtitle} · Evento combinado (xixi + cocô) contado 1× por troca.`,
          unitLabel: "trocas",
          barColor: "#0284C7",
          data,
          dailyAverageValue: isDayGrouping ? report.diaper.totalPerDay : null,
          dailyAverageLabel: isDayGrouping
            ? `${report.diaper.totalPerDay.toFixed(1).replace(".", ",")} trocas/dia`
            : null,
          formatTick: (v: number) => `${Math.round(v)}`,
          accessibleSummary: `Fraldas de ${periodSubtitle}: ${report.diaper.totalChanges} troca(s), média ${report.diaper.totalPerDay.toFixed(1).replace(".", ",")} trocas/dia.`,
        };
      }
      case "total_events":
      default: {
        const data: ChartBarDatum[] = report.series.map((b) => ({
          key: b.key,
          shortLabel: b.shortLabel,
          fullLabel: b.fullLabel,
          value: b.totalEvents,
          hasAnyRecord: b.hasAnyRecord,
          formattedValue: `${b.totalEvents} ${b.totalEvents === 1 ? "registro" : "registros"}`,
          dateKeys: b.dateKeys,
        }));
        return {
          title: "Evolução total de registros filtrados",
          subtitle: `${periodSubtitle} · Total sincronizado com as ${report.selectedCategories.length} categoria(s) selecionada(s).`,
          unitLabel: "reg.",
          barColor: "#7C3AED",
          data,
          dailyAverageValue: isDayGrouping ? report.totalEventsPerDay : null,
          dailyAverageLabel: isDayGrouping
            ? `${report.totalEventsPerDay.toFixed(1).replace(".", ",")} reg./dia`
            : null,
          formatTick: (v: number) => `${Math.round(v)}`,
          accessibleSummary: report.accessibleSummary,
        };
      }
    }
  }, [report, effectiveMetric, grouping]);

  const hasCustomFilters =
    preset !== "last_7_days" ||
    !categorySelection.selectAll ||
    grouping !== "day" ||
    comparePrevious ||
    activeBabyId !== selectedBabyId;

  function handleSelectPreset(nextPreset: Exclude<ReportDatePreset, "custom">) {
    const range = resolveReportDatePreset(nextPreset, timeZone);
    setPreset(nextPreset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setDrillDown(null);
  }

  function handleResetFilters() {
    const range = resolveReportDatePreset("last_7_days", timeZone);
    setPreset("last_7_days");
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setCategorySelection(createAllCategoriesSelection());
    setGrouping("day");
    setComparePrevious(false);
    setReportBabyId(selectedBabyId);
    setDrillDown(null);
  }

  function handleExportCsv() {
    if (!report) return;
    const csv = buildReportCsvContent({
      familyName,
      babyName: activeBabyName,
      report,
      comparison,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-babycare-${slugify(activeBabyName)}-${startDate}-a-${endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setExportNotice(
      "Arquivo CSV exportado localmente com os filtros ativos (compatível com Excel pt-BR).",
    );
  }

  function handleExportPdf() {
    if (!report) return;
    const pdfBytes = buildReportPdfBytes({
      familyName,
      babyName: activeBabyName,
      report,
      comparison,
    });
    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], {
      type: "application/pdf",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-babycare-${slugify(activeBabyName)}-${startDate}-a-${endDate}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setExportNotice(
      "Relatório em PDF gerado localmente no aparelho (privado, sem link público).",
    );
  }

  function openDrillDown(filter: ReportDrillDownFilter) {
    setDrillDown(filter);
    setActiveTab("history");
  }

  const modeTabs: Array<{
    id: ReportViewTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "overview",
      label: "Resumo geral",
      icon: <BarChart3 aria-hidden="true" className="h-3.5 w-3.5" />,
    },
    {
      id: "evolution",
      label: "Evolução",
      icon: <TrendingUp aria-hidden="true" className="h-3.5 w-3.5" />,
    },
    {
      id: "categories",
      label: "Médias e categorias",
      icon: <Layers aria-hidden="true" className="h-3.5 w-3.5" />,
    },
    {
      id: "distribution",
      label: "Distribuição",
      icon: <PieChart aria-hidden="true" className="h-3.5 w-3.5" />,
    },
    {
      id: "comparison",
      label: "Comparativo",
      icon: <GitCompareArrows aria-hidden="true" className="h-3.5 w-3.5" />,
    },
    {
      id: "history",
      label: `Histórico (${report?.totalEvents ?? 0})`,
      icon: <ListOrdered aria-hidden="true" className="h-3.5 w-3.5" />,
    },
  ];

  const maxCategoryCount = Math.max(
    1,
    ...(report?.categoryTotals.map((c) => c.count) ?? [1]),
  );

  return (
    <section className="space-y-5">
      {/* Cabeçalho principal + Exportação local CSV/PDF */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#172554]">
            Relatórios · {activeBabyName}
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {validation.valid
              ? `Período inclusivo: ${formatIsoDateBR(startDate)} até ${formatIsoDateBR(endDate)} (${validation.daysCount} ${validation.daysCount === 1 ? "dia" : "dias"})`
              : "Selecione um período válido para consultar os indicadores reais."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#F3EEFF] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6D28D9]">
            {loading
              ? "Carregando..."
              : `${report?.totalEvents ?? 0} ${(report?.totalEvents ?? 0) === 1 ? "registro" : "registros"}`}
          </span>

          {report && !loading && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-bold text-[#172554] transition hover:border-[#A78BFA] hover:bg-[#FAF8FF]"
              >
                <FileSpreadsheet aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 text-xs font-bold text-[#6D28D9] transition hover:bg-[#F3EEFF]"
              >
                <FileText aria-hidden="true" className="h-3.5 w-3.5" />
                <span>PDF</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={refetch}
            disabled={loading || !validation.valid}
            aria-label="Atualizar dados do relatório"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#A78BFA] hover:text-[#7C3AED] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-emerald-900"
        >
          <span className="inline-flex items-center gap-2">
            <Download className="h-4 w-4 shrink-0 text-emerald-600" />
            {exportNotice}
          </span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="cursor-pointer font-bold underline"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Filtros globais sincronizados */}
      <ReportFiltersBar
        babies={babies}
        selectedBabyId={activeBabyId}
        onSelectBaby={(nextId) => {
          setReportBabyId(nextId);
          setDrillDown(null);
          onSelectBaby(nextId);
        }}
        preset={preset}
        startDate={startDate}
        endDate={endDate}
        validation={validation}
        onSelectPreset={handleSelectPreset}
        onChangeStartDate={(v) => {
          setPreset("custom");
          setStartDate(v);
          setDrillDown(null);
        }}
        onChangeEndDate={(v) => {
          setPreset("custom");
          setEndDate(v);
          setDrillDown(null);
        }}
        categorySelection={categorySelection}
        onToggleCategory={(target) => {
          setCategorySelection((prev) =>
            toggleReportCategorySelection(prev, target),
          );
          setDrillDown(null);
        }}
        grouping={grouping}
        onChangeGrouping={setGrouping}
        comparePrevious={comparePrevious}
        onToggleComparePrevious={setComparePrevious}
        hasCustomFilters={hasCustomFilters}
        onResetFilters={handleResetFilters}
      />

      {truncated && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-[#FFFBEB] px-4 py-3 text-xs text-amber-950"
        >
          O período selecionado superou 5.000 registros; reduza a janela de datas
          para consolidar 100% dos eventos.
        </div>
      )}

      {/* Estados reais: Inválido / Carregando / Erro / Vazio / Consolidado */}
      {!validation.valid || !report ? null : loading ? (
        <div
          role="status"
          className="flex items-center justify-center gap-3 rounded-[24px] border border-[#E2E8F0] bg-white p-10 text-sm font-bold text-[#64748B]"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[#7C3AED]" />
          <span>Consultando registros reais do período selecionado...</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-red-200 bg-[#FEF2F2] p-5 text-xs text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-extrabold">
                Não foi possível carregar os relatórios
              </p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={refetch}
            className="min-h-10 cursor-pointer rounded-xl bg-red-600 px-3.5 text-xs font-extrabold text-white hover:bg-red-700"
          >
            Tentar novamente
          </button>
        </div>
      ) : report.totalEvents === 0 && !comparePrevious ? (
        <EmptyState
          title="Sem registros para os filtros selecionados"
          description="Nenhum evento foi encontrado no intervalo e nas categorias escolhidas. Um dia sem registro não significa ausência confirmada de ocorrência."
          icon={<BarChart3 aria-hidden="true" className="h-6 w-6" />}
          actionLabel={canRegisterEvents ? "Registrar atividade" : undefined}
          onAction={canRegisterEvents ? onOpenRegister : undefined}
        />
      ) : (
        <div className="space-y-5">
          {/* Modos de visualização do relatório */}
          <div
            role="tablist"
            aria-label="Modos de visualização do relatório"
            className="flex flex-wrap gap-1.5 rounded-[20px] border border-[#E2E8F0] bg-white p-2 shadow-[0_2px_10px_-2px_rgba(23,37,84,0.04)]"
          >
            {modeTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (tab.id === "comparison" && !comparePrevious) {
                      setComparePrevious(true);
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    active
                      ? "bg-[#7C3AED] text-white shadow-2xs"
                      : "text-[#475569] hover:bg-[#FAF8FF] hover:text-[#172554]"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Gráfico interativo corrigido (Resumo geral + Evolução) */}
          {(activeTab === "overview" || activeTab === "evolution") &&
            chartConfig && (
              <div className="space-y-3">
                {/* Seletor de métrica (nunca mistura unidades incompatíveis) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-extrabold text-[#475569]">
                    Métrica do gráfico:
                  </span>
                  {availableMetrics.map((m) => {
                    const active = effectiveMetric === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedMetric(m.id)}
                        className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                          active
                            ? "border-[#172554] bg-[#172554] text-white"
                            : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <ResponsiveBarChart
                  title={chartConfig.title}
                  subtitle={chartConfig.subtitle}
                  unitLabel={chartConfig.unitLabel}
                  barColor={chartConfig.barColor}
                  data={chartConfig.data}
                  dailyAverageValue={chartConfig.dailyAverageValue}
                  dailyAverageLabel={chartConfig.dailyAverageLabel}
                  accessibleSummary={chartConfig.accessibleSummary}
                  formatTick={chartConfig.formatTick}
                  onSelectBar={(datum) =>
                    openDrillDown({
                      label: datum.fullLabel,
                      dateKeys: datum.dateKeys,
                    })
                  }
                />

                {/* Na aba Evolução, exibe também o gráfico separado de temperatura (°C) se existir */}
                {activeTab === "evolution" &&
                  report.health.temperaturePoints.length > 0 && (
                    <TemperatureLineChart
                      points={report.health.temperaturePoints}
                      periodLabel={`${report.startDateBr} a ${report.endDateBr}`}
                      onSelectPoint={(pt) =>
                        openDrillDown({
                          label: `Temperatura ${pt.dateTimeBr}`,
                          eventId: pt.eventId,
                        })
                      }
                    />
                  )}
              </div>
            )}

          {/* Distribuição por categoria e tipo */}
          {activeTab === "distribution" && (
            <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
              <h2 className="text-base font-extrabold text-[#172554]">
                Distribuição de registros por macrocategoria
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Total exato: {report.totalEvents} registro(s). Toque em uma
                barra para abrir o histórico daquela categoria.
              </p>

              <div className="mt-4 space-y-3">
                {report.categoryTotals.map((row) => {
                  const meta = EVENT_CATEGORY_META[row.category];
                  const pct =
                    report.totalEvents > 0
                      ? Math.round((row.count / report.totalEvents) * 100)
                      : 0;
                  const barWidth =
                    row.count > 0
                      ? Math.max(6, Math.round((row.count / maxCategoryCount) * 100))
                      : 0;
                  return (
                    <button
                      key={row.category}
                      type="button"
                      onClick={() =>
                        openDrillDown({
                          label: REPORT_CATEGORY_LABELS_PT_BR[row.category],
                          category: row.category,
                        })
                      }
                      className="block w-full cursor-pointer space-y-1.5 rounded-2xl p-2 text-left transition hover:bg-[#FAF8FF]"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-[#172554]">
                          {row.label}
                        </span>
                        <span className="font-bold tabular-nums text-[#475569]">
                          {row.count} ({pct}%) ·{" "}
                          {row.dailyAverage.toFixed(1).replace(".", ",")}/dia
                        </span>
                      </div>
                      <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                        {barWidth > 0 && (
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${barWidth}%`,
                              backgroundColor: meta.dotColor,
                            }}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Médias por dia + Análises específicas das 7 macrocategorias */}
          {(activeTab === "overview" ||
            activeTab === "categories" ||
            activeTab === "distribution") && (
            <DailyAveragesAndCategories
              report={report}
              viewMode={
                activeTab === "distribution"
                  ? "distribution"
                  : activeTab === "categories"
                    ? "categories"
                    : "averages"
              }
              onDrillDownCategory={(cat) =>
                openDrillDown({
                  label: REPORT_CATEGORY_LABELS_PT_BR[cat],
                  category: cat,
                })
              }
              onSelectTemperaturePoint={(pt) =>
                openDrillDown({
                  label: `Temperatura ${pt.dateTimeBr}`,
                  eventId: pt.eventId,
                })
              }
            />
          )}

          {/* Comparativo de períodos */}
          {(activeTab === "comparison" ||
            (activeTab === "overview" && comparePrevious)) &&
            comparison && <PeriodComparisonSection comparison={comparison} />}

          {/* Histórico detalhado */}
          {activeTab === "history" && (
            <ReportHistoryTable
              events={report.filteredEvents}
              timeZone={timeZone}
              drillDown={drillDown}
              onClearDrillDown={() => setDrillDown(null)}
              canEditEvent={
                permissions
                  ? (ev) =>
                      canUserEditEvent({
                        isAdmin,
                        userId,
                        permissions,
                        event: ev,
                      })
                  : undefined
              }
              onEditEvent={onEditEvent}
            />
          )}
        </div>
      )}

      {/* Nota não-clínica obrigatória */}
      <div className="flex items-start gap-2.5 rounded-[20px] border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3 text-xs leading-relaxed text-[#0C4A6E]">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]"
        />
        <span>
          <strong>Nota informativa:</strong> os relatórios do BabyCare
          consolidam exclusivamente os registros inseridos pela família, sem
          interpretação clínica, sem misturar unidades incompatíveis (ml, g, oz,
          porções, horas ou °C) e sem tratar dias sem registro como ausência
          confirmada do evento.
        </span>
      </div>
    </section>
  );
}
