import { describe, expect, it } from "vitest";
import type { BabyVaccineRecord } from "@babycare/types";
import { evaluateBabyVaccinationSchedule } from "@babycare/domain";
import {
  buildVaccinationCardPdfBytes,
  buildVaccinationCardPrintHtml,
} from "./vaccineCardPdf";

const SAMPLE_VACCINE: BabyVaccineRecord = {
  id: "vac-1",
  family_id: "fam-1",
  baby_id: "baby-1",
  vaccine_name: "BCG",
  vaccine_code: "bcg",
  dose_code: "unique",
  schedule_source: "pni",
  schedule_version: "PNI Brasil 2026",
  administered_on: "2026-06-16",
  administered_time: "09:30",
  dose_label: "Dose única",
  manufacturer: "Serum Institute of India",
  location_type: "hospital",
  clinic_or_location: "Maternidade São Paulo",
  lot_number: "BCG2026",
  professional_name: "Enf. Paula",
  record_origin: "physical_card",
  is_historical_entry: true,
  verification_status: "receipt_attached",
  needs_review: false,
  receipt_storage_path: "families/fam-1/babies/baby-1/vaccines/vac-1/a.jpg",
  notes: "Aplicação confirmada na maternidade.",
  created_by: "user-1",
  author_name: "Mãe",
  deleted_at: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

describe("vaccineCardPdf", () => {
  it("gera PDF 1.4 local válido separando doses aplicadas de doses futuras não aplicadas", () => {
    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "pni",
      records: [SAMPLE_VACCINE],
      referenceDate: new Date("2026-12-07T12:00:00Z"),
      timeZone: "America/Sao_Paulo",
    });

    const bytes = buildVaccinationCardPdfBytes({
      familyName: "Família Sol",
      babyName: "Sol Silva",
      babyNickname: "Solzinho",
      babyBirthDate: "2026-06-15",
      timeZone: "America/Sao_Paulo",
      plan,
      vaccines: [SAMPLE_VACCINE],
      generatedAt: new Date("2026-12-07T15:00:00Z"),
    });

    expect(bytes.length).toBeGreaterThan(1000);
    const ascii = new TextDecoder("latin1").decode(bytes);
    expect(ascii.startsWith("%PDF-1.4")).toBe(true);
    expect(ascii.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(ascii).toContain("VACINAS APLICADAS \\(CONFIRMADAS\\)");
    expect(ascii).toContain("DOSES FUTURAS / PENDENTES");
    expect(ascii).toContain("Serum Institute of India");
    expect(ascii).toContain("BCG2026");
    expect(ascii).toContain("P\\341gina 2 de 2");
  });

  it("gera HTML A4 limpo escapando caracteres e preservando aviso não médico", () => {
    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "sbim",
      records: [SAMPLE_VACCINE],
      referenceDate: new Date("2026-12-07T12:00:00Z"),
      timeZone: "America/Sao_Paulo",
    });

    const html = buildVaccinationCardPrintHtml({
      familyName: "Família <Teste>",
      babyName: "Sol Silva",
      babyBirthDate: "2026-06-15",
      timeZone: "America/Sao_Paulo",
      plan,
      vaccines: [SAMPLE_VACCINE],
      generatedAt: new Date("2026-12-07T15:00:00Z"),
    });

    expect(html).toContain("Família &lt;Teste&gt;");
    expect(html).toContain("Vacinas Aplicadas (Confirmadas)");
    expect(html).toContain("NÃO APLICADAS");
    expect(html).toContain("Nenhum link público permanente");
  });
});
