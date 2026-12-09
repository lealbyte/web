export type GrowthDeltaIndicatorKey =
  | "weight"
  | "height"
  | "head_circumference";

export type GrowthDeltaDirection = "up" | "down" | "same";

export type GrowthIndicatorDeltaStatus =
  | "compared"
  | "missing_current"
  | "first_measurement"
  | "no_previous_for_indicator";

export interface GrowthMeasurementComparable {
  id: string;
  baby_id: string;
  measured_on: string;
  measured_time?: string | null;
  created_at: string;
  appointment_id?: string | null;
  appointment_title?: string | null;
  doctor_id?: string | null;
  doctor_label?: string | null;
  weight_kg: number | null;
  height_cm: number | null;
  head_circumference_cm: number | null;
}

export interface GrowthIndicatorComparison {
  indicator: GrowthDeltaIndicatorKey;
  label: string;
  unit: "kg" | "cm";
  status: GrowthIndicatorDeltaStatus;
  currentValue: number | null;
  currentFormatted: string | null;
  currentMeasurementId: string | null;
  previousValue: number | null;
  previousFormatted: string | null;
  previousMeasuredOn: string | null;
  previousMeasurementId: string | null;
  delta: number | null;
  deltaFormatted: string | null;
  direction: GrowthDeltaDirection | null;
  directionLabel: string | null;
  emptyMessage: string | null;
}

export interface GrowthMeasurementComparison {
  selectedMeasurementId: string;
  babyId: string;
  measuredOn: string;
  measuredTime: string | null;
  isFirstMeasurementOverall: boolean;
  indicators: Record<GrowthDeltaIndicatorKey, GrowthIndicatorComparison>;
  orderedIndicators: GrowthIndicatorComparison[];
}

export const GROWTH_FIRST_MEASUREMENT_MESSAGE =
  "Primeira medição registrada — ainda não há comparação";
export const GROWTH_MISSING_CURRENT_MESSAGE = "Não informado nesta medição";
export const GROWTH_NO_PREVIOUS_INDICATOR_MESSAGE =
  "Sem medição anterior para comparar";

export const GROWTH_INDICATOR_LABELS_PT_BR: Record<
  GrowthDeltaIndicatorKey,
  { label: string; unit: "kg" | "cm" }
> = {
  weight: { label: "Peso", unit: "kg" },
  height: { label: "Altura / comprimento", unit: "cm" },
  head_circumference: { label: "Perímetro cefálico", unit: "cm" },
};

function normalizeMeasuredTime(time: string | null | undefined): string {
  if (!time) return "";
  const trimmed = time.trim();
  if (!trimmed) return "";
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return trimmed;
}

/**
 * Ordenação cronológica estrita, total e determinística de medições de crescimento:
 * 1. Data real da medição (`measured_on`, AAAA-MM-DD)
 * 2. Horário real da medição (`measured_time`, HH:mm:ss; medições sem horário vêm antes das com horário no mesmo dia)
 * 3. Instante de criação (`created_at`) como desempate estável
 * 4. Identificador (`id`) para garantir unicidade absoluta na ordem
 */
export function compareGrowthMeasurementsChronologically(
  a: Pick<
    GrowthMeasurementComparable,
    "id" | "measured_on" | "measured_time" | "created_at"
  >,
  b: Pick<
    GrowthMeasurementComparable,
    "id" | "measured_on" | "measured_time" | "created_at"
  >,
): number {
  const dateCmp = a.measured_on.localeCompare(b.measured_on);
  if (dateCmp !== 0) return dateCmp;

  const timeA = normalizeMeasuredTime(a.measured_time);
  const timeB = normalizeMeasuredTime(b.measured_time);
  const timeCmp = timeA.localeCompare(timeB);
  if (timeCmp !== 0) return timeCmp;

  const createdCmp = a.created_at.localeCompare(b.created_at);
  if (createdCmp !== 0) return createdCmp;

  return a.id.localeCompare(b.id);
}

export function sortGrowthMeasurementsChronologically<
  T extends Pick<
    GrowthMeasurementComparable,
    "id" | "measured_on" | "measured_time" | "created_at"
  >,
>(measurements: readonly T[]): T[] {
  return [...measurements].sort(compareGrowthMeasurementsChronologically);
}

function getIndicatorNumericValue(
  measurement: Pick<
    GrowthMeasurementComparable,
    "weight_kg" | "height_cm" | "head_circumference_cm"
  >,
  indicator: GrowthDeltaIndicatorKey,
): number | null {
  const raw =
    indicator === "weight"
      ? measurement.weight_kg
      : indicator === "height"
        ? measurement.height_cm
        : measurement.head_circumference_cm;
  if (raw === null || raw === undefined || !Number.isFinite(raw)) {
    return null;
  }
  return raw;
}

function countDecimalPlaces(value: number, maxDecimals: number): number {
  const fixed = Math.abs(value).toFixed(maxDecimals);
  const trimmed = fixed.replace(/0+$/, "").replace(/\.$/, "");
  const dotIdx = trimmed.indexOf(".");
  return dotIdx >= 0 ? trimmed.length - dotIdx - 1 : 0;
}

