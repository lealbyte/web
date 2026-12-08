"use client";

import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Info,
  Lock,
  Ruler,
  Scale,
  Stethoscope,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  HEIGHT_MEASUREMENT_METHOD_LABELS_PT_BR,
  type BabyGrowthMeasurementRecord,
  type WhoReferenceSex,
} from "@babycare/types";
import {
  WHO_CLINICAL_DISCLAIMER,
  WHO_INDICATOR_META_PT_BR,
  WHO_MAX_AGE_DAYS,
  WHO_MISSING_SEX_MESSAGE,
  WHO_STANDARDS_VERSION,
  buildWhoReferenceCurveSeries,
  calculateAgeInDays,
  calculateDefaultWhoMonthRange,
  calculateWhoZScoreAndPercentile,
  formatBabyAgePtBr,
  formatCmPtBr,
  formatIsoDateBR,
  formatWeightPtBr,
  formatWhoPercentilePtBr,
  formatWhoZScorePtBr,
  getWhoReferenceSexLegendPtBr,
  whoMonthToDay,
  type WhoCurvePoint,
  type WhoIndicator,
  type WhoZCurveLevel,
} from "@babycare/domain";

interface WhoGrowthChartsProps {
  babyName: string;
  babyBirthDate: string | null;
  whoReferenceSex: WhoReferenceSex | null;
  timeZone: string;
  measurements: BabyGrowthMeasurementRecord[];
  onOpenBabyProfile?: () => void;
}

interface PlottedMeasurement {
  measurement: BabyGrowthMeasurementRecord;
  ageInDays: number;
  ageLabel: string;
  rawValue: number;
  plotValue: number;
  methodAdjustmentCm: number;
  zScore: number;
  percentile: number;
}

const MAX_CONNECTED_GAP_DAYS = 183; // ~6 meses: não ligar lacunas longas como se fossem acompanhamento contínuo

const INDICATORS: readonly WhoIndicator[] = [
  "weight_for_age",
  "length_height_for_age",
  "head_circumference_for_age",
] as const;

const START_MONTH_OPTIONS = Array.from({ length: 60 }, (_, i) => i); // 0..59
const END_MONTH_OPTIONS = Array.from({ length: 60 }, (_, i) => i + 1); // 1..60

function getRawValueForIndicator(
  m: BabyGrowthMeasurementRecord,
  indicator: WhoIndicator,
): number | null {
  if (indicator === "weight_for_age") return m.weight_kg;
  if (indicator === "length_height_for_age") return m.height_cm;
  return m.head_circumference_cm;
}

function formatIndicatorValue(value: number, indicator: WhoIndicator): string {
  return indicator === "weight_for_age"
    ? formatWeightPtBr(value)
    : formatCmPtBr(value);
}

function buildNiceYTicks(
  minVal: number,
  maxVal: number,
  indicator: WhoIndicator,
): { minTick: number; maxTick: number; ticks: number[] } {
  const span = Math.max(1, maxVal - minVal);
  let step: number;
  if (indicator === "weight_for_age") {
    step = span <= 7 ? 1 : span <= 16 ? 2 : 5;
  } else if (indicator === "length_height_for_age") {
    step = span <= 24 ? 2 : span <= 55 ? 5 : 10;
  } else {
    step = span <= 9 ? 1 : span <= 16 ? 2 : 4;
  }
  const minTick = Math.max(0, Math.floor(minVal / step) * step);
  const maxTick = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = minTick; v <= maxTick + 1e-6; v += step) {
    ticks.push(Number(v.toFixed(2)));
  }
  return { minTick, maxTick, ticks };
}

function buildXMonthTicks(minMonths: number, maxMonths: number): number[] {
  const span = Math.max(1, maxMonths - minMonths);
  const step =
    span <= 12 ? 1 : span <= 24 ? 2 : span <= 36 ? 3 : 6;

  const ticks: number[] = [minMonths];
  for (let m = minMonths + step; m < maxMonths; m += step) {
    // Evita rótulo colado no mês final
    if (maxMonths - m >= step * 0.55) {
      ticks.push(m);
    }
  }
  if (ticks[ticks.length - 1] !== maxMonths) {
    ticks.push(maxMonths);
  }
  return ticks;
}

