"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export interface ChartBarDatum {
  key: string;
  shortLabel: string;
  fullLabel: string;
  value: number;
  hasAnyRecord: boolean;
  formattedValue: string;
  dateKeys: string[];
}

interface ResponsiveBarChartProps {
  title: string;
  subtitle: string;
  unitLabel: string;
  barColor: string;
  data: readonly ChartBarDatum[];
  dailyAverageValue?: number | null;
  dailyAverageLabel?: string | null;
  accessibleSummary: string;
  formatTick: (value: number) => string;
  onSelectBar?: (datum: ChartBarDatum) => void;
}

function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 1;
  if (rawMax <= 1) return 1;
  if (rawMax <= 2) return 2;
  if (rawMax <= 4) return 4;
  if (rawMax <= 5) return 5;
  if (rawMax <= 10) return Math.ceil(rawMax / 2) * 2;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let nice = 1;
  if (normalized <= 1.2) nice = 1.2;
  else if (normalized <= 1.5) nice = 1.5;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 2.5) nice = 2.5;
  else if (normalized <= 3) nice = 3;
  else if (normalized <= 4) nice = 4;
  else if (normalized <= 5) nice = 5;
  else if (normalized <= 6) nice = 6;
  else if (normalized <= 8) nice = 8;
  else nice = 10;
  return Math.ceil(nice * magnitude * 10) / 10;
}

/**
 * Gráfico de barras SVG 100% responsivo com medição real do container,
 * eixo Y numérico com unidade, eixo X cronológico legível, linha de média opcional,
 * legenda clara, distinção visual de "dia sem registro", scroll automático para
 * as datas mais recentes no Mobile e tooltip interativo (toque + hover) com clique para drill-down.
 */