function getDisplayDecimals(
  indicator: GrowthDeltaIndicatorKey,
  values: number[],
): number {
  const minDecimals = indicator === "weight" ? 2 : 1;
  const maxDecimals = indicator === "weight" ? 3 : 2;
  let decimals = minDecimals;
  for (const val of values) {
    decimals = Math.max(decimals, countDecimalPlaces(val, maxDecimals));
  }
  return Math.min(maxDecimals, decimals);
}

/**
 * Formata uma medida de crescimento preservando a precisão decimal armazenada,
 * sem arredondamento prematuro e sempre mantendo a unidade explícita (kg ou cm).
 */
export function formatGrowthMetricValuePtBr(
  value: number,
  indicator: GrowthDeltaIndicatorKey,
): string {
  const decimals = getDisplayDecimals(indicator, [value]);
  const unit = GROWTH_INDICATOR_LABELS_PT_BR[indicator].unit;
  return `${value.toFixed(decimals).replace(".", ",")} ${unit}`;
}

/**
 * Formata a diferença absoluta entre duas medidas com sinal explícito (+/-) e unidade,
 * preservando a precisão decimal das medidas envolvidas.
 */
export function formatGrowthDeltaValuePtBr(
  delta: number,
  indicator: GrowthDeltaIndicatorKey,
  referenceValues: number[] = [],
): string {
  const cleanDelta = Math.abs(delta) < 1e-9 ? 0 : delta;
  const decimals = getDisplayDecimals(indicator, [
    cleanDelta,
    ...referenceValues,
  ]);
  const unit = GROWTH_INDICATOR_LABELS_PT_BR[indicator].unit;
  const absFormatted = Math.abs(cleanDelta)
    .toFixed(decimals)
    .replace(".", ",");

  if (cleanDelta > 0) {
    return `+${absFormatted} ${unit}`;
  }
  if (cleanDelta < 0) {
    return `-${absFormatted} ${unit}`;
  }
  return `${absFormatted} ${unit}`;
}

function directionLabelPtBr(direction: GrowthDeltaDirection): string {
  if (direction === "up") return "Aumento";
  if (direction === "down") return "Redução";
  return "Sem alteração";
}

/**
 * Calcula os detalhes e variações descritivas (atual, anterior individual com data e delta absoluto)
 * para peso, altura/comprimento e perímetro cefálico a partir de uma medição selecionada.
 *
 * Regras garantidas:
 * - Nunca compara medições de crianças diferentes (`baby_id`).
 * - Ordena estritamente pela data/hora real da medição.
 * - Cada indicador busca independentemente seu último registro anterior válido.
 * - Nunca compara um registro consigo mesmo, nem inventa zero ou interpola valores ausentes.
 * - Informação puramente descritiva, sem diagnóstico nem juízo clínico.
 */
