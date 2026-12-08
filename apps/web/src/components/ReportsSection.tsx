"use client";

import {
  AlertCircle,
  BarChart3,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  BabyRecord,
  EventType,
  FamilyMemberRecord,
  TimelineEventRecord,
} from "@babycare/types";
import {
  REPORT_CATEGORY_LABELS_PT_BR,
  REPORT_MACRO_CATEGORIES,
  createAllCategoriesSelection,
  formatIsoDateBR,
  getEffectiveSelectedCategories,
  getLocalDateKey,
  resolveReportDatePreset,
  toggleReportCategorySelection,
  validateReportDateRange,
  type ReportCategorySelection,
  type ReportDatePreset,
  type ReportGrouping,
} from "@babycare/domain";
import { EVENT_CATEGORY_META } from "@/components/categoryMeta";
import { ReportFiltersBar } from "@/components/reports/ReportFiltersBar";
import { useReportEvents } from "@/components/reports/useReportEvents";
import { CategoryIcon, EmptyState } from "@/components/ui";

interface ReportsSectionProps {
  familyId: string;
  familyName: string;
  babies: BabyRecord[];
  selectedBabyId: string;
  babyName: string;
  timeZone: string;
  members: FamilyMemberRecord[];
  initialEvents?: TimelineEventRecord[];
  canRegisterEvents: boolean;
  onSelectBaby: (babyId: string) => void;
  onOpenRegister: () => void;
}

/**
 * Relatórios — Fase 2 (Filtros Globais Sincronizados + Consulta Real por Período no Supabase).
 * Os gráficos corrigidos, médias diárias, detalhamento por tipo, comparativo e exportação CSV/PDF
 * entram sobre esta base sincronizada nas Fases 3, 4 e 5.
 */
