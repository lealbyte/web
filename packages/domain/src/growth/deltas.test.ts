import { describe, expect, it } from "vitest";
import {
  GROWTH_FIRST_MEASUREMENT_MESSAGE,
  GROWTH_MISSING_CURRENT_MESSAGE,
  GROWTH_NO_PREVIOUS_INDICATOR_MESSAGE,
  buildGrowthMeasurementComparison,
  formatGrowthDeltaValuePtBr,
  formatGrowthMetricValuePtBr,
  sortGrowthMeasurementsChronologically,
  type GrowthMeasurementComparable,
} from "./deltas";

function makeMeasurement(
  overrides: Partial<GrowthMeasurementComparable> & { id: string },
): GrowthMeasurementComparable {
  return {
    baby_id: "baby-1",
    measured_on: "2026-10-01",
    measured_time: null,
    created_at: "2026-10-01T12:00:00Z",
    appointment_id: null,
    appointment_title: null,
    doctor_id: null,
    doctor_label: null,
    weight_kg: null,
    height_cm: null,
    head_circumference_cm: null,
    ...overrides,
  };
}

describe("growth measurement deltas", () => {
  it("handles the first measurement of each indicator without inventing zero", () => {
    const m1 = makeMeasurement({
      id: "m1",
      measured_on: "2026-10-01",
      weight_kg: 4.2,
      height_cm: 53.5,
      head_circumference_cm: 36.0,
    });

    const result = buildGrowthMeasurementComparison({
      measurements: [m1],
      selectedMeasurementId: "m1",
    });

    expect(result).not.toBeNull();
    expect(result!.isFirstMeasurementOverall).toBe(true);
    expect(result!.indicators.weight.status).toBe("first_measurement");
    expect(result!.indicators.weight.currentFormatted).toBe("4,20 kg");
    expect(result!.indicators.weight.delta).toBeNull();
    expect(result!.indicators.weight.emptyMessage).toBe(
      GROWTH_FIRST_MEASUREMENT_MESSAGE,
    );
    expect(result!.indicators.height.status).toBe("first_measurement");
    expect(result!.indicators.height.currentFormatted).toBe("53,5 cm");
    expect(result!.indicators.head_circumference.status).toBe(
      "first_measurement",
    );
    expect(result!.indicators.head_circumference.currentFormatted).toBe(
      "36,0 cm",
    );
  });

  it("compares each of the 3 indicators independently against previous valid dates", () => {
    const measurements = [
      // Perímetro cefálico mais antigo (01/10)
      makeMeasurement({
        id: "m1",
        measured_on: "2026-10-01",
        weight_kg: 6.8,
        height_cm: 65.0,
        head_circumference_cm: 42.0,
      }),
      // Altura em 20/10 (sem PC)
      makeMeasurement({
        id: "m2",
        measured_on: "2026-10-20",
        weight_kg: 7.2,
        height_cm: 67.0,
        head_circumference_cm: null,
      }),
      // Peso em 10/11 (sem altura e sem PC)
      makeMeasurement({
        id: "m3",
        measured_on: "2026-11-10",
        weight_kg: 7.5,
        height_cm: null,
        head_circumference_cm: null,
      }),
      // Medição completa em 25/11
      makeMeasurement({
        id: "m4",
        measured_on: "2026-11-25",
        weight_kg: 7.8,
        height_cm: 68.0,
        head_circumference_cm: 43.5,
      }),
    ];

    const result = buildGrowthMeasurementComparison({
      measurements,
      selectedMeasurementId: "m4",
    });

    expect(result).not.toBeNull();
    expect(result!.isFirstMeasurementOverall).toBe(false);

    // Peso compara com 10/11
    expect(result!.indicators.weight.previousMeasuredOn).toBe("2026-11-10");
    expect(result!.indicators.weight.previousFormatted).toBe("7,50 kg");
    expect(result!.indicators.weight.delta).toBe(0.3);
    expect(result!.indicators.weight.deltaFormatted).toBe("+0,30 kg");
    expect(result!.indicators.weight.direction).toBe("up");

    // Altura compara com 20/10
    expect(result!.indicators.height.previousMeasuredOn).toBe("2026-10-20");
    expect(result!.indicators.height.previousFormatted).toBe("67,0 cm");
    expect(result!.indicators.height.delta).toBe(1);
    expect(result!.indicators.height.deltaFormatted).toBe("+1,0 cm");
    expect(result!.indicators.height.direction).toBe("up");

    // Perímetro cefálico compara com 01/10
    expect(result!.indicators.head_circumference.previousMeasuredOn).toBe(
      "2026-10-01",
    );
    expect(result!.indicators.head_circumference.previousFormatted).toBe(
      "42,0 cm",
    );
    expect(result!.indicators.head_circumference.delta).toBe(1.5);
    expect(result!.indicators.head_circumference.deltaFormatted).toBe(
      "+1,5 cm",
    );
  });

  it("shows missing_current when an indicator is not provided on the selected measurement", () => {
    const measurements = [
      makeMeasurement({
        id: "m1",
        measured_on: "2026-10-01",
        weight_kg: 7.0,
        height_cm: 66.0,
        head_circumference_cm: 42.5,
      }),
      makeMeasurement({
        id: "m2",
        measured_on: "2026-11-01",
        weight_kg: 7.4,
        height_cm: null,
        head_circumference_cm: 43.0,
      }),
    ];

    const result = buildGrowthMeasurementComparison({
      measurements,
      selectedMeasurementId: "m2",
    });

    expect(result!.indicators.weight.status).toBe("compared");
    expect(result!.indicators.height.status).toBe("missing_current");
    expect(result!.indicators.height.currentValue).toBeNull();
    expect(result!.indicators.height.delta).toBeNull();
    expect(result!.indicators.height.emptyMessage).toBe(
      GROWTH_MISSING_CURRENT_MESSAGE,
    );
    expect(result!.indicators.head_circumference.status).toBe("compared");
  });

  it("shows no_previous_for_indicator when only one indicator lacks prior data", () => {
    const measurements = [
      makeMeasurement({
        id: "m1",
        measured_on: "2026-10-01",
        weight_kg: 7.0,
        height_cm: 66.0,
        head_circumference_cm: null,
      }),
      makeMeasurement({
        id: "m2",
        measured_on: "2026-11-01",
        weight_kg: 7.4,
        height_cm: 67.5,
        head_circumference_cm: 43.2,
      }),
    ];

    const result = buildGrowthMeasurementComparison({
      measurements,
      selectedMeasurementId: "m2",
    });

    expect(result!.isFirstMeasurementOverall).toBe(false);
    expect(result!.indicators.weight.status).toBe("compared");
    expect(result!.indicators.height.status).toBe("compared");
    expect(result!.indicators.head_circumference.status).toBe(
      "no_previous_for_indicator",
    );
    expect(result!.indicators.head_circumference.currentFormatted).toBe(
      "43,2 cm",
    );
    expect(result!.indicators.head_circumference.emptyMessage).toBe(
      GROWTH_NO_PREVIOUS_INDICATOR_MESSAGE,
    );
  });

  it("handles increase, decrease (negative sign), and unchanged equality accurately", () => {
    const measurements = [
      makeMeasurement({
        id: "m1",
        measured_on: "2026-10-01",
        weight_kg: 7.85,
        height_cm: 68.0,
        head_circumference_cm: 43.5,
      }),
      makeMeasurement({
        id: "m2",
        measured_on: "2026-10-15",
        weight_kg: 7.625, // redução com 3 casas decimais
        height_cm: 68.0, // igualdade
        head_circumference_cm: 43.8, // aumento
      }),
    ];

    const result = buildGrowthMeasurementComparison({
      measurements,
      selectedMeasurementId: "m2",
    });

    expect(result!.indicators.weight.direction).toBe("down");
    expect(result!.indicators.weight.directionLabel).toBe("Redução");
    expect(result!.indicators.weight.delta).toBe(-0.225);
    expect(result!.indicators.weight.deltaFormatted).toBe("-0,225 kg");

    expect(result!.indicators.height.direction).toBe("same");
    expect(result!.indicators.height.directionLabel).toBe("Sem alteração");
    expect(result!.indicators.height.delta).toBe(0);
    expect(result!.indicators.height.deltaFormatted).toBe("0,0 cm");

    expect(result!.indicators.head_circumference.direction).toBe("up");
    expect(result!.indicators.head_circumference.directionLabel).toBe(
      "Aumento",
    );
    expect(result!.indicators.head_circumference.delta).toBe(0.3);
    expect(result!.indicators.head_circumference.deltaFormatted).toBe(
      "+0,3 cm",
    );
  });

  it("orders two measurements on the same day by measured_time and never compares a record against itself", () => {
    // Registro da tarde criado ANTES no banco, mas medido DEPOIS (16:30 vs 08:15)
    const afternoon = makeMeasurement({
      id: "m-afternoon",
      measured_on: "2026-11-10",
      measured_time: "16:30:00",
      created_at: "2026-11-10T10:00:00Z",
      weight_kg: 7.65,
    });
    const morning = makeMeasurement({
      id: "m-morning",
      measured_on: "2026-11-10",
      measured_time: "08:15",
      created_at: "2026-11-10T18:00:00Z",
      weight_kg: 7.5,
    });

    const sorted = sortGrowthMeasurementsChronologically([afternoon, morning]);
    expect(sorted.map((m) => m.id)).toEqual(["m-morning", "m-afternoon"]);

    const morningCmp = buildGrowthMeasurementComparison({
      measurements: [afternoon, morning],
      selectedMeasurementId: "m-morning",
    });
    expect(morningCmp!.indicators.weight.status).toBe("first_measurement");
    expect(morningCmp!.indicators.weight.previousMeasurementId).toBeNull();

    const afternoonCmp = buildGrowthMeasurementComparison({
      measurements: [afternoon, morning],
      selectedMeasurementId: "m-afternoon",
    });
    expect(afternoonCmp!.indicators.weight.previousMeasurementId).toBe(
      "m-morning",
    );
    expect(afternoonCmp!.indicators.weight.deltaFormatted).toBe("+0,15 kg");
  });

  it("handles two measurements on the same day without measured_time stably via created_at", () => {
    const first = makeMeasurement({
      id: "a",
      measured_on: "2026-11-10",
      measured_time: null,
      created_at: "2026-11-10T09:00:00Z",
      weight_kg: 7.4,
    });
    const second = makeMeasurement({
      id: "b",
      measured_on: "2026-11-10",
      measured_time: null,
      created_at: "2026-11-10T15:00:00Z",
      weight_kg: 7.5,
    });

    const secondCmp = buildGrowthMeasurementComparison({
      measurements: [second, first],
      selectedMeasurementId: "b",
    });
    expect(secondCmp!.indicators.weight.previousMeasurementId).toBe("a");
    expect(secondCmp!.indicators.weight.deltaFormatted).toBe("+0,10 kg");
  });

  it("recalculates subsequent deltas when an older measurement is edited or deleted", () => {
    const m1 = makeMeasurement({
      id: "m1",
      measured_on: "2026-10-01",
      weight_kg: 6.5,
    });
    const m2 = makeMeasurement({
      id: "m2",
      measured_on: "2026-10-20",
      weight_kg: 7.0,
    });
    const m3 = makeMeasurement({
      id: "m3",
      measured_on: "2026-11-10",
      weight_kg: 7.6,
    });

    const initial = buildGrowthMeasurementComparison({
      measurements: [m1, m2, m3],
      selectedMeasurementId: "m3",
    });
    expect(initial!.indicators.weight.deltaFormatted).toBe("+0,60 kg");

    // Edição de m2: 7.0 -> 7.25
    const afterEdit = buildGrowthMeasurementComparison({
      measurements: [m1, { ...m2, weight_kg: 7.25 }, m3],
      selectedMeasurementId: "m3",
    });
    expect(afterEdit!.indicators.weight.deltaFormatted).toBe("+0,35 kg");
    expect(afterEdit!.indicators.weight.previousFormatted).toBe("7,25 kg");

    // Exclusão de m2: m3 passa a comparar contra m1 (6.5)
    const afterDelete = buildGrowthMeasurementComparison({
      measurements: [m1, m3],
      selectedMeasurementId: "m3",
    });
    expect(afterDelete!.indicators.weight.previousMeasurementId).toBe("m1");
    expect(afterDelete!.indicators.weight.previousMeasuredOn).toBe(
      "2026-10-01",
    );
    expect(afterDelete!.indicators.weight.deltaFormatted).toBe("+1,10 kg");
  });

  it("strictly isolates measurements by baby_id (never crosses children)", () => {
    const otherBaby = makeMeasurement({
      id: "other-baby-m",
      baby_id: "baby-2",
      measured_on: "2026-10-15",
      weight_kg: 12.0,
      height_cm: 85.0,
      head_circumference_cm: 48.0,
    });
    const baby1First = makeMeasurement({
      id: "b1-m1",
      baby_id: "baby-1",
      measured_on: "2026-10-01",
      weight_kg: 6.5,
      height_cm: 64.0,
    });
    const baby1Second = makeMeasurement({
      id: "b1-m2",
      baby_id: "baby-1",
      measured_on: "2026-11-01",
      weight_kg: 7.0,
      height_cm: 66.0,
      head_circumference_cm: 42.0,
    });

    const result = buildGrowthMeasurementComparison({
      measurements: [otherBaby, baby1First, baby1Second],
      selectedMeasurementId: "b1-m2",
      babyId: "baby-1",
    });

    expect(result!.indicators.weight.previousMeasurementId).toBe("b1-m1");
    expect(result!.indicators.weight.deltaFormatted).toBe("+0,50 kg");
    // PC do outro bebê NÃO deve vazar para baby-1
    expect(result!.indicators.head_circumference.status).toBe(
      "no_previous_for_indicator",
    );
    expect(result!.indicators.head_circumference.previousMeasurementId).toBeNull();
  });

  it("orders by real measured_on rather than created_at (retroactive entry)", () => {
    // Registro retroativo criado depois, mas com data real anterior
    const current = makeMeasurement({
      id: "m-nov",
      measured_on: "2026-11-15",
      created_at: "2026-11-15T10:00:00Z",
      weight_kg: 8.0,
    });
    const retroactive = makeMeasurement({
      id: "m-oct",
      measured_on: "2026-10-15",
      created_at: "2026-11-20T10:00:00Z",
      weight_kg: 7.4,
    });

    const result = buildGrowthMeasurementComparison({
      measurements: [current, retroactive],
      selectedMeasurementId: "m-nov",
    });

    expect(result!.indicators.weight.previousMeasurementId).toBe("m-oct");
    expect(result!.indicators.weight.deltaFormatted).toBe("+0,60 kg");
  });

  it("merges complementary indicators recorded in the same appointment without self-comparing", () => {
    const older = makeMeasurement({
      id: "m-old",
      measured_on: "2026-10-01",
      weight_kg: 7.0,
      height_cm: 65.0,
    });
    const apptWeight = makeMeasurement({
      id: "m-appt-w",
      measured_on: "2026-11-01",
      appointment_id: "appt-1",
      weight_kg: 7.5,
      height_cm: null,
    });
    const apptHeight = makeMeasurement({
      id: "m-appt-h",
      measured_on: "2026-11-01",
      appointment_id: "appt-1",
      weight_kg: null,
      height_cm: 67.0,
    });

    const result = buildGrowthMeasurementComparison({
      measurements: [older, apptWeight, apptHeight],
      selectedMeasurementId: "m-appt-w",
    });

    expect(result!.indicators.weight.currentFormatted).toBe("7,50 kg");
    expect(result!.indicators.weight.deltaFormatted).toBe("+0,50 kg");
    expect(result!.indicators.height.currentFormatted).toBe("67,0 cm");
    expect(result!.indicators.height.previousMeasurementId).toBe("m-old");
    expect(result!.indicators.height.deltaFormatted).toBe("+2,0 cm");
  });

  it("formats stored precision cleanly", () => {
    expect(formatGrowthMetricValuePtBr(7.5, "weight")).toBe("7,50 kg");
    expect(formatGrowthMetricValuePtBr(7.535, "weight")).toBe("7,535 kg");
    expect(formatGrowthMetricValuePtBr(68, "height")).toBe("68,0 cm");
    expect(formatGrowthMetricValuePtBr(43.25, "head_circumference")).toBe(
      "43,25 cm",
    );
    expect(formatGrowthDeltaValuePtBr(0.3, "weight")).toBe("+0,30 kg");
    expect(formatGrowthDeltaValuePtBr(-0.15, "weight")).toBe("-0,15 kg");
    expect(formatGrowthDeltaValuePtBr(0, "height")).toBe("0,0 cm");
  });
});