function curveStrokeStyle(level: WhoZCurveLevel): {
  stroke: string;
  strokeWidth: number;
  dash?: string;
  labelColor: string;
} {
  if (level === 0) {
    return { stroke: "#059669", strokeWidth: 2.2, labelColor: "#047857" };
  }
  if (level === 2 || level === -2) {
    return {
      stroke: "#D97706",
      strokeWidth: 1.45,
      dash: "5 3",
      labelColor: "#B45309",
    };
  }
  if (level === 3 || level === -3) {
    return { stroke: "#DC2626", strokeWidth: 1.25, labelColor: "#B91C1C" };
  }
  return {
    stroke: "#94A3B8",
    strokeWidth: 1,
    dash: "3 3",
    labelColor: "#64748B",
  };
}

function pointsToPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  return pts
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
}

function buildBandPolygon(
  upper: Array<{ x: number; y: number }>,
  lower: Array<{ x: number; y: number }>,
): string {
  if (upper.length === 0 || lower.length === 0) return "";
  const combined = [...upper, ...[...lower].reverse()];
  return (
    combined
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ") + " Z"
  );
}

/**
 * Gráficos oficiais de crescimento WHO Child Growth Standards 2006 (0–60 meses).
 * Carrega estritamente os datasets oficiais do sexo de referência selecionado (Menina ou Menino),
 * com filtro dinâmico de mês inicial e mês final (padrão: 0 até idade atual em meses + 1).
 * Nunca usa curva unissex, nunca mistura sexos, nunca extrapola após 60 meses e nunca diagnostica.
 */
