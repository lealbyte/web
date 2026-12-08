import { describe, expect, it } from "vitest";
import {
  REPORT_MACRO_CATEGORIES,
  computePreviousEquivalentPeriod,
  countCalendarDaysInclusive,
  createAllCategoriesSelection,
  enumerateCalendarDateKeys,
  resolveReportDatePreset,
  toggleReportCategorySelection,
  validateReportDateRange,
} from "./filters";

describe("reports/filters", () => {
  it("resolve atalhos de período no fuso America/Sao_Paulo sem deslocamento por UTC", () => {
    // 2026-12-08T01:30:00Z = 2026-12-07 22:30 em America/Sao_Paulo
    const ref = new Date("2026-12-08T01:30:00Z");

    expect(resolveReportDatePreset("today", "America/Sao_Paulo", ref)).toEqual({
      startDate: "2026-12-07",
      endDate: "2026-12-07",
    });

    expect(
      resolveReportDatePreset("last_7_days", "America/Sao_Paulo", ref),
    ).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-07",
    });

    expect(
      resolveReportDatePreset("current_month", "America/Sao_Paulo", ref),
    ).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-07",
    });

    expect(
      resolveReportDatePreset("previous_month", "America/Sao_Paulo", ref),
    ).toEqual({
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });
  });

  it("valida intervalo inclusivo (início <= fim) e calcula período anterior de mesma duração", () => {
    expect(countCalendarDaysInclusive("2026-12-02", "2026-12-08")).toBe(7);
    expect(enumerateCalendarDateKeys("2026-12-06", "2026-12-08")).toEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
    ]);

    expect(validateReportDateRange("2026-12-08", "2026-12-02").valid).toBe(
      false,
    );
    expect(validateReportDateRange("2026-12-02", "2026-12-08")).toEqual({
      valid: true,
      daysCount: 7,
      errorMessage: null,
    });

    expect(
      computePreviousEquivalentPeriod("2026-12-02", "2026-12-08"),
    ).toEqual({
      startDate: "2026-11-25",
      endDate: "2026-12-01",
    });
  });

  it("aplica corretamente a regra de multisseleção 'Todas' + 7 macrocategorias", () => {
    const initial = createAllCategoriesSelection();
    expect(initial.selectAll).toBe(true);
    expect(initial.selected).toHaveLength(7);
    expect(initial.selected).toEqual([...REPORT_MACRO_CATEGORIES]);

    // Selecionar 1 categoria desmarca "Todas" e mantém apenas a escolhida
    const onlyDiaper = toggleReportCategorySelection(initial, "diaper");
    expect(onlyDiaper.selectAll).toBe(false);
    expect(onlyDiaper.selected).toEqual(["diaper"]);

    // Adicionar outra categoria permite qualquer combinação
    const sleepAndDiaper = toggleReportCategorySelection(onlyDiaper, "sleep");
    expect(sleepAndDiaper.selectAll).toBe(false);
    expect(sleepAndDiaper.selected).toEqual(["sleep", "diaper"]);

    // Clicar em "Todas" volta para as 7
    const backToAll = toggleReportCategorySelection(sleepAndDiaper, "all");
    expect(backToAll.selectAll).toBe(true);
    expect(backToAll.selected).toHaveLength(7);

    // Desmarcar a última categoria individual volta com segurança para "Todas"
    const emptied = toggleReportCategorySelection(onlyDiaper, "diaper");
    expect(emptied.selectAll).toBe(true);
    expect(emptied.selected).toHaveLength(7);
  });
});
