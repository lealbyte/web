import { describe, expect, it } from "vitest";
import type { TimelineEventRecord } from "@babycare/types";
import {
  aggregateFeedingByUnit,
  buildGrowthChartSummary,
  buildPeriodReportSummary,
  buildPrivateBabyAvatarPath,
  buildPrivateEventPhotoPath,
  buildPrivateVaccineReceiptPath,
  buildShiftHandoffSummary,
  calculateAgeInDays,
  calculateCompletedSleepSeconds,
  checkGrowthPlausibilityWarnings,
  formatBabyAgePtBr,
  formatCmPtBr,
  formatDateTimeBR,
  formatDurationPtBr,
  formatIsoDateBR,
  formatRelativeElapsedPtBr,
  formatShiftHandoffText,
  formatTimeBR,
  formatWeightPtBr,
  getInitials,
  getLocalDateKey,
  localDateTimeToUtcIso,
  sumCompletedSleepSeconds,
} from "./index";

describe("@babycare/domain", () => {
  it("calcula corretamente sono que atravessa a meia-noite", () => {
    const seconds = calculateCompletedSleepSeconds({
      startedAt: "2026-12-06T23:15:00Z",
      endedAt: "2026-12-07T02:45:00Z",
    });
    expect(seconds).toBe(3.5 * 3600);
    expect(formatDurationPtBr(seconds ?? 0)).toBe("3h 30min");
  });

  it("não inclui sonos em andamento no total concluído", () => {
    const total = sumCompletedSleepSeconds([
      { startedAt: "2026-12-06T12:00:00Z", endedAt: "2026-12-06T13:00:00Z" },
      { startedAt: "2026-12-06T16:00:00Z", endedAt: null },
    ]);
    expect(total).toBe(3600);
  });

  it("bloqueia duração negativa de sono", () => {
    expect(() =>
      calculateCompletedSleepSeconds({
        startedAt: "2026-12-06T14:00:00Z",
        endedAt: "2026-12-06T13:59:00Z",
      }),
    ).toThrow("negativa");
  });

  it("agrupa alimentação por unidade sem misturar ml, g e porções", () => {
    const totals = aggregateFeedingByUnit([
      { amount: 150, unit: "ml" },
      { amount: 180, unit: "ml" },
      { amount: 120, unit: "g" },
      { amount: 1, unit: "portions" },
      { amount: null, unit: null },
    ]);
    expect(totals).toEqual({ ml: 330, g: 120, portions: 1 });
  });

  it("formata instantes UTC no padrão brasileiro, relógio 24h, chave local e conversão para UTC", () => {
    const formatted = formatDateTimeBR(
      "2026-12-06T23:30:00Z",
      "America/Sao_Paulo",
    );
    expect(formatted).toContain("06/12/2026");
    expect(formatted).toContain("20:30");
    expect(formatTimeBR("2026-12-06T23:30:00Z", "America/Sao_Paulo")).toBe(
      "20:30",
    );
    expect(formatIsoDateBR("2026-08-15")).toBe("15/08/2026");
    // 01:30 UTC no dia 07 ainda é dia 06 em São Paulo (22:30)
    expect(getLocalDateKey("2026-12-07T01:30:00Z", "America/Sao_Paulo")).toBe(
      "2026-12-06",
    );
    // 23:31 no fuso de São Paulo (-03:00) deve virar 02:31 UTC do dia seguinte
    expect(
      localDateTimeToUtcIso("2026-12-06T23:31", "America/Sao_Paulo"),
    ).toBe("2026-12-07T02:31:00.000Z");
  });

  it("calcula idade detalhada do bebê em dias, meses e anos respeitando o fuso horário", () => {
    const ref = new Date("2026-12-06T12:00:00Z");
    expect(formatBabyAgePtBr("2026-11-26", ref, "America/Sao_Paulo")).toBe(
      "10 dias",
    );
    expect(formatBabyAgePtBr("2026-06-15", ref, "America/Sao_Paulo")).toBe(
      "5 meses e 21 dias",
    );
    expect(formatBabyAgePtBr("2025-10-01", ref, "America/Sao_Paulo")).toBe(
      "1 ano, 2 meses e 5 dias",
    );
    // 02:13 UTC do dia 07 ainda é dia 06 em São Paulo (23:13) -> não deve avançar 1 dia
    const nearUtcMidnight = new Date("2026-12-07T02:13:00Z");
    expect(
      formatBabyAgePtBr("2026-06-15", nearUtcMidnight, "America/Sao_Paulo"),
    ).toBe("5 meses e 21 dias");
    expect(getInitials("Bebê Teste Sol")).toBe("BS");
  });

  it("gera caminhos de foto de evento e avatar isolados por família e bebê", () => {
    const eventPath = buildPrivateEventPhotoPath({
      familyId: "fam-1",
      babyId: "baby-1",
      eventId: "evt-1",
      photoId: "photo-1",
      extension: "webp",
    });
    expect(eventPath).toBe(
      "families/fam-1/babies/baby-1/events/evt-1/photo-1.webp",
    );

    const avatarPath = buildPrivateBabyAvatarPath({
      familyId: "fam-1",
      babyId: "baby-1",
      photoId: "avatar-1",
      extension: "webp",
    });
    expect(avatarPath).toBe(
      "families/fam-1/babies/baby-1/avatar/avatar-1.webp",
    );
  });

  it("gera resumo de passagem de turno sem misturar unidades e sem diagnóstico médico", () => {
    const sampleEvents: TimelineEventRecord[] = [
      {
        id: "e1",
        family_id: "f1",
        baby_id: "b1",
        event_type: "sleep",
        occurred_at: "2026-12-06T16:00:00Z",
        ended_at: "2026-12-06T17:30:00Z",
        created_at: "2026-12-06T16:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        notes: "Dormiu bem no berço",
        sleep: {
          started_at: "2026-12-06T16:00:00Z",
          ended_at: "2026-12-06T17:30:00Z",
          sleep_type: "nap",
          location: "Berço",
          duration_seconds: 5400,
        },
      },
      {
        id: "e2",
        family_id: "f1",
        baby_id: "b1",
        event_type: "feeding",
        occurred_at: "2026-12-06T15:00:00Z",
        ended_at: null,
        created_at: "2026-12-06T15:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        notes: null,
        feeding: {
          feeding_type: "bottle_formula",
          amount: 180,
          unit: "ml",
          breast_side: null,
          left_duration_sec: null,
          right_duration_sec: null,
          acceptance: "good",
          food_description: null,
        },
      },
      {
        id: "e3",
        family_id: "f1",
        baby_id: "b1",
        event_type: "feeding",
        occurred_at: "2026-12-06T18:00:00Z",
        ended_at: null,
        created_at: "2026-12-06T18:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        notes: "Aceitou toda a frutinha",
        feeding: {
          feeding_type: "fruit",
          amount: 120,
          unit: "g",
          breast_side: null,
          left_duration_sec: null,
          right_duration_sec: null,
          acceptance: "good",
          food_description: "Banana amassada",
        },
      },
      {
        id: "e4",
        family_id: "f1",
        baby_id: "b1",
        event_type: "diaper",
        occurred_at: "2026-12-06T18:30:00Z",
        ended_at: null,
        created_at: "2026-12-06T18:30:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        notes: null,
        diaper: {
          diaper_kind: "wet",
          consistency: null,
          color: null,
          rash_observed: false,
        },
      },
    ];

    const summary = buildShiftHandoffSummary({
      babyName: "Sol",
      dateKey: "2026-12-06",
      timeZone: "America/Sao_Paulo",
      events: sampleEvents,
    });

    expect(summary.totalEvents).toBe(4);
    expect(summary.completedSleepLabel).toBe("1h 30min");
    expect(summary.feedingTotalsByUnit).toEqual({ ml: 180, g: 120 });
    expect(summary.feedingTotalsLabel).toBe("120 g · 180 ml");
    expect(summary.diaperCount).toBe(1);
    expect(summary.contributors).toEqual(["Babá (Ana)"]);

    const text = formatShiftHandoffText(summary);
    expect(text).toContain("Passagem de turno — Sol (06/12/2026)");
    expect(text).toContain("Sono concluído: 1h 30min");
    expect(text).toContain("sem orientação ou diagnóstico médico");
  });

  it("formata tempo decorrido relativo em português (agora mesmo, minutos, horas e dias)", () => {
    const ref = new Date("2026-12-07T15:00:00Z");
    expect(formatRelativeElapsedPtBr("2026-12-07T14:59:30Z", ref)).toBe(
      "agora mesmo",
    );
    expect(formatRelativeElapsedPtBr("2026-12-07T14:42:00Z", ref)).toBe(
      "há 18min",
    );
    expect(formatRelativeElapsedPtBr("2026-12-07T12:45:00Z", ref)).toBe(
      "há 2h 15min",
    );
    expect(formatRelativeElapsedPtBr("2026-12-06T12:00:00Z", ref)).toBe(
      "há 1 dia",
    );
    expect(formatRelativeElapsedPtBr("2026-12-04T12:00:00Z", ref)).toBe(
      "há 3 dias",
    );
  });

  it("consolida relatórios de Hoje, Semana e Mês sem incluir sono aberto e sem misturar unidades", () => {
    const ref = new Date("2026-12-07T18:00:00Z"); // 15:00 em São Paulo (07/12)
    const sampleEvents: TimelineEventRecord[] = [
      // Hoje (07/12) — sono concluído 1h30
      {
        id: "r1",
        family_id: "f1",
        baby_id: "b1",
        event_type: "sleep",
        occurred_at: "2026-12-07T14:00:00Z",
        ended_at: "2026-12-07T15:30:00Z",
        created_at: "2026-12-07T14:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        subtype: null,
        notes: null,
        sleep: {
          started_at: "2026-12-07T14:00:00Z",
          ended_at: "2026-12-07T15:30:00Z",
          sleep_type: "nap",
          location: "Berço",
          duration_seconds: 5400,
        },
      },
      // Hoje (07/12) — sono em andamento (NÃO entra no total concluído)
      {
        id: "r2",
        family_id: "f1",
        baby_id: "b1",
        event_type: "sleep",
        occurred_at: "2026-12-07T17:00:00Z",
        ended_at: null,
        created_at: "2026-12-07T17:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        subtype: null,
        notes: null,
        sleep: {
          started_at: "2026-12-07T17:00:00Z",
          ended_at: null,
          sleep_type: "nap",
          location: null,
          duration_seconds: null,
        },
      },
      // 3 dias atrás (04/12) — sono noturno 2h30 + alimentação 150 ml
      {
        id: "r3",
        family_id: "f1",
        baby_id: "b1",
        event_type: "sleep",
        occurred_at: "2026-12-04T15:00:00Z",
        ended_at: "2026-12-04T17:30:00Z",
        created_at: "2026-12-04T15:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        subtype: null,
        notes: null,
        sleep: {
          started_at: "2026-12-04T15:00:00Z",
          ended_at: "2026-12-04T17:30:00Z",
          sleep_type: "night",
          location: null,
          duration_seconds: 9000,
        },
      },
      {
        id: "r4",
        family_id: "f1",
        baby_id: "b1",
        event_type: "feeding",
        occurred_at: "2026-12-04T18:00:00Z",
        ended_at: null,
        created_at: "2026-12-04T18:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        subtype: null,
        notes: null,
        feeding: {
          feeding_type: "bottle_formula",
          amount: 150,
          unit: "ml",
          breast_side: null,
          left_duration_sec: null,
          right_duration_sec: null,
          acceptance: "good",
          food_description: null,
        },
      },
      // 15 dias atrás (22/11) — alimentação em gramas (só aparece no mês)
      {
        id: "r5",
        family_id: "f1",
        baby_id: "b1",
        event_type: "feeding",
        occurred_at: "2026-11-22T15:00:00Z",
        ended_at: null,
        created_at: "2026-11-22T15:00:00Z",
        created_by: "u1",
        author_name: "Ana",
        author_relationship: "Babá",
        subtype: null,
        notes: null,
        feeding: {
          feeding_type: "baby_food",
          amount: 100,
          unit: "g",
          breast_side: null,
          left_duration_sec: null,
          right_duration_sec: null,
          acceptance: "good",
          food_description: null,
        },
      },
    ];

    const today = buildPeriodReportSummary({
      events: sampleEvents,
      period: "today",
      timeZone: "America/Sao_Paulo",
      referenceDate: ref,
    });
    expect(today.completedSleepCount).toBe(1);
    expect(today.completedSleepLabel).toBe("1h 30min");
    expect(today.dailyBuckets).toHaveLength(1);

    const week = buildPeriodReportSummary({
      events: sampleEvents,
      period: "week",
      timeZone: "America/Sao_Paulo",
      referenceDate: ref,
    });
    expect(week.completedSleepCount).toBe(2);
    expect(week.napCount).toBe(1);
    expect(week.nightSleepCount).toBe(1);
    expect(week.completedSleepLabel).toBe("4h");
    expect(week.averageSleepLabel).toBe("2h");
    expect(week.feedingTotalsByUnit).toEqual({ ml: 150 });
    expect(week.dailyBuckets).toHaveLength(7);

    const month = buildPeriodReportSummary({
      events: sampleEvents,
      period: "month",
      timeZone: "America/Sao_Paulo",
      referenceDate: ref,
    });
    expect(month.feedingCount).toBe(2);
    expect(month.feedingTotalsByUnit).toEqual({ ml: 150, g: 100 });
    expect(month.dailyBuckets).toHaveLength(30);
  });

  it("gera caminho privado de comprovante de vacina e formata resumo histórico de crescimento sem diagnóstico", () => {
    const path = buildPrivateVaccineReceiptPath({
      familyId: "fam-1",
      babyId: "baby-1",
      vaccineId: "vac-1",
      photoId: "doc-1",
      extension: "webp",
    });
    expect(path).toBe(
      "families/fam-1/babies/baby-1/vaccines/vac-1/doc-1.webp",
    );

    expect(formatWeightPtBr(7.45)).toBe("7,45 kg");
    expect(formatWeightPtBr(0.85)).toBe("850 g");
    expect(formatCmPtBr(66.5)).toBe("66,5 cm");
    expect(formatCmPtBr(67.0)).toBe("67 cm");

    const summary = buildGrowthChartSummary([
      { measured_on: "2026-11-07", weight_kg: 6.8, height_cm: 64 },
      { measured_on: "2026-12-07", weight_kg: 7.45, height_cm: 66.5 },
    ]);
    expect(summary).toContain("2 medição(ões) registrada(s) até 07/12/2026");
    expect(summary).toContain("7,45 kg");
    expect(summary).toContain("66,5 cm");
    expect(summary).toContain("sem diagnóstico médico");
  });

  it("calcula idade em dias corridos e emite alerta suave de digitação para valores fora da faixa plausível", () => {
    expect(calculateAgeInDays("2026-06-15", "2026-06-15")).toBe(0);
    expect(calculateAgeInDays("2026-06-15", "2026-06-25")).toBe(10);
    expect(calculateAgeInDays("2026-06-15", "2026-06-14")).toBeNull();

    // Valores normais não geram aviso
    expect(
      checkGrowthPlausibilityWarnings({
        weightKg: 7.45,
        heightCm: 66.5,
        headCircumferenceCm: 43.2,
        ageInDays: 180,
      }),
    ).toEqual([]);

    // Valores fora da faixa plausível solicitam conferência de digitação/unidade sem diagnóstico
    const warnings = checkGrowthPlausibilityWarnings({
      weightKg: 45,
      heightCm: 20,
      headCircumferenceCm: 70,
      ageInDays: 180,
    });
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toContain("Confira o peso");
    expect(warnings[1]).toContain("Confira o comprimento/altura");
    expect(warnings[2]).toContain("Confira o perímetro cefálico");
  });
});