export function ReportsSection({
  familyId,
  babies,
  selectedBabyId,
  babyName,
  timeZone,
  members,
  canRegisterEvents,
  onSelectBaby,
  onOpenRegister,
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
  });

  const effectiveCategories = useMemo(
    () => getEffectiveSelectedCategories(categorySelection),
    [categorySelection],
  );
  const effectiveCategorySet = useMemo(
    () => new Set<EventType>(effectiveCategories),
    [effectiveCategories],
  );

  // Filtra eventos estritamente no intervalo inclusivo (fuso da família) e nas categorias selecionadas
  const filteredEvents = useMemo(() => {
    if (!validation.valid) return [];
    return events.filter((ev) => {
      if (!effectiveCategorySet.has(ev.event_type)) return false;
      const key = getLocalDateKey(ev.occurred_at, timeZone);
      return key >= startDate && key <= endDate;
    });
  }, [events, effectiveCategorySet, validation.valid, startDate, endDate, timeZone]);

  const countsByCategory = useMemo(() => {
    const counts: Record<EventType, number> = {
      sleep: 0,
      feeding: 0,
      diaper: 0,
      bath: 0,
      medication: 0,
      activity: 0,
      health_note: 0,
    };
    for (const ev of filteredEvents) {
      counts[ev.event_type] += 1;
    }
    return counts;
  }, [filteredEvents]);

  const activeCategoryRows = useMemo(
    () =>
      REPORT_MACRO_CATEGORIES.filter((cat) =>
        effectiveCategorySet.has(cat),
      ).map((cat) => ({
        category: cat,
        label: REPORT_CATEGORY_LABELS_PT_BR[cat],
        count: countsByCategory[cat],
        dailyAverage:
          validation.daysCount > 0 ? countsByCategory[cat] / validation.daysCount : 0,
      })),
    [effectiveCategorySet, countsByCategory, validation.daysCount],
  );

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
  }

  function handleChangeStartDate(next: string) {
    setPreset("custom");
    setStartDate(next);
  }

  function handleChangeEndDate(next: string) {
    setPreset("custom");
    setEndDate(next);
  }

  function handleSelectBaby(nextBabyId: string) {
    setReportBabyId(nextBabyId);
    onSelectBaby(nextBabyId);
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
  }

  return (
    <section className="space-y-5">
      {/* Cabeçalho principal */}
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

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#F3EEFF] px-3 py-1 text-xs font-extrabold tabular-nums text-[#6D28D9]">
            {loading
              ? "Carregando..."
              : `${filteredEvents.length} ${filteredEvents.length === 1 ? "registro" : "registros"}`}
          </span>
          <button
            type="button"
            onClick={refetch}
            disabled={loading || !validation.valid}
            aria-label="Atualizar dados do relatório"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#A78BFA] hover:text-[#7C3AED] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Filtros globais sincronizados */}
      <ReportFiltersBar
        babies={babies}
        selectedBabyId={activeBabyId}
        onSelectBaby={handleSelectBaby}
        preset={preset}
        startDate={startDate}
        endDate={endDate}
        validation={validation}
        onSelectPreset={handleSelectPreset}
        onChangeStartDate={handleChangeStartDate}
        onChangeEndDate={handleChangeEndDate}
        categorySelection={categorySelection}
        onToggleCategory={(target) =>
          setCategorySelection((prev) =>
            toggleReportCategorySelection(prev, target),
          )
        }
        grouping={grouping}
        onChangeGrouping={setGrouping}
        comparePrevious={comparePrevious}
        onToggleComparePrevious={setComparePrevious}
        hasCustomFilters={hasCustomFilters}
        onResetFilters={handleResetFilters}
      />

      {/* Aviso de limite amplo se atingir 5.000 eventos */}
      {truncated && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-[#FFFBEB] px-4 py-3 text-xs text-amber-950"
        >
          O período selecionado superou 5.000 registros; reduza a janela de datas
          para consolidar 100% dos eventos.
        </div>
      )}

      {/* Estados reais: Carregando / Erro / Vazio / Consolidado */}
      {!validation.valid ? null : loading ? (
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
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title="Sem registros para os filtros selecionados"
          description="Nenhum evento foi encontrado no intervalo e nas categorias escolhidas. Um dia sem registro não significa ausência confirmada de ocorrência."
          icon={<BarChart3 aria-hidden="true" className="h-6 w-6" />}
          actionLabel={canRegisterEvents ? "Registrar atividade" : undefined}
          onAction={canRegisterEvents ? onOpenRegister : undefined}
        />
      ) : (
        <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_-2px_rgba(23,37,84,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#172554]">
                Resumo sincronizado por macrocategoria
              </h2>
              <p className="text-xs text-[#64748B]">
                Soma exata de todos os registros filtrados ({filteredEvents.length}
                ) distribuídos nas {activeCategoryRows.length} categoria(s)
                ativa(s) · denominador: {validation.daysCount}{" "}
                {validation.daysCount === 1 ? "dia" : "dias"}.
              </p>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {activeCategoryRows.map((row) => {
              const meta = EVENT_CATEGORY_META[row.category];
              return (
                <div
                  key={row.category}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/50 p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.badgeBgClass} ${meta.badgeTextClass}`}
                    >
                      <CategoryIcon type={row.category} className="h-4 w-4" />
                    </span>
                    <dt className="truncate text-xs font-extrabold text-[#172554]">
                      {row.label}
                    </dt>
                  </div>
                  <dd className="mt-2.5">
                    <span className="block text-xl font-extrabold tabular-nums text-[#172554]">
                      {row.count}
                    </span>
                    <span className="block text-[11px] font-semibold tabular-nums text-[#64748B]">
                      Média:{" "}
                      {row.dailyAverage.toLocaleString("pt-BR", {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}
                      /dia
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>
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
          interpretação clínica, sem misturar unidades incompatíveis e sem
          tratar dias sem registro como ausência confirmada do evento.
        </span>
      </div>
    </section>
  );
}
