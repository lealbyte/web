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

const MINIMAL_VACCINE: BabyVaccineRecord = {
  id: "vac-2",
  family_id: "fam-1",
  baby_id: "baby-1",
  vaccine_name: "Hepatite B",
  vaccine_code: "hep_b",
  dose_code: "dose_0",
  schedule_source: "pni",
  schedule_version: "PNI Brasil 2026",
  administered_on: "2026-06-16",
  administered_time: null,
  dose_label: "Ao nascer",
  manufacturer: null,
  location_type: null,
  clinic_or_location: null,
  lot_number: null,
  professional_name: null,
  record_origin: "manual_family",
  is_historical_entry: false,
  verification_status: "family_reported",
  needs_review: false,
  receipt_storage_path: null,
  notes: null,
  created_by: "user-1",
  author_name: "Mãe",
  deleted_at: null,
  created_at: "2026-12-01T10:05:00Z",
  updated_at: "2026-12-01T10:05:00Z",
};

describe("vaccineCardPdf", () => {
  it("gera PDF 1.4 em A4 paisagem (842x595) com resumo, tabelas separadas, cabeçalho repetido e rodapé legal", () => {
    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "pni",
      records: [SAMPLE_VACCINE, MINIMAL_VACCINE],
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
      vaccines: [SAMPLE_VACCINE, MINIMAL_VACCINE],
      generatedAt: new Date("2026-12-07T15:00:00Z"),
    });

    expect(bytes.length).toBeGreaterThan(2000);
    const ascii = new TextDecoder("latin1").decode(bytes);
    expect(ascii.startsWith("%PDF-1.4")).toBe(true);
    expect(ascii.trimEnd().endsWith("%%EOF")).toBe(true);
    // A4 paisagem: 842 x 595 pontos
    expect(ascii).toContain("/MediaBox [0 0 842 595]");
    // Separação clara aplicadas x pendentes
    expect(ascii).toContain("VACINAS APLICADAS \\(CONFIRMADAS\\)");
    expect(ascii).toContain("DOSES FUTURAS / PENDENTES \\(N\\303O APLICADAS\\)");
    // Dados reais e ausência marcada sem inventar
    expect(ascii).toContain("Serum Institute of India");
    expect(ascii).toContain("BCG2026");
    expect(ascii).toContain("N\\343o informado");
    // Legenda e rodapé legal obrigatório
    expect(ascii).toContain("Legenda:");
    expect(ascii).toContain("n\\343o substitui a carteira oficial");
    // Paginação multipágina com cabeçalho de continuação
    expect(ascii).toContain("Continua\\347\\343o");
    expect(ascii).toContain("P\\341gina 2 de");
  });

  it("gera HTML A4 paisagem limpo escapando caracteres e preservando aviso não médico", () => {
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

    expect(html).toContain("@page { size: A4 landscape;");
    expect(html).toContain("Família &lt;Teste&gt;");
    expect(html).toContain("Vacinas Aplicadas (Confirmadas)");
    expect(html).toContain("NÃO APLICADAS");
    expect(html).toContain("não substitui a carteira oficial");
    expect(html).toContain("Nenhum link público permanente");
  });
});
