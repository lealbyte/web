"use client";

import {
  AlertCircle,
  Baby,
  Calendar,
  Check,
  Filter,
  GitCompareArrows,
  RotateCcw,
} from "lucide-react";
import type { BabyRecord, EventType } from "@babycare/types";
import {
  REPORT_CATEGORY_LABELS_PT_BR,
  REPORT_DATE_PRESET_LABELS_PT_BR,
  REPORT_GROUPING_LABELS_PT_BR,
  REPORT_MACRO_CATEGORIES,
  computePreviousEquivalentPeriod,
  formatIsoDateBR,
  type ReportCategorySelection,
  type ReportDatePreset,
  type ReportFilterValidationResult,
  type ReportGrouping,
} from "@babycare/domain";
import { EVENT_CATEGORY_META } from "@/components/categoryMeta";
import { CategoryIcon, FORM_INPUT_CLASS } from "@/components/ui";

interface ReportFiltersBarProps {
  babies: BabyRecord[];
  selectedBabyId: string;
  onSelectBaby: (babyId: string) => void;
  preset: ReportDatePreset;
  startDate: string;
  endDate: string;
  validation: ReportFilterValidationResult;
  onSelectPreset: (preset: Exclude<ReportDatePreset, "custom">) => void;
  onChangeStartDate: (isoDate: string) => void;
  onChangeEndDate: (isoDate: string) => void;
  categorySelection: ReportCategorySelection;
  onToggleCategory: (target: "all" | EventType) => void;
  grouping: ReportGrouping;
  onChangeGrouping: (grouping: ReportGrouping) => void;
  comparePrevious: boolean;
  onToggleComparePrevious: (enabled: boolean) => void;
  hasCustomFilters: boolean;
  onResetFilters: () => void;
}

const PRESET_ORDER: Array<Exclude<ReportDatePreset, "custom">> = [
  "today",
  "last_7_days",
  "last_30_days",
  "current_month",
  "previous_month",
];

const GROUPING_ORDER: ReportGrouping[] = ["day", "week", "month"];