export function buildGrowthMeasurementComparison(params: {
  measurements: readonly GrowthMeasurementComparable[];
  selectedMeasurementId: string;
  babyId?: string;
}): GrowthMeasurementComparison | null {
  const selectedRaw = params.measurements.find(
    (m) => m.id === params.selectedMeasurementId,
  );
  if (!selectedRaw) return null;

  const targetBabyId = params.babyId ?? selectedRaw.baby_id;
  if (selectedRaw.baby_id !== targetBabyId) {
    return null;
  }

  // Isolamento estrito por criança (nunca cruzar bebês diferentes)
  const sameBabySorted = sortGrowthMeasurementsChronologically(
    params.measurements.filter((m) => m.baby_id === targetBabyId),
  );

  const selectedIndex = sameBabySorted.findIndex(
    (m) => m.id === selectedRaw.id,
  );
  if (selectedIndex < 0) return null;

  const selected = sameBabySorted[selectedIndex]!;

  // Se houver outro registro vinculado à exatamente mesma consulta (`appointment_id`),
  // usamos para complementar um indicador que esteja ausente no registro clicado,
  // nunca assumindo preenchimento se também estiver ausente.
  const sameAppointmentSiblings = selected.appointment_id
    ? sameBabySorted.filter(
        (m) =>
          m.id !== selected.id &&
          m.appointment_id === selected.appointment_id &&
          m.measured_on === selected.measured_on,
      )
    : [];
  const sameAppointmentIds = new Set<string>([
    selected.id,
    ...sameAppointmentSiblings.map((m) => m.id),
  ]);

  const indicatorKeys: GrowthDeltaIndicatorKey[] = [
    "weight",
    "height",
    "head_circumference",
  ];

  // Passo 1: resolve valor atual e anterior individual para cada indicador
  const preliminary = indicatorKeys.map((indicator) => {
    const meta = GROWTH_INDICATOR_LABELS_PT_BR[indicator];
    let currentSource: GrowthMeasurementComparable | null = null;
    let currentValue = getIndicatorNumericValue(selected, indicator);

    if (currentValue !== null) {
      currentSource = selected;
    } else if (sameAppointmentSiblings.length > 0) {
      for (let i = sameAppointmentSiblings.length - 1; i >= 0; i--) {
        const sibling = sameAppointmentSiblings[i]!;
        const val = getIndicatorNumericValue(sibling, indicator);
        if (val !== null) {
          currentValue = val;
          currentSource = sibling;
          break;
        }
      }
    }

    if (currentValue === null || !currentSource) {
      return {
        indicator,
        meta,
        currentValue: null as number | null,
        currentSource: null as GrowthMeasurementComparable | null,
        previousValue: null as number | null,
        previousSource: null as GrowthMeasurementComparable | null,
      };
    }

    const sourceIndex = sameBabySorted.findIndex(
      (m) => m.id === currentSource!.id,
    );

    let previousSource: GrowthMeasurementComparable | null = null;
    let previousValue: number | null = null;

    for (let idx = sourceIndex - 1; idx >= 0; idx--) {
      const candidate = sameBabySorted[idx]!;
      if (sameAppointmentIds.has(candidate.id)) {
        continue;
      }
      const val = getIndicatorNumericValue(candidate, indicator);
      if (val !== null) {
        previousSource = candidate;
        previousValue = val;
        break;
      }
    }

    return {
      indicator,
      meta,
      currentValue,
      currentSource,
      previousValue,
      previousSource,
    };
  });

  const hasAnyPrevious = preliminary.some(
    (item) => item.currentValue !== null && item.previousValue !== null,
  );
  const hasAnyCurrent = preliminary.some((item) => item.currentValue !== null);
  const isFirstMeasurementOverall = hasAnyCurrent && !hasAnyPrevious;

  const indicators = {} as Record<
    GrowthDeltaIndicatorKey,
    GrowthIndicatorComparison
  >;

  for (const item of preliminary) {
    if (item.currentValue === null || !item.currentSource) {
      indicators[item.indicator] = {
        indicator: item.indicator,
        label: item.meta.label,
        unit: item.meta.unit,
        status: "missing_current",
        currentValue: null,
        currentFormatted: null,
        currentMeasurementId: null,
        previousValue: null,
        previousFormatted: null,
        previousMeasuredOn: null,
        previousMeasurementId: null,
        delta: null,
        deltaFormatted: null,
        direction: null,
        directionLabel: null,
        emptyMessage: GROWTH_MISSING_CURRENT_MESSAGE,
      };
      continue;
    }

    const currentFormatted = formatGrowthMetricValuePtBr(
      item.currentValue,
      item.indicator,
    );

    if (item.previousValue === null || !item.previousSource) {
      const status: GrowthIndicatorDeltaStatus = isFirstMeasurementOverall
        ? "first_measurement"
        : "no_previous_for_indicator";
      indicators[item.indicator] = {
        indicator: item.indicator,
        label: item.meta.label,
        unit: item.meta.unit,
        status,
        currentValue: item.currentValue,
        currentFormatted,
        currentMeasurementId: item.currentSource.id,
        previousValue: null,
        previousFormatted: null,
        previousMeasuredOn: null,
        previousMeasurementId: null,
        delta: null,
        deltaFormatted: null,
        direction: null,
        directionLabel: null,
        emptyMessage: isFirstMeasurementOverall
          ? GROWTH_FIRST_MEASUREMENT_MESSAGE
          : GROWTH_NO_PREVIOUS_INDICATOR_MESSAGE,
      };
      continue;
    }

    const rawDiff = item.currentValue - item.previousValue;
    const cleanDelta =
      Math.abs(rawDiff) < 1e-9 ? 0 : Number(rawDiff.toFixed(6));
    const direction: GrowthDeltaDirection =
      cleanDelta > 0 ? "up" : cleanDelta < 0 ? "down" : "same";

    indicators[item.indicator] = {
      indicator: item.indicator,
      label: item.meta.label,
      unit: item.meta.unit,
      status: "compared",
      currentValue: item.currentValue,
      currentFormatted,
      currentMeasurementId: item.currentSource.id,
      previousValue: item.previousValue,
      previousFormatted: formatGrowthMetricValuePtBr(
        item.previousValue,
        item.indicator,
      ),
      previousMeasuredOn: item.previousSource.measured_on,
      previousMeasurementId: item.previousSource.id,
      delta: cleanDelta,
      deltaFormatted: formatGrowthDeltaValuePtBr(cleanDelta, item.indicator, [
        item.currentValue,
        item.previousValue,
      ]),
      direction,
      directionLabel: directionLabelPtBr(direction),
      emptyMessage: null,
    };
  }

  return {
    selectedMeasurementId: selected.id,
    babyId: targetBabyId,
    measuredOn: selected.measured_on,
    measuredTime: selected.measured_time ?? null,
    isFirstMeasurementOverall,
    indicators,
    orderedIndicators: indicatorKeys.map((k) => indicators[k]),
  };
}
