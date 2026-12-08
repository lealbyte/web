import { describe, expect, it } from "vitest";
import type { BabyVaccineRecord } from "@babycare/types";
import { getVaccineCatalogItem, searchVaccineCatalog } from "./catalog";
import {
  checkVaccineEntryConflicts,
  detectPotentialDuplicateVaccineRecord,
  evaluateBabyVaccinationSchedule,
  suggestNextDoseForVaccine,
} from "./engine";
import { VACCINE_SCHEDULE_METADATA } from "./manifest";
import { PNI_2026_RULES, SBIM_2026_RULES } from "./schedules";

function makeRecord(overrides: Partial<BabyVaccineRecord>): BabyVaccineRecord {
  return {
    id: overrides.id ?? "rec-1",
    family_id: "fam-1",
    baby_id: "baby-1",
    vaccine_name: overrides.vaccine_name ?? "BCG",
    vaccine_code: overrides.vaccine_code ?? "bcg",
    dose_code: overrides.dose_code ?? "unique",
    schedule_source: overrides.schedule_source ?? "pni",
    schedule_version: overrides.schedule_version ?? "PNI Brasil 2026",
    administered_on: overrides.administered_on ?? "2026-06-15",
    dose_label: overrides.dose_label ?? "Dose única",
    clinic_or_location: overrides.clinic_or_location ?? "UBS Centro",
    lot_number: overrides.lot_number ?? "L2026",
    receipt_storage_path: overrides.receipt_storage_path ?? null,
    notes: overrides.notes ?? null,
    created_by: "user-1",
    author_name: "Responsável",
    deleted_at: null,
    created_at: "2026-06-15T12:00:00Z",
    updated_at: "2026-06-15T12:00:00Z",
    ...overrides,
  };
}

