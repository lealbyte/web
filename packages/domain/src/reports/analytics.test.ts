import { describe, expect, it } from "vitest";
import type { TimelineEventRecord } from "@babycare/types";
import {
  allocateSleepSecondsByLocalDate,
  buildPeriodComparison,
  buildReportAnalytics,
} from "./analytics";
import { REPORT_MACRO_CATEGORIES } from "./filters";

function makeBaseEvent(
  overrides: Partial<TimelineEventRecord> & {
    id: string;
    event_type: TimelineEventRecord["event_type"];
    occurred_at: string;
  },
): TimelineEventRecord {
  return {
    family_id: "fam-1",
    baby_id: "baby-1",
    ended_at: null,
    created_at: overrides.occurred_at,
    created_by: "user-1",
    author_name: "Mãe",
    author_relationship: "Mãe",
    subtype: null,
    notes: null,
    sleep: null,
    feeding: null,
    diaper: null,
    medication: null,
    health: null,
    photos: [],
    ...overrides,
  };
}

describe("reports/analytics", () => {
  it("rateia corretamente sessões de sono que atravessam a meia-noite no fuso America/Sao_Paulo", () => {
    // 2026-12-06 22:00 BRT -> 2026-12-07 01:00 UTC
    // 2026-12-07 06:00 BRT -> 2026-12-07 09:00 UTC (8h = 28.800s -> 2h em 06/12 + 6h em 07/12)
    const segments = allocateSleepSecondsByLocalDate({
      startedAt: "2026-12-07T01:00:00Z",
      endedAt: "2026-12-07T09:00:00Z",
      timeZone: "America/Sao_Paulo",
    });

    expect(segments).toEqual([
      { dateKey: "2026-12-06", seconds: 7200 },
      { dateKey: "2026-12-07", seconds: 21600 },
    ]);

    const sleepEvent = makeBaseEvent({
      id: "sleep-midnight",
      event_type: "sleep",
      occurred_at: "2026-12-07T01:00:00Z",
      ended_at: "2026-12-07T09:00:00Z",
      sleep: {
        started_at: "2026-12-07T01:00:00Z",
        ended_at: "2026-12-07T09:00:00Z",
        sleep_type: "night",
        location: "Berço",
        duration_seconds: 28800,
      },
    });

    const report = buildReportAnalytics({
      events: [sleepEvent],
      startDate: "2026-12-06",
      endDate: "2026-12-07",
      selectedCategories: ["sleep"],
      grouping: "day",
      timeZone: "America/Sao_Paulo",
    });

    expect(report.sleep.completedSessionsCount).toBe(1);
    expect(report.sleep.midnightCrossingCount).toBe(1);
    expect(report.sleep.totalAllocatedSeconds).toBe(28800);
    expect(report.sleep.avgHoursPerDay).toBe(4);
    expect(report.series[0]?.sleepHours).toBe(2);
    expect(report.series[1]?.sleepHours).toBe(6);
  });

  it("calcula médias diárias de alimentação (4.900 ml em 7 dias = 700 ml/dia) sem misturar unidades", () => {
    // Fixture sintética de teste: 7 mamadeiras de fórmula de 700 ml (4.900 ml em 7 dias)
    // + 2 papinhas de 120 g + 1 sessão de peito de 20 min
    const events: TimelineEventRecord[] = [];
    for (let day = 2; day <= 8; day += 1) {
      const dd = String(day).padStart(2, "0");
      events.push(
        makeBaseEvent({
          id: `formula-${day}`,
          event_type: "feeding",
          occurred_at: `2026-12-${dd}T15:00:00Z`,
          feeding: {
            feeding_type: "bottle_formula",
            amount: 700,
            unit: "ml",
            breast_side: null,
            left_duration_sec: null,
            right_duration_sec: null,
            acceptance: "good",
            food_description: null,
          },
        }),
      );
    }
    events.push(
      makeBaseEvent({
        id: "puree-1",
        event_type: "feeding",
        occurred_at: "2026-12-05T16:00:00Z",
        feeding: {
          feeding_type: "baby_food",
          amount: 120,
          unit: "g",
          breast_side: null,
          left_duration_sec: null,
          right_duration_sec: null,
          acceptance: "good",
          food_description: "Papinha de abóbora",
        },
      }),
      makeBaseEvent({
        id: "breast-1",
        event_type: "feeding",
        occurred_at: "2026-12-06T13:00:00Z",
        feeding: {
          feeding_type: "breastfeeding",
          amount: null,
          unit: null,
          breast_side: "both",
          left_duration_sec: 600,
          right_duration_sec: 600,
          acceptance: null,
          food_description: null,
        },
      }),
    );

    const report = buildReportAnalytics({
      events,
      startDate: "2026-12-02",
      endDate: "2026-12-08",
      selectedCategories: ["feeding"],
      grouping: "day",
      timeZone: "America/Sao_Paulo",
    });

    expect(report.calendarDaysCount).toBe(7);
    expect(report.feeding.bottleFormula.totalMl).toBe(4900);
    expect(report.feeding.bottleFormula.avgMlPerDay).toBe(700);
    // g nunca é somado a ml
    expect(report.feeding.solidsAndFruits.totalsByUnit.g).toBe(120);
    expect(report.feeding.breast.totalDurationSeconds).toBe(1200);
    expect(report.feeding.totalsByUnit).toHaveLength(2);
  });

  it("detalha fraldas (cocô, xixi, xixi+cocô sem dupla contagem e fralda seca apenas explícita) incluindo dias sem registro no denominador", () => {
    // Fixture sintética de 7 dias: 14 cocô (2/dia), 28 xixi (4/dia), 7 xixi+cocô (1/dia), 7 fralda seca (1/dia)
    // Registrados apenas em 5 dos 7 dias (2 dias sem registro permanecem no denominador sem virar fralda seca!)
    const events: TimelineEventRecord[] = [];
    let seq = 0;
    const pushDiaper = (
      day: number,
      kind: "dirty" | "wet" | "both" | "dry_change",
      count: number,
    ) => {
      const dd = String(day).padStart(2, "0");
      for (let i = 0; i < count; i += 1) {
        seq += 1;
        events.push(
          makeBaseEvent({
            id: `diaper-${seq}`,
            event_type: "diaper",
            occurred_at: `2026-12-${dd}T14:${String(i % 60).padStart(2, "0")}:00Z`,
            diaper: {
              diaper_kind: kind,
              consistency: null,
              color: null,
              rash_observed: false,
            },
          }),
        );
      }
    };

    pushDiaper(2, "dirty", 14);
    pushDiaper(3, "wet", 28);
    pushDiaper(4, "both", 7);
    pushDiaper(5, "dry_change", 7);
    // Dias 6, 7 e 8 sem registro de fralda!

    const report = buildReportAnalytics({
      events,
      startDate: "2026-12-02",
      endDate: "2026-12-08",
      selectedCategories: ["diaper"],
      grouping: "day",
      timeZone: "America/Sao_Paulo",
    });

    expect(report.calendarDaysCount).toBe(7);
    expect(report.diaper.totalChanges).toBe(56); // 14 + 28 + 7 + 7 (combinado contado 1x)
    expect(report.diaper.dirtyPerDay).toBe(2);
    expect(report.diaper.wetPerDay).toBe(4);
    expect(report.diaper.bothPerDay).toBe(1);
    expect(report.diaper.dryChangeCount).toBe(7);
    expect(report.diaper.dryChangePerDay).toBe(1);
    expect(report.diaper.daysWithRecords).toBe(4);
    expect(report.diaper.daysWithoutRecords).toBe(3);

    // Soma das séries diárias bate exatamente com o total dos cards
    const seriesTotal = report.series.reduce((acc, b) => acc + b.diaperTotal, 0);
    expect(seriesTotal).toBe(report.diaper.totalChanges);
  });

  it("mantém temperatura em gráfico separado (°C) sem transformar null em 0 e calcula comparativo de períodos", () => {
    const events: TimelineEventRecord[] = [
      // Período anterior (25/11 a 01/12): 1 registro
      makeBaseEvent({
        id: "prev-1",
        event_type: "health_note",
        occurred_at: "2026-11-28T15:00:00Z",
        health: { temperature_celsius: null, symptoms: ["coriza"], mood: "tranquilo" },
      }),
      // Período atual (02/12 a 08/12): 2 registros, apenas 1 com temperatura
      makeBaseEvent({
        id: "cur-1",
        event_type: "health_note",
        occurred_at: "2026-12-05T15:00:00Z",
        health: { temperature_celsius: 36.8, symptoms: [], mood: "alegre" },
      }),
      makeBaseEvent({
        id: "cur-2",
        event_type: "health_note",
        occurred_at: "2026-12-06T15:00:00Z",
        health: { temperature_celsius: null, symptoms: ["tosse"], mood: "agitado" },
      }),
    ];

    const current = buildReportAnalytics({
      events,
      startDate: "2026-12-02",
      endDate: "2026-12-08",
      selectedCategories: REPORT_MACRO_CATEGORIES,
      grouping: "day",
      timeZone: "America/Sao_Paulo",
    });

    expect(current.health.totalCount).toBe(2);
    // Temperatura null NUNCA vira 0°C!
    expect(current.health.temperaturePoints).toHaveLength(1);
    expect(current.health.temperatureSummary?.avgCelsius).toBe(36.8);

    const comparison = buildPeriodComparison({ events, currentReport: current });
    expect(comparison).not.toBeNull();
    expect(comparison?.totalEvents.previous).toBe(1);
    expect(comparison?.totalEvents.current).toBe(2);
    expect(comparison?.totalEvents.percentDelta).toBe(100);
  });
});
