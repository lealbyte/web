"use client";

import { Thermometer } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TemperatureReadingPoint } from "@babycare/domain";

interface TemperatureLineChartProps {
  points: readonly TemperatureReadingPoint[];
  periodLabel: string;
  onSelectPoint?: (point: TemperatureReadingPoint) => void;
}

/**
 * Gráfico dedicado exclusivamente a leituras de temperatura em °C (Saúde e observações).
 * Nunca mistura unidades, nunca transforma ausências em 0°C e nunca emite diagnóstico clínico.
 */
export function TemperatureLineChart({
  points,
  periodLabel,
  onSelectPoint,
}: TemperatureLineChartProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(300);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () =>
      setContainerWidth(Math.max(240, Math.floor(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { yMin, yMax } = useMemo(() => {
    if (points.length === 0) return { yMin: 35, yMax: 39 };
    const values = points.map((p) => p.valueCelsius);
    const min = Math.floor((Math.min(...values) - 0.5) * 2) / 2;
    const max = Math.ceil((Math.max(...values) + 0.5) * 2) / 2;
    return {
      yMin: Math.min(35.5, min),
      yMax: Math.max(38.5, max),
    };
  }, [points]);

  if (points.length === 0) return null;

  const padLeft = 44;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 34;
  const chartHeight = 200;
  const plotHeight = chartHeight - padTop - padBottom;
  const svgWidth = Math.max(containerWidth, padLeft + padRight + points.length * 56);
  const plotWidth = svgWidth - padLeft - padRight;

  const activePoint =
    points.find((p) => p.eventId === activeId) ?? points[points.length - 1]!;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotWidth / 2
        : padLeft + (idx / (points.length - 1)) * plotWidth;
    const ratio = (p.valueCelsius - yMin) / Math.max(0.5, yMax - yMin);
    const y = padTop + plotHeight - ratio * plotHeight;
    return { point: p, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const yTicks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <div className="space-y-3 rounded-[22px] border border-[#BAE6FD] bg-white p-4 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.04)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F0F9FF] text-[#0284C7]"
          >
            <Thermometer className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-[#172554]">
              Temperatura registrada (°C) — {periodLabel}
            </h3>
            <p className="text-xs text-[#64748B]">
              Gráfico separado em °C com {points.length} leitura(s) efetivamente
              informada(s). Sem diagnóstico clínico.
            </p>
          </div>
        </div>
      </div>

      {/* Tooltip / Leitura selecionada */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-extrabold text-[#172554] tabular-nums">
            {activePoint.dateTimeBr}
          </span>
          <span className="rounded-full bg-white px-2.5 py-0.5 font-extrabold tabular-nums text-[#0284C7] ring-1 ring-[#BAE6FD]">
            {activePoint.valueCelsius.toFixed(1).replace(".", ",")} °C
          </span>
          <span className="text-[#475569]">por {activePoint.authorName}</span>
        </div>
        {onSelectPoint && (
          <button
            type="button"
            onClick={() => onSelectPoint(activePoint)}
            className="min-h-8 cursor-pointer rounded-xl border border-[#0284C7] bg-white px-2.5 text-[11px] font-bold text-[#0284C7] hover:bg-[#E0F2FE]"
          >
            Abrir registro
          </button>
        )}
      </div>

      <div ref={scrollRef} className="w-full overflow-x-auto pb-1">
        <svg
          role="img"
          aria-label={`Gráfico de temperatura em graus Celsius com ${points.length} leitura(s)`}
          width={svgWidth}
          height={chartHeight}
          viewBox={`0 0 ${svgWidth} ${chartHeight}`}
          className="block"
        >
          <text
            x={padLeft - 8}
            y={14}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="#64748B"
          >
            °C
          </text>

          {yTicks.map((tick, idx) => {
            const ratio = (tick - yMin) / Math.max(0.5, yMax - yMin);
            const y = padTop + plotHeight - ratio * plotHeight;
            return (
              <g key={`temp-tick-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke={idx === 0 ? "#CBD5E1" : "#E2E8F0"}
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
                  {tick.toFixed(1).replace(".", ",")}
                </text>
              </g>
            );
          })}

          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="#0284C7"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
          )}

          {coords.map(({ point, x, y }) => {
            const selected = activePoint.eventId === point.eventId;
            return (
              <g
                key={point.eventId}
                className="cursor-pointer"
                onMouseEnter={() => setActiveId(point.eventId)}
                onClick={() => {
                  setActiveId(point.eventId);
                  onSelectPoint?.(point);
                }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={selected ? 7 : 5}
                  fill="#0284C7"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                >
                  <title>
                    {point.dateTimeBr}: {point.valueCelsius.toFixed(1)} °C
                  </title>
                </circle>
                <text
                  x={x}
                  y={Math.max(18, y - 10)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#172554"
                >
                  {point.valueCelsius.toFixed(1).replace(".", ",")}°
                </text>
                <text
                  x={x}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {point.dateBr.slice(0, 5)} {point.timeBr}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