export function WhoGrowthCharts({
  babyName,
  babyBirthDate,
  whoReferenceSex,
  timeZone,
  measurements,
  onOpenBabyProfile,
}: WhoGrowthChartsProps) {
  const [activeIndicator, setActiveIndicator] =
    useState<WhoIndicator>("weight_for_age");

  const defaultRange = useMemo(
    () => calculateDefaultWhoMonthRange(babyBirthDate, new Date(), timeZone),
    [babyBirthDate, timeZone],
  );

  const [minMonths, setMinMonths] = useState<number>(
    () => defaultRange.minMonths,
  );
  const [maxMonths, setMaxMonths] = useState<number>(
    () => defaultRange.maxMonths,
  );
  const [selectedIdByIndicator, setSelectedIdByIndicator] = useState<
    Partial<Record<WhoIndicator, string>>
  >({});

  function handleChangeMinMonth(next: number) {
    const clamped = Math.max(0, Math.min(59, next));
    setMinMonths(clamped);
    if (clamped >= maxMonths) {
      setMaxMonths(Math.min(60, clamped + 1));
    }
  }

  function handleChangeMaxMonth(next: number) {
    const clamped = Math.max(1, Math.min(60, next));
    setMaxMonths(clamped);
    if (clamped <= minMonths) {
      setMinMonths(Math.max(0, clamped - 1));
    }
  }

  // Bloqueio obrigatório quando sexo de referência WHO não está definido
  if (whoReferenceSex !== "female" && whoReferenceSex !== "male") {
    return (
      <div className="mt-4 rounded-[22px] border border-amber-200 bg-amber-50/80 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
            <Lock aria-hidden="true" className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-extrabold text-[#172554]">
              Curvas oficiais WHO indisponíveis sem sexo de referência
            </h3>
            <p className="mt-1 text-xs font-bold text-amber-950">
              {WHO_MISSING_SEX_MESSAGE}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-900">
              A Organização Mundial da Saúde (WHO) publica tabelas e curvas
              separadas para meninas e meninos. O BabyCare não mistura referências
              nem estima o sexo automaticamente.
            </p>
            {onOpenBabyProfile && (
              <button
                type="button"
                onClick={onOpenBabyProfile}
                className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-2xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9]"
              >
                <span>Informar no cadastro de {babyName}</span>
              </button>
            )}
          </div>
        </div>

        <p className="mt-3 flex items-start gap-1.5 border-t border-amber-200/80 pt-2.5 text-[11px] text-amber-950">
          <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{WHO_CLINICAL_DISCLAIMER}</span>
        </p>
      </div>
    );
  }

  // Bloqueio seguro quando data de nascimento não está informada
  if (!babyBirthDate) {
    return (
      <div className="mt-4 rounded-[22px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-[#7C3AED]"
          />
          <div>
            <h3 className="text-sm font-extrabold text-[#172554]">
              Data de nascimento necessária para as curvas WHO
            </h3>
            <p className="mt-1 text-xs text-[#475569]">
              Informe a data de nascimento no cadastro de {babyName} para calcular
              a idade exata de cada medição nos gráficos oficiais WHO.
            </p>
            {onOpenBabyProfile && (
              <button
                type="button"
                onClick={onOpenBabyProfile}
                className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-2xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9]"
              >
                <span>Abrir cadastro de {babyName}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const indicatorMeta = WHO_INDICATOR_META_PT_BR[activeIndicator];
  const sexLegend = getWhoReferenceSexLegendPtBr(whoReferenceSex);
  const isGirl = whoReferenceSex === "female";

  const minDay = whoMonthToDay(minMonths);
  const maxDay = whoMonthToDay(maxMonths);
  const daySpan = Math.max(1, maxDay - minDay);

  const curveSeries = buildWhoReferenceCurveSeries({
    sex: whoReferenceSex,
    indicator: activeIndicator,
    minMonths,
    maxMonths,
  });

  // Medições válidas ordenadas cronologicamente para o indicador ativo
  const allIndicatorEvaluated: Array<{
    measurement: BabyGrowthMeasurementRecord;
    ageInDays: number | null;
    rawValue: number;
  }> = [];

  for (const m of measurements) {
    const raw = getRawValueForIndicator(m, activeIndicator);
    if (raw === null || raw === undefined) continue;
    const ageInDays = calculateAgeInDays(babyBirthDate, m.measured_on);
    allIndicatorEvaluated.push({ measurement: m, ageInDays, rawValue: raw });
  }

  allIndicatorEvaluated.sort((a, b) =>
    a.measurement.measured_on.localeCompare(b.measurement.measured_on),
  );

  const validWhoMeasurements = allIndicatorEvaluated.filter(
    (item): item is { measurement: BabyGrowthMeasurementRecord; ageInDays: number; rawValue: number } =>
      item.ageInDays !== null &&
      item.ageInDays >= 0 &&
      item.ageInDays <= WHO_MAX_AGE_DAYS,
  );

  const hiddenByRangeCount = validWhoMeasurements.filter(
    (item) => item.ageInDays < minDay || item.ageInDays > maxDay,
  ).length;

  const over60mCount = allIndicatorEvaluated.filter(
    (item) => item.ageInDays !== null && item.ageInDays > WHO_MAX_AGE_DAYS,
  ).length;

  function expandToCoverAllMeasurements() {
    if (validWhoMeasurements.length === 0) return;
    const earliestDay = Math.min(...validWhoMeasurements.map((m) => m.ageInDays));
    const latestDay = Math.max(...validWhoMeasurements.map((m) => m.ageInDays));
    const nextMin = Math.max(0, Math.min(minMonths, Math.floor(earliestDay / 30.4375)));
    const nextMax = Math.min(
      60,
      Math.max(maxMonths, Math.ceil(latestDay / 30.4375), nextMin + 1),
    );
    setMinMonths(nextMin);
    setMaxMonths(nextMax);
  }

  const plotted: PlottedMeasurement[] = [];
  for (const item of validWhoMeasurements) {
    if (item.ageInDays < minDay || item.ageInDays > maxDay) {
      continue;
    }
    const calc = calculateWhoZScoreAndPercentile({
      sex: whoReferenceSex,
      indicator: activeIndicator,
      ageInDays: item.ageInDays,
      value: item.rawValue,
      heightMeasurementMethod: item.measurement.height_measurement_method,
    });
    if (calc.status !== "ok") continue;

    plotted.push({
      measurement: item.measurement,
      ageInDays: item.ageInDays,
      ageLabel: formatBabyAgePtBr(
        babyBirthDate,
        new Date(`${item.measurement.measured_on}T12:00:00Z`),
        "UTC",
      ),
      rawValue: calc.rawValue,
      plotValue: calc.adjustedValue,
      methodAdjustmentCm: calc.methodAdjustmentCm,
      zScore: calc.zScore,
      percentile: calc.percentile,
    });
  }

  // Ponto selecionado no tooltip (padrão: último ponto plotado)
  const storedSelectedId = selectedIdByIndicator[activeIndicator];
  const selectedIndex = (() => {
    if (plotted.length === 0) return -1;
    if (storedSelectedId) {
      const idx = plotted.findIndex(
        (p) => p.measurement.id === storedSelectedId,
      );
      if (idx >= 0) return idx;
    }
    return plotted.length - 1;
  })();
  const selectedPoint = selectedIndex >= 0 ? plotted[selectedIndex]! : null;

  // Escala do eixo Y (cobrindo curvas -3 a +3 no recorte selecionado e todos os pontos reais)
  const curveMin =
    curveSeries.length > 0
      ? Math.min(...curveSeries.flatMap((s) => s.points.map((p) => p.value)))
      : 0;
  const curveMax =
    curveSeries.length > 0
      ? Math.max(...curveSeries.flatMap((s) => s.points.map((p) => p.value)))
      : 10;
  const dataMin =
    plotted.length > 0
      ? Math.min(curveMin, ...plotted.map((p) => p.plotValue))
      : curveMin;
  const dataMax =
    plotted.length > 0
      ? Math.max(curveMax, ...plotted.map((p) => p.plotValue))
      : curveMax;
  const { minTick, maxTick, ticks: yTicks } = buildNiceYTicks(
    dataMin,
    dataMax,
    activeIndicator,
  );

  // Dimensões SVG
  const svgW = 600;
  const svgH = 310;
  const padL = 44;
  const padR = 34;
  const padT = 18;
  const padB = 38;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const ySpan = Math.max(1, maxTick - minTick);

  const xForDay = (day: number) => padL + ((day - minDay) / daySpan) * plotW;
  const yForVal = (val: number) =>
    padT + plotH - ((val - minTick) / ySpan) * plotH;

  // Ticks do eixo X em meses dinâmicos
  const xMonthTicks = buildXMonthTicks(minMonths, maxMonths);

  // Faixas sombreadas (-2 a +2) divididas em 0..730 e 731..1856 quando altura cruza 24 meses
  const splitHeightAt24m =
    activeIndicator === "length_height_for_age" &&
    minDay <= 730 &&
    maxDay >= 731;

  const mapCurvePts = (pts: WhoCurvePoint[]) =>
    pts.map((p) => ({ x: xForDay(p.day), y: yForVal(p.value) }));

  const curveNeg2 = curveSeries.find((s) => s.level === -2)?.points ?? [];
  const curvePos2 = curveSeries.find((s) => s.level === 2)?.points ?? [];

  const bandPaths: string[] = [];
  if (curveNeg2.length > 0 && curvePos2.length > 0) {
    if (splitHeightAt24m) {
      bandPaths.push(
        buildBandPolygon(
          mapCurvePts(curvePos2.filter((p) => p.day <= 730)),
          mapCurvePts(curveNeg2.filter((p) => p.day <= 730)),
        ),
      );
      bandPaths.push(
        buildBandPolygon(
          mapCurvePts(curvePos2.filter((p) => p.day >= 731)),
          mapCurvePts(curveNeg2.filter((p) => p.day >= 731)),
        ),
      );
    } else {
      bandPaths.push(
        buildBandPolygon(mapCurvePts(curvePos2), mapCurvePts(curveNeg2)),
      );
    }
  }

  // Segmentos de pontos reais (quebra a linha se a lacuna for > 183 dias)
  const plottedSegments: PlottedMeasurement[][] = [];
  let hasLongGap = false;
  for (const pt of plotted) {
    const currentSeg = plottedSegments[plottedSegments.length - 1];
    if (!currentSeg) {
      plottedSegments.push([pt]);
    } else {
      const prev = currentSeg[currentSeg.length - 1]!;
      if (pt.ageInDays - prev.ageInDays > MAX_CONNECTED_GAP_DAYS) {
        hasLongGap = true;
        plottedSegments.push([pt]);
      } else {
        currentSeg.push(pt);
      }
    }
  }

  const rangeLabel = `${minMonths}–${maxMonths} ${maxMonths === 1 && minMonths === 0 ? "mês" : "meses"}`;
  const isDefaultAgePreset =
    minMonths === defaultRange.minMonths && maxMonths === defaultRange.maxMonths;
  const is24mPreset = minMonths === 0 && maxMonths === 24;
  const is60mPreset = minMonths === 0 && maxMonths === 60;

  const accessibleSummary =
    plotted.length === 0
      ? `${indicatorMeta.title} (${sexLegend}, ${rangeLabel}): nenhuma medição registrada nesta faixa etária.`
      : `${indicatorMeta.title} (${sexLegend}, ${rangeLabel}): ${plotted.length} medição(ões) plotada(s). Mais recente em ${formatIsoDateBR(plotted[plotted.length - 1]!.measurement.measured_on)}: ${formatIndicatorValue(plotted[plotted.length - 1]!.rawValue, activeIndicator)} (escore-z ${formatWhoZScorePtBr(plotted[plotted.length - 1]!.zScore)}, percentil ${formatWhoPercentilePtBr(plotted[plotted.length - 1]!.percentile)}).`;

  return (
    <div className="mt-4 rounded-[22px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:p-4">
      {/* Abas dos 3 gráficos WHO separados */}
      <div
        role="tablist"
        aria-label="Indicadores oficiais de crescimento WHO"
        className="grid grid-cols-3 gap-1.5"
      >
        {INDICATORS.map((ind) => {
          const meta = WHO_INDICATOR_META_PT_BR[ind];
          const active = activeIndicator === ind;
          const count = measurements.filter(
            (m) => getRawValueForIndicator(m, ind) !== null,
          ).length;
          return (
            <button
              key={ind}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveIndicator(ind)}
              className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-2xl border px-2 py-1.5 text-center transition sm:flex-row sm:gap-1.5 ${
                active
                  ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs"
                  : "border-[#E2E8F0] bg-white text-[#172554] hover:border-[#C4B5FD]"
              }`}
            >
              {ind === "weight_for_age" ? (
                <Scale aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              ) : ind === "length_height_for_age" ? (
                <Ruler aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <TrendingUp
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                />
              )}
              <span className="text-[11px] font-extrabold leading-tight">
                {meta.shortTitle}
              </span>
              <span
                className={`hidden rounded-full px-1.5 py-0.5 text-[10px] font-bold sm:inline ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Cabeçalho do gráfico selecionado + seletores dinâmicos de mês inicial e final */}
      <div className="mt-3 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#172554]">
              {indicatorMeta.title} ({indicatorMeta.unit})
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                  isGirl
                    ? "border-[#FBCFE8] bg-[#FDF2F8] text-[#BE185D]"
                    : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                }`}
              >
                {sexLegend}
              </span>
              <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#475569] tabular-nums">
                {rangeLabel}
              </span>
            </div>
          </div>

          {/* Atalhos rápidos */}
          <div
            role="group"
            aria-label="Atalhos de faixa etária do gráfico WHO"
            className="flex flex-wrap items-center gap-1"
          >
            <button
              type="button"
              aria-pressed={isDefaultAgePreset}
              onClick={() => {
                setMinMonths(defaultRange.minMonths);
                setMaxMonths(defaultRange.maxMonths);
              }}
              className={`min-h-8 cursor-pointer rounded-full px-2.5 text-[11px] font-extrabold transition ${
                isDefaultAgePreset
                  ? "bg-[#172554] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#A78BFA]"
              }`}
            >
              Idade atual (0–{defaultRange.maxMonths}m)
            </button>
            <button
              type="button"
              aria-pressed={is24mPreset}
              onClick={() => {
                setMinMonths(0);
                setMaxMonths(24);
              }}
              className={`min-h-8 cursor-pointer rounded-full px-2.5 text-[11px] font-extrabold transition ${
                is24mPreset
                  ? "bg-[#172554] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#A78BFA]"
              }`}
            >
              0–24m
            </button>
            <button
              type="button"
              aria-pressed={is60mPreset}
              onClick={() => {
                setMinMonths(0);
                setMaxMonths(60);
              }}
              className={`min-h-8 cursor-pointer rounded-full px-2.5 text-[11px] font-extrabold transition ${
                is60mPreset
                  ? "bg-[#172554] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#A78BFA]"
              }`}
            >
              0–60m
            </button>
          </div>
        </div>

        {/* Filtro dinâmico: Mês inicial e Mês final (0 a 60 meses) */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2.5 sm:max-w-sm">
          <div>
            <label
              htmlFor="who-min-month"
              className="block text-[10px] font-bold uppercase tracking-wide text-[#64748B]"
            >
              Mês inicial
            </label>
            <select
              id="who-min-month"
              value={minMonths}
              onChange={(e) => handleChangeMinMonth(Number(e.target.value))}
              className="mt-1 min-h-9 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-extrabold text-[#172554] focus:border-[#7C3AED] focus:outline-none"
            >
              {START_MONTH_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m === 1 ? "1 mês" : `${m} meses`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="who-max-month"
              className="block text-[10px] font-bold uppercase tracking-wide text-[#64748B]"
            >
              Mês final
            </label>
            <select
              id="who-max-month"
              value={maxMonths}
              onChange={(e) => handleChangeMaxMonth(Number(e.target.value))}
              className="mt-1 min-h-9 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-extrabold text-[#172554] focus:border-[#7C3AED] focus:outline-none"
            >
              {END_MONTH_OPTIONS.map((m) => (
                <option key={m} value={m} disabled={m <= minMonths}>
                  {m} {m === 1 ? "mês" : "meses"}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Aviso quando há medições fora do recorte de meses selecionado */}
      {hiddenByRangeCount > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-[11px] text-[#5B21B6]">
          <span>
            Existem {hiddenByRangeCount} medição(ões) fora do recorte atual (
            {rangeLabel}).
          </span>
          <button
            type="button"
            onClick={expandToCoverAllMeasurements}
            className="cursor-pointer font-extrabold underline"
          >
            Mostrar todas no gráfico
          </button>
        </div>
      )}

      {/* Aviso de não extrapolação acima de 60 meses */}
      {over60mCount > 0 && (
        <p className="mt-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          {over60mCount} medição(ões) acima de 60 meses completos não são plotadas
          neste gráfico, pois os padrões WHO aqui utilizados cobrem estritamente
          de 0 a 60 meses (sem extrapolação). Elas permanecem no histórico abaixo.
        </p>
      )}

      {/* Canvas SVG do gráfico WHO */}
      <div className="mt-3 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-2 sm:p-3">
        <svg
          role="img"
          aria-label={accessibleSummary}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full select-none"
        >
          <title>
            {indicatorMeta.title} — {sexLegend} ({rangeLabel})
          </title>
          <desc>{accessibleSummary}</desc>

          {/* Grade horizontal (Eixo Y) */}
          {yTicks.map((tick) => {
            const y = yForVal(tick);
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="0.9"
                />
                <text
                  x={padL - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Grade vertical (Eixo X — meses) */}
          {xMonthTicks.map((m) => {
            const day = whoMonthToDay(m);
            const x = xForDay(day);
            return (
              <g key={`x-${m}`}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="#F1F5F9"
                  strokeWidth="0.9"
                />
                <text
                  x={x}
                  y={padT + plotH + 15}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {m}
                </text>
              </g>
            );
          })}

          {/* Rótulos dos eixos */}
          <text
            x={padL + plotW / 2}
            y={svgH - 4}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#475569"
          >
            Idade (meses)
          </text>
          <text
            x={13}
            y={padT + plotH / 2}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#475569"
            transform={`rotate(-90 13 ${padT + plotH / 2})`}
          >
            {indicatorMeta.unit}
          </text>

          {/* Faixa de referência sombreada entre -2 e +2 */}
          {bandPaths.map((d, idx) => (
            <path
              key={`band-${idx}`}
              d={d}
              fill="#10B981"
              fillOpacity="0.08"
            />
          ))}

          {/* Marco da transição WHO 24m (comprimento deitado -> altura em pé) */}
          {splitHeightAt24m && (
            <g>
              <line
                x1={xForDay(730.5)}
                y1={padT}
                x2={xForDay(730.5)}
                y2={padT + plotH}
                stroke="#94A3B8"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <text
                x={xForDay(730.5) + 4}
                y={padT + 11}
                fontSize="8.5"
                fontWeight="700"
                fill="#64748B"
              >
                24m: em pé
              </text>
            </g>
          )}

          {/* 7 Curvas oficiais WHO (-3, -2, -1, 0, +1, +2, +3) */}
          {curveSeries.map((series) => {
            const style = curveStrokeStyle(series.level);
            const lastPt = series.points[series.points.length - 1];
            const pathStrings = splitHeightAt24m
              ? [
                  pointsToPath(
                    mapCurvePts(series.points.filter((p) => p.day <= 730)),
                  ),
                  pointsToPath(
                    mapCurvePts(series.points.filter((p) => p.day >= 731)),
                  ),
                ]
              : [pointsToPath(mapCurvePts(series.points))];

            return (
              <g key={`curve-${series.level}`}>
                {pathStrings.map((d, idx) => (
                  <path
                    key={`c-${series.level}-${idx}`}
                    d={d}
                    fill="none"
                    stroke={style.stroke}
                    strokeWidth={style.strokeWidth}
                    strokeDasharray={style.dash}
                    strokeLinecap="round"
                  />
                ))}
                {lastPt && (
                  <text
                    x={svgW - padR + 5}
                    y={yForVal(lastPt.value) + 3.5}
                    fontSize="9.5"
                    fontWeight={series.level === 0 ? "800" : "700"}
                    fill={style.labelColor}
                  >
                    {series.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Linhas conectando medições reais apenas quando a lacuna <= 6 meses */}
          {plottedSegments.map((seg, segIdx) => {
            if (seg.length < 2) return null;
            const d = pointsToPath(
              seg.map((pt) => ({
                x: xForDay(pt.ageInDays),
                y: yForVal(pt.plotValue),
              })),
            );
            return (
              <path
                key={`seg-${segIdx}`}
                d={d}
                fill="none"
                stroke="#4F46E5"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {/* Pontos reais medidos (clicáveis/tocáveis) */}
          {plotted.map((pt) => {
            const cx = xForDay(pt.ageInDays);
            const cy = yForVal(pt.plotValue);
            const isSelected = selectedPoint?.measurement.id === pt.measurement.id;
            return (
              <g
                key={pt.measurement.id}
                role="button"
                tabIndex={0}
                aria-label={`Medição em ${formatIsoDateBR(pt.measurement.measured_on)}: ${formatIndicatorValue(pt.rawValue, activeIndicator)}, escore-z ${formatWhoZScorePtBr(pt.zScore)}, percentil ${formatWhoPercentilePtBr(pt.percentile)}`}
                onClick={() =>
                  setSelectedIdByIndicator((prev) => ({
                    ...prev,
                    [activeIndicator]: pt.measurement.id,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedIdByIndicator((prev) => ({
                      ...prev,
                      [activeIndicator]: pt.measurement.id,
                    }));
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* Alvo de toque amplo para mobile */}
                <circle cx={cx} cy={cy} r="14" fill="transparent" />
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="9"
                    fill="#7C3AED"
                    fillOpacity="0.18"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? "5.5" : "4.5"}
                  fill={isSelected ? "#7C3AED" : "#4F46E5"}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                >
                  <title>
                    {formatIsoDateBR(pt.measurement.measured_on)} ({pt.ageLabel}):{" "}
                    {formatIndicatorValue(pt.rawValue, activeIndicator)} · z{" "}
                    {formatWhoZScorePtBr(pt.zScore)} (P
                    {formatWhoPercentilePtBr(pt.percentile)})
                  </title>
                </circle>
              </g>
            );
          })}
        </svg>

        {/* Legenda explícita das curvas e fonte WHO */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-[10px] text-[#64748B]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 font-bold text-[#047857]">
              <span className="inline-block h-0.5 w-3.5 bg-[#059669]" />0 (mediana)
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#64748B]">
              <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-[#94A3B8]" />
              ±1
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
              <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-[#D97706]" />
              ±2
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#B91C1C]">
              <span className="inline-block h-0.5 w-3.5 bg-[#DC2626]" />
              ±3
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[#4F46E5]">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#4F46E5]" />
              Medição real
            </span>
          </div>
          <span className="font-semibold text-[#475569]">
            {WHO_STANDARDS_VERSION}
          </span>
        </div>

        {hasLongGap && (
          <p className="mt-1.5 text-[10px] text-[#64748B]">
            Lacunas superiores a 6 meses entre medições não são ligadas por linha
            contínua.
          </p>
        )}
      </div>

      {/* Painel interativo de detalhe da medição selecionada (Tooltip acessível em Mobile e Desktop) */}
      {selectedPoint ? (
        <div className="mt-3 rounded-2xl border border-[#DDD6FE] bg-white p-3.5 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#6D28D9] tabular-nums">
                {formatIsoDateBR(selectedPoint.measurement.measured_on)}
                {selectedPoint.measurement.measured_time
                  ? ` · ${selectedPoint.measurement.measured_time.slice(0, 5)}`
                  : ""}
              </span>
              <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-bold text-[#475569]">
                {selectedPoint.ageLabel} ({selectedPoint.ageInDays} dias)
              </span>
            </div>

            {plotted.length > 1 && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Medição anterior no gráfico"
                  disabled={selectedIndex <= 0}
                  onClick={() => {
                    if (selectedIndex > 0) {
                      setSelectedIdByIndicator((prev) => ({
                        ...prev,
                        [activeIndicator]:
                          plotted[selectedIndex - 1]!.measurement.id,
                      }));
                    }
                  }}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#172554] hover:bg-[#F8FAFC] disabled:opacity-40"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </button>
                <span className="px-1 text-[11px] font-bold text-[#64748B] tabular-nums">
                  {selectedIndex + 1}/{plotted.length}
                </span>
                <button
                  type="button"
                  aria-label="Próxima medição no gráfico"
                  disabled={selectedIndex >= plotted.length - 1}
                  onClick={() => {
                    if (selectedIndex < plotted.length - 1) {
                      setSelectedIdByIndicator((prev) => ({
                        ...prev,
                        [activeIndicator]:
                          plotted[selectedIndex + 1]!.measurement.id,
                      }));
                    }
                  }}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#172554] hover:bg-[#F8FAFC] disabled:opacity-40"
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">
                Valor medido
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-[#172554] tabular-nums">
                {formatIndicatorValue(selectedPoint.rawValue, activeIndicator)}
              </p>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#047857]">
                Escore-z (WHO)
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-[#065F46] tabular-nums">
                {formatWhoZScorePtBr(selectedPoint.zScore)}
              </p>
            </div>
            <div className="rounded-xl bg-[#EFF6FF] p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#1D4ED8]">
                Percentil
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-[#1E3A8A] tabular-nums">
                {formatWhoPercentilePtBr(selectedPoint.percentile)}
              </p>
            </div>
          </div>

          {/* Técnica de comprimento/altura e eventual correção metodológica WHO de 0,7 cm */}
          {activeIndicator === "length_height_for_age" &&
            selectedPoint.measurement.height_measurement_method && (
              <p className="mt-2 text-[11px] text-[#475569]">
                <strong className="text-[#172554]">Técnica:</strong>{" "}
                {
                  HEIGHT_MEASUREMENT_METHOD_LABELS_PT_BR[
                    selectedPoint.measurement.height_measurement_method
                  ]
                }
                {selectedPoint.methodAdjustmentCm !== 0 && (
                  <>
                    {" "}
                    (ajuste metodológico WHO de{" "}
                    {selectedPoint.methodAdjustmentCm > 0 ? "+0,7 cm" : "-0,7 cm"}{" "}
                    aplicado apenas ao cálculo de referência; valor salvo mantido
                    em {formatCmPtBr(selectedPoint.rawValue)}).
                  </>
                )}
              </p>
            )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
            {selectedPoint.measurement.appointment_title && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-bold text-[#1D4ED8]">
                <Calendar aria-hidden="true" className="h-3 w-3 shrink-0" />
                <span>
                  Consulta: {selectedPoint.measurement.appointment_title}
                </span>
              </span>
            )}
            {selectedPoint.measurement.doctor_label && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] px-2.5 py-0.5 font-bold text-[#6D28D9]">
                <Stethoscope aria-hidden="true" className="h-3 w-3 shrink-0" />
                <span>{selectedPoint.measurement.doctor_label}</span>
              </span>
            )}
            <span>
              Registrado por{" "}
              <strong className="text-[#172554]">
                {selectedPoint.measurement.author_name}
              </strong>
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-3.5 py-3 text-center text-xs text-[#64748B]">
          Nenhuma medição de{" "}
          <strong className="text-[#172554]">
            {indicatorMeta.title.toLowerCase()}
          </strong>{" "}
          registrada na faixa {rangeLabel}. As curvas oficiais ({sexLegend}) já
          estão prontas para exibir o primeiro registro.
        </p>
      )}

      {/* Aviso clínico permanente obrigatório */}
      <p className="mt-3 flex items-start gap-1.5 border-t border-[#E2E8F0] pt-2.5 text-[11px] leading-relaxed text-[#475569]">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7C3AED]"
        />
        <span>{WHO_CLINICAL_DISCLAIMER}</span>
      </p>
    </div>
  );
}
