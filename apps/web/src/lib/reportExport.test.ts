import { describe, expect, it } from "vitest";
import type { TimelineEventRecord } from "@babycare/types";
import {
  REPORT_MACRO_CATEGORIES,
  buildReportAnalytics,
} from "@babycare/domain";
import { buildReportCsvContent, buildReportPdfBytes } from "./reportExport";

const SAMPLE_EVENTS: TimelineEventRecord[] = [
  {
    id: "ev-1",
    family_id: "fam-1",
    baby_id: "baby-1",
    event_type: "feeding",
    occurred_at: "2026-12-07T15:00:00Z",
    ended_at: null,
    created_at: "2026-12-07T15:01:00Z",
    created_by: "user-1",
    author_name: "Mãe",
    author_relationship: "Mãe",
    subtype: "bottle_formula",
    notes: "Aceitou super bem",
    sleep: null,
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
    diaper: null,
    medication: null,
    health: null,
    photos: [],
  },
];

describe("reportExport", () => {
  it("gera CSV UTF-8 com BOM e PDF 1.4 local válidos a partir do relatório filtrado", () => {
    const report = buildReportAnalytics({
      events: SAMPLE_EVENTS,
      startDate: "2026-12-02",
      endDate: "2026-12-08",
      selectedCategories: REPORT_MACRO_CATEGORIES,
      grouping: "day",
      timeZone: "America/Sao_Paulo",
    });

    const csv = buildReportCsvContent({
      familyName: "Família Sol",
      babyName: "Sol",
      report,
      generatedAt: new Date("2026-12-08T12:00:00Z"),
    });

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Alimentação");
    expect(csv).toContain("180 ml");
    expect(csv).toContain("Aceitou super bem");

    const pdf = buildReportPdfBytes({
      familyName: "Família Sol",
      babyName: "Sol",
      report,
      generatedAt: new Date("2026-12-08T12:00:00Z"),
    });

    const ascii = new TextDecoder("latin1").decode(pdf);
    expect(ascii.startsWith("%PDF-1.4")).toBe(true);
    expect(ascii.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(ascii).toContain("Resumo e M\\351dias por Dia");
    expect(ascii).toContain("180 ml");
  });
});