describe("Módulo de Vacinação — Catálogo, PNI 2026 e SBIm 2026/2027", () => {
  it("mantém metadados oficiais vigentes (PNI 2026 e SBIm 2026/2027) sem usar SBIm 2021/2022", () => {
    expect(VACCINE_SCHEDULE_METADATA.pni.year).toBe("2026");
    expect(VACCINE_SCHEDULE_METADATA.pni.sourceUrl).toContain("gov.br/saude");

    expect(VACCINE_SCHEDULE_METADATA.sbim.year).toBe("2026/2027");
    expect(VACCINE_SCHEDULE_METADATA.sbim.documentSha256).toBe(
      "ee7380d59fabad1c17d5c426ccdfce260224f5257242ec4f8c569dbf73f1ff04",
    );
    expect(VACCINE_SCHEDULE_METADATA.sbim.version).not.toContain("2021");
    expect(VACCINE_SCHEDULE_METADATA.sbim.version).not.toContain("2022");
    expect(PNI_2026_RULES.length).toBeGreaterThanOrEqual(25);
    expect(SBIM_2026_RULES.length).toBeGreaterThanOrEqual(30);
  });

  it("distingue valências diferentes no catálogo (Pneumo 10/13/15/20 e Meningo C/ACWY/B) sem tratá-las como iguais", () => {
    const pneumo = searchVaccineCatalog("pneumo");
    const pneumoCodes = pneumo.map((v) => v.code);
    expect(pneumoCodes).toEqual(
      expect.arrayContaining(["pneumo_10", "pneumo_13", "pneumo_15", "pneumo_20"]),
    );

    const meningo = searchVaccineCatalog("meningite");
    const meningoCodes = meningo.map((v) => v.code);
    expect(meningoCodes).toEqual(
      expect.arrayContaining(["meningo_c", "meningo_acwy", "meningo_b"]),
    );

    expect(getVaccineCatalogItem("meningo_c")?.valencyGroup).not.toBe(
      getVaccineCatalogItem("meningo_b")?.valencyGroup,
    );
  });

  it("mantém PNI 2026 e SBIm 2026/2027 independentes (ex.: MenB, Hepatite A 2 doses e Dengue 4a apenas na SBIm)", () => {
    const pni = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "pni",
      records: [],
      referenceDate: new Date("2026-12-08T15:00:00Z"),
    });
    const sbim = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "sbim",
      records: [],
      referenceDate: new Date("2026-12-08T15:00:00Z"),
    });

    expect(pni.slots.some((s) => s.rule.vaccineCode === "meningo_b")).toBe(false);
    expect(sbim.slots.some((s) => s.rule.vaccineCode === "meningo_b")).toBe(true);

    // Hepatite A: PNI tem 1 dose aos 15m; SBIm tem 2 doses (12m e 18m)
    expect(
      pni.slots.filter((s) => s.rule.vaccineCode === "hepatite_a"),
    ).toHaveLength(1);
    expect(
      sbim.slots.filter((s) => s.rule.vaccineCode === "hepatite_a"),
    ).toHaveLength(2);

    // Dengue: rotina infantil a partir de 4 anos apenas na SBIm (PNI é a partir de 10 anos)
    expect(pni.slots.some((s) => s.rule.vaccineCode === "dengue_qdenga")).toBe(
      false,
    );
    expect(sbim.slots.some((s) => s.rule.vaccineCode === "dengue_qdenga")).toBe(
      true,
    );
  });

  it("calcula corretamente Aplicada, No período, Próxima, Pendente e Data recomendada passou a partir do nascimento", () => {
    // Bebê nascido em 2026-06-15 avaliado em 2026-12-08 (~5m23d)
    const records: BabyVaccineRecord[] = [
      makeRecord({
        id: "r1",
        vaccine_code: "bcg",
        dose_code: "unique",
        administered_on: "2026-06-16",
      }),
      makeRecord({
        id: "r2",
        vaccine_code: "hepb",
        dose_code: "dose_1",
        administered_on: "2026-06-15",
      }),
      makeRecord({
        id: "r3",
        vaccine_code: "penta_dtp_hib_hb",
        dose_code: "dose_1",
        administered_on: "2026-08-17",
      }),
    ];

    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "pni",
      records,
      referenceDate: new Date("2026-12-08T15:00:00Z"),
    });

    const bcg = plan.slots.find((s) => s.rule.id === "pni2026_bcg_unique");
    const menC2 = plan.slots.find((s) => s.rule.id === "pni2026_menc_d2");
    const penta3 = plan.slots.find((s) => s.rule.id === "pni2026_penta_d3");
    const penta2 = plan.slots.find((s) => s.rule.id === "pni2026_penta_d2");
    const scr1 = plan.slots.find((s) => s.rule.id === "pni2026_scr_d1");

    expect(bcg?.status).toBe("applied");
    expect(menC2?.status).toBe("in_window"); // 5 meses (nov/26 a dez/26)
    expect(penta3?.status).toBe("upcoming"); // 6 meses (15/12/2026 -> em 7 dias)
    expect(penta2?.status).toBe("overdue_review"); // 4 meses (janela terminou em 15/11/2026)
    expect(scr1?.status).toBe("pending"); // 12 meses (jun/2027)
    expect(plan.summary.applied).toBe(3);
  });

  it("nunca marca vacinas condicionais (ex.: Nirsevimabe VSR) como em atraso", () => {
    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2025-06-15",
      scheduleSource: "sbim",
      records: [],
      referenceDate: new Date("2026-12-08T15:00:00Z"),
    });
    const vsr = plan.slots.find((s) => s.rule.id === "sbim2026_vsr_monoclonal");
    expect(vsr?.status).not.toBe("overdue_review");
  });

  it("sinaliza Revisão necessária quando há conflito de intervalo mínimo ou idade mínima sem apagar o histórico", () => {
    const records: BabyVaccineRecord[] = [
      makeRecord({
        id: "p1",
        vaccine_code: "penta_dtp_hib_hb",
        dose_code: "dose_1",
        administered_on: "2026-08-15",
      }),
      makeRecord({
        id: "p2",
        vaccine_code: "penta_dtp_hib_hb",
        dose_code: "dose_2",
        administered_on: "2026-08-30", // apenas 15 dias após D1 (mínimo oficial = 30d)
      }),
    ];

    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "pni",
      records,
      referenceDate: new Date("2026-12-08T15:00:00Z"),
    });

    const d2 = plan.slots.find((s) => s.rule.id === "pni2026_penta_d2");
    expect(d2?.status).toBe("needs_review");
    expect(d2?.reviewMessages.length).toBeGreaterThan(0);

    const conflicts = checkVaccineEntryConflicts({
      birthDate: "2026-06-15",
      vaccineCode: "rotavirus_mono",
      doseCode: "dose_1",
      administeredOn: "2026-07-10", // 25 dias < mínimo 45 dias no PNI
      scheduleSource: "pni",
      existingRecords: [],
    });
    expect(conflicts.length).toBeGreaterThan(0);
  });

  it("detecta possível duplicidade, sugere a próxima dose pelo histórico e preserva registros antigos sem vaccine_code", () => {
    const existing: BabyVaccineRecord[] = [
      makeRecord({
        id: "r1",
        vaccine_code: "meningo_c",
        vaccine_name: "Meningocócica C (conjugada)",
        dose_code: "dose_1",
        administered_on: "2026-09-15",
      }),
      makeRecord({
        id: "legacy-1",
        vaccine_code: null,
        dose_code: null,
        vaccine_name: "Vacina antiga texto livre",
        administered_on: "2026-07-01",
      }),
    ];

    const dup = detectPotentialDuplicateVaccineRecord({
      vaccineCode: "meningo_c",
      vaccineName: "Meningocócica C (conjugada)",
      doseCode: "dose_1",
      administeredOn: "2026-09-17",
      existingRecords: existing,
    });
    expect(dup?.id).toBe("r1");

    const suggestion = suggestNextDoseForVaccine({
      vaccineCode: "meningo_c",
      scheduleSource: "pni",
      existingRecords: existing,
    });
    expect(suggestion.suggestedDoseCode).toBe("dose_2");

    const plan = evaluateBabyVaccinationSchedule({
      birthDate: "2026-06-15",
      scheduleSource: "pni",
      records: existing,
      referenceDate: new Date("2026-12-08T15:00:00Z"),
    });
    expect(plan.unmatchedRecords.map((r) => r.id)).toContain("legacy-1");
  });
});