export function ResponsiveBarChart({
  title,
  subtitle,
  unitLabel,
  barColor,
  data,
  dailyAverageValue = null,
  dailyAverageLabel = null,
  accessibleSummary,
  formatTick,
  onSelectBar,
}: ResponsiveBarChartProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(300);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(240, Math.floor(el.clientWidth));
      setContainerWidth(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Quando há scroll horizontal (ex.: 30 dias no Mobile), rola automaticamente para as datas mais recentes à direita
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (scroller.scrollWidth > scroller.clientWidth + 2) {
      scroller.scrollLeft = scroller.scrollWidth - scroller.clientWidth;
    } else {
      scroller.scrollLeft = 0;
    }
  }, [data.length, containerWidth]);

  const rawMax = useMemo(
    () =>
      Math.max(
        0,
        dailyAverageValue ?? 0,
        ...data.map((d) => (Number.isFinite(d.value) ? d.value : 0)),
      ),
    [data, dailyAverageValue],
  );
  const yMax = useMemo(() => computeNiceMax(rawMax), [rawMax]);

  const padLeft = 44;
  const padRight = 14;
  const padTop = 26;
  const padBottom = 34;
  const chartHeight = 236;
  const plotHeight = chartHeight - padTop - padBottom;

  const minSlotWidth = data.length <= 7 ? 32 : data.length <= 14 ? 38 : 34;
  const svgWidth = Math.max(
    containerWidth,
    padLeft + padRight + data.length * minSlotWidth,
  );
  const plotWidth = svgWidth - padLeft - padRight;
  const slotWidth = data.length > 0 ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(34, Math.max(12, Math.floor(slotWidth * 0.56)));

  const yTicks = useMemo(() => {
    const candidates = [0, yMax / 2, yMax];
    const seen = new Set<string>();
    const unique: number[] = [];
    for (const t of candidates) {
      const lbl = formatTick(t);
      if (!seen.has(lbl)) {
        seen.add(lbl);
        unique.push(t);
      }
    }
    return unique;
  }, [yMax, formatTick]);
  const activeDatum =
    data.find((d) => d.key === activeKey) ??
    [...data].reverse().find((d) => d.value > 0) ??
    data[data.length - 1] ??
    null;

  // Decide frequência de rótulos no eixo X para nunca sobrepor
  const maxLabels = Math.max(2, Math.floor(plotWidth / 44));
  const labelStep = Math.max(1, Math.ceil(data.length / maxLabels));

  const averageLineY =
    dailyAverageValue !== null &&
    dailyAverageValue > 0 &&
    data.length > 1 &&
    yMax > 0
      ? padTop + plotHeight - (dailyAverageValue / yMax) * plotHeight
      : null;

  const hasScroll = svgWidth > containerWidth + 4;

  return (
    <div className="space-y-3 rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)] sm:p-5">
      {/* Cabeçalho + Legenda */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#172554]">{title}</h3>
          <p className="text-xs text-[#64748B]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: barColor }}
            />
            <span>Com registro ({unitLabel})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-xs border border-dashed border-[#94A3B8] bg-[#F8FAFC]"
            />
            <span>Sem registro</span>
          </span>
          {dailyAverageLabel && data.length > 1 && (
            <span className="inline-flex items-center gap-1.5 text-[#6D28D9]">
              <span
                aria-hidden="true"
                className="h-0.5 w-3.5 border-t-2 border-dashed border-[#7C3AED]"
              />
              <span>Média: {dailyAverageLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* Tooltip / Detalhe interativo do ponto selecionado */}
      {activeDatum && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] px-3.5 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="font-extrabold text-[#172554]">
              {activeDatum.fullLabel}
            </span>
            <span className="font-extrabold tabular-nums text-[#7C3AED]">
              {activeDatum.hasAnyRecord
                ? activeDatum.formattedValue
                : "Sem registro neste período"}
            </span>
          </div>
          {onSelectBar && activeDatum.hasAnyRecord && (
            <button
              type="button"
              onClick={() => onSelectBar(activeDatum)}
              className="min-h-8 cursor-pointer rounded-xl border border-[#7C3AED] bg-white px-3 text-[11px] font-extrabold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
            >
              Ver registros ({activeDatum.shortLabel})
            </button>
          )}
        </div>
      )}

      {/* Área do gráfico SVG com rolagem suave apenas se necessário */}
      <div
        ref={scrollRef}
        className="w-full overflow-x-auto pb-1"
      >
        <svg
          role="img"
          aria-label={accessibleSummary}
          width={svgWidth}
          height={chartHeight}
          viewBox={`0 0 ${svgWidth} ${chartHeight}`}
          className="block"
        >
          <title>{title}</title>
          <desc>{accessibleSummary}</desc>

          {/* Unidade no topo do eixo Y */}
          <text
            x={padLeft - 8}
            y={14}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="#64748B"
          >
            {unitLabel}
          </text>

          {/* Grades e ticks numéricos do eixo Y */}
          {yTicks.map((tick, idx) => {
            const y = padTop + plotHeight - (tick / yMax) * plotHeight;
            return (
              <g key={`ytick-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke={idx === 0 ? "#CBD5E1" : "#E2E8F0"}
                  strokeWidth={idx === 0 ? 1.2 : 1}
                  strokeDasharray={idx === 0 ? undefined : "4 4"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {formatTick(tick)}
                </text>
              </g>
            );
          })}

          {/* Linha de média diária */}
          {averageLineY !== null && (
            <line
              x1={padLeft}
              y1={averageLineY}
              x2={svgWidth - padRight}
              y2={averageLineY}
              stroke="#7C3AED"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              opacity="0.7"
            />
          )}

          {/* Barras */}
          {data.map((datum, idx) => {
            const cx = padLeft + idx * slotWidth + slotWidth / 2;
            const x = cx - barWidth / 2;
            const hasValue = datum.value > 0;
            const barH = hasValue
              ? Math.max(8, Math.round((datum.value / yMax) * plotHeight))
              : 0;
            const y = padTop + plotHeight - barH;
            const isSelected = activeDatum?.key === datum.key;
            const showXLabel =
              idx === 0 || idx === data.length - 1 || idx % labelStep === 0;

            return (
              <g
                key={datum.key}
                className="cursor-pointer"
                onMouseEnter={() => setActiveKey(datum.key)}
                onClick={() => {
                  setActiveKey(datum.key);
                  if (onSelectBar && datum.hasAnyRecord) {
                    onSelectBar(datum);
                  }
                }}
              >
                {/* Área clicável invisível cobrindo toda a coluna para toque fácil no Mobile */}
                <rect
                  x={padLeft + idx * slotWidth}
                  y={padTop}
                  width={slotWidth}
                  height={plotHeight + padBottom}
                  fill={isSelected ? "rgba(124,58,237,0.06)" : "transparent"}
                  rx={6}
                />

                {hasValue ? (
                  <>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barH}
                      rx={6}
                      fill={barColor}
                      opacity={isSelected ? 1 : 0.88}
                      stroke={isSelected ? "#172554" : "none"}
                      strokeWidth={isSelected ? 1.5 : 0}
                    >
                      <title>
                        {datum.fullLabel}: {datum.formattedValue}
                      </title>
                    </rect>
                    {/* Valor legível acima da barra quando couber com folga */}
                    {(data.length <= 10 || isSelected) && (
                      <text
                        x={cx}
                        y={Math.max(padTop - 4, y - 5)}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        fill="#172554"
                      >
                        {formatTick(datum.value)}
                      </text>
                    )}
                  </>
                ) : (
                  /* Indicador sutil e honesto de ausência de registro (nunca barra preenchida) */
                  <line
                    x1={x + 2}
                    y1={padTop + plotHeight - 2}
                    x2={x + barWidth - 2}
                    y2={padTop + plotHeight - 2}
                    stroke="#CBD5E1"
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  >
                    <title>{datum.fullLabel}: Sem registro</title>
                  </line>
                )}

                {showXLabel && (
                  <text
                    x={cx}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight={isSelected ? "800" : "600"}
                    fill={isSelected ? "#172554" : "#64748B"}
                  >
                    {datum.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {hasScroll && (
        <p className="text-[11px] font-semibold text-[#64748B]">
          Dica: deslize o gráfico horizontalmente para ver os dias anteriores.
          Exibindo primeiro as datas mais recentes.
        </p>
      )}

      {/* Resumo textual obrigatório (acessibilidade e conferência) */}
      <p className="border-t border-[#F1F5F9] pt-2.5 text-xs leading-relaxed text-[#475569]">
        <strong className="text-[#172554]">Resumo textual:</strong>{" "}
        {accessibleSummary}
      </p>
    </div>
  );
}