export function ReportFiltersBar({
  babies,
  selectedBabyId,
  onSelectBaby,
  preset,
  startDate,
  endDate,
  validation,
  onSelectPreset,
  onChangeStartDate,
  onChangeEndDate,
  categorySelection,
  onToggleCategory,
  grouping,
  onChangeGrouping,
  comparePrevious,
  onToggleComparePrevious,
  hasCustomFilters,
  onResetFilters,
}: ReportFiltersBarProps) {
  const previousRange =
    validation.valid && comparePrevious
      ? computePreviousEquivalentPeriod(startDate, endDate)
      : null;

  const activeCategorySummary = categorySelection.selectAll
    ? "Todas as 7 categorias"
    : categorySelection.selected
        .map((c) => REPORT_CATEGORY_LABELS_PT_BR[c])
        .join(", ");

  return (
    <section
      aria-label="Filtros globais dos relatórios"
      className="space-y-4 rounded-[24px] border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)] sm:p-5"
    >
      {/* Linha superior: título + seletor de criança + limpar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7C3AED]"
          >
            <Filter className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[#172554]">
              Filtros do relatório
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Sincronizados com todos os cards, gráficos, médias e tabelas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {babies.length > 1 && (
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-2.5 py-1.5 text-xs font-bold text-[#172554]">
              <Baby aria-hidden="true" className="h-4 w-4 text-[#7C3AED]" />
              <span className="sr-only">Criança do relatório</span>
              <select
                aria-label="Selecionar criança do relatório"
                value={selectedBabyId}
                onChange={(e) => onSelectBaby(e.target.value)}
                className="cursor-pointer bg-transparent pr-1 text-xs font-extrabold text-[#172554] focus:outline-none"
              >
                {babies.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nickname || b.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {hasCustomFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-bold text-[#475569] transition hover:border-[#A78BFA] hover:text-[#172554]"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. Atalhos de período + Date pickers inclusivos */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_ORDER.map((id) => {
            const active = preset === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(id)}
                className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                  active
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-2xs"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
                }`}
              >
                {REPORT_DATE_PRESET_LABELS_PT_BR[id]}
              </button>
            );
          })}
          {preset === "custom" && (
            <span className="inline-flex min-h-9 items-center rounded-full border border-[#DDD6FE] bg-[#F3EEFF] px-3 py-1 text-xs font-extrabold text-[#6D28D9]">
              {REPORT_DATE_PRESET_LABELS_PT_BR.custom}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="reportStartDate"
              className="flex items-center gap-1 text-[11px] font-extrabold text-[#172554]"
            >
              <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Data inicial (inclusiva)</span>
            </label>
            <input
              id="reportStartDate"
              type="date"
              value={startDate}
              onChange={(e) => onChangeStartDate(e.target.value)}
              className={`mt-1 ${FORM_INPUT_CLASS}`}
            />
          </div>

          <div>
            <label
              htmlFor="reportEndDate"
              className="flex items-center gap-1 text-[11px] font-extrabold text-[#172554]"
            >
              <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-[#7C3AED]" />
              <span>Data final (inclusiva)</span>
            </label>
            <input
              id="reportEndDate"
              type="date"
              value={endDate}
              onChange={(e) => onChangeEndDate(e.target.value)}
              className={`mt-1 ${FORM_INPUT_CLASS}`}
            />
          </div>

          <div>
            <span className="block text-[11px] font-extrabold text-[#172554]">
              Agrupamento dos gráficos
            </span>
            <div
              role="group"
              aria-label="Agrupamento temporal"
              className="mt-1 grid grid-cols-3 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
            >
              {GROUPING_ORDER.map((g) => {
                const active = grouping === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeGrouping(g)}
                    className={`min-h-9 cursor-pointer rounded-lg px-2 text-xs font-bold transition ${
                      active
                        ? "bg-[#172554] text-white"
                        : "text-[#475569] hover:bg-white hover:text-[#172554]"
                    }`}
                  >
                    {g === "day" ? "Dia" : g === "week" ? "Semana" : "Mês"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col justify-end">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF8FF] px-3 py-2 text-xs font-bold text-[#172554] transition hover:border-[#A78BFA]">
              <input
                type="checkbox"
                checked={comparePrevious}
                onChange={(e) => onToggleComparePrevious(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#7C3AED] focus:ring-[#7C3AED]"
              />
              <GitCompareArrows
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-[#7C3AED]"
              />
              <span className="leading-tight">Comparar período anterior</span>
            </label>
          </div>
        </div>

        {!validation.valid && validation.errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-200 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{validation.errorMessage}</span>
          </div>
        )}
      </div>

      {/* 2. Multisseleção das 7 macrocategorias + "Todas" */}
      <div className="space-y-2 border-t border-[#F1F5F9] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-xs font-extrabold text-[#172554]">
            Categorias incluídas (multisseleção)
          </span>
          <span className="text-[11px] font-semibold text-[#64748B]">
            {categorySelection.selectAll
              ? "Todas as 7 selecionadas"
              : `${categorySelection.selected.length} selecionada(s)`}
          </span>
        </div>

        <div
          role="group"
          aria-label="Filtrar macrocategorias"
          className="flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            aria-pressed={categorySelection.selectAll}
            onClick={() => onToggleCategory("all")}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition ${
              categorySelection.selectAll
                ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-2xs"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA] hover:text-[#172554]"
            }`}
          >
            {categorySelection.selectAll && (
              <Check aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span>Todas</span>
          </button>

          {REPORT_MACRO_CATEGORIES.map((category) => {
            const meta = EVENT_CATEGORY_META[category];
            const selected =
              !categorySelection.selectAll &&
              categorySelection.selected.includes(category);

            return (
              <button
                key={category}
                type="button"
                aria-pressed={selected}
                onClick={() => onToggleCategory(category)}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  selected
                    ? "border-[#172554] bg-[#172554] text-white shadow-2xs"
                    : "border-[#E2E8F0] bg-white text-[#172554] hover:border-[#A78BFA] hover:bg-[#FAF8FF]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 items-center justify-center rounded-full ${
                    selected
                      ? "bg-white/20 text-white"
                      : `${meta.badgeBgClass} ${meta.badgeTextClass}`
                  }`}
                >
                  <CategoryIcon type={category} className="h-3 w-3" />
                </span>
                <span>{REPORT_CATEGORY_LABELS_PT_BR[category]}</span>
                {selected && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Resumo dos filtros ativos */}
      {validation.valid && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-[#F8FAFC] px-3.5 py-2 text-[11px] text-[#475569]">
          <span>
            <strong className="text-[#172554]">Período:</strong>{" "}
            <span className="tabular-nums">
              {formatIsoDateBR(startDate)} até {formatIsoDateBR(endDate)}
            </span>{" "}
            ({validation.daysCount}{" "}
            {validation.daysCount === 1 ? "dia" : "dias"})
          </span>
          <span>
            · <strong className="text-[#172554]">Agrupamento:</strong>{" "}
            {REPORT_GROUPING_LABELS_PT_BR[grouping]}
          </span>
          <span>
            · <strong className="text-[#172554]">Categorias:</strong>{" "}
            {activeCategorySummary}
          </span>
          {previousRange && (
            <span className="font-semibold text-[#6D28D9] tabular-nums">
              · Comparando com {formatIsoDateBR(previousRange.startDate)} até{" "}
              {formatIsoDateBR(previousRange.endDate)}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
