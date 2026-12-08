import { describe, expect, it } from "vitest";
import {
  applyWhoHeightMethodAdjustment,
  buildWhoReferenceCurveSeries,
  calculateDefaultWhoMonthRange,
  calculateWhoZScoreAndPercentile,
  formatWhoPercentilePtBr,
  formatWhoZScorePtBr,
  getWhoLmsParams,
  getWhoReferenceSexLegendPtBr,
  standardNormalCdf,
  valueAtWhoZScore,
  whoMonthToDay,
} from "./lms";
import {
  WHO_DATASET_PROVENANCE,
  WHO_MAX_AGE_DAYS,
  WHO_MISSING_SEX_MESSAGE,
  WHO_STANDARDS_VERSION,
  type WhoIndicator,
} from "./manifest";

describe("WHO Child Growth Standards 2006 — proveniência e integridade", () => {
  it("registra exatamente os 6 datasets oficiais (meninas e meninos para os 3 indicadores) com SHA-256 e URL oficial", () => {
    expect(WHO_STANDARDS_VERSION).toContain("WHO Child Growth Standards 2006");
    expect(WHO_DATASET_PROVENANCE).toHaveLength(6);

    const combinations = new Set(
      WHO_DATASET_PROVENANCE.map((d) => `${d.indicator}:${d.sex}`),
    );
    expect(combinations).toEqual(
      new Set([
        "weight_for_age:female",
        "weight_for_age:male",
        "length_height_for_age:female",
        "length_height_for_age:male",
        "head_circumference_for_age:female",
        "head_circumference_for_age:male",
      ]),
    );

    for (const entry of WHO_DATASET_PROVENANCE) {
      expect(entry.sourceUrl).toMatch(/^https:\/\/cdn\.who\.int\//);
      expect(entry.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(entry.dayMin).toBe(0);
      expect(entry.dayMax).toBe(WHO_MAX_AGE_DAYS);
      expect(entry.rowCount).toBe(1857);
    }
  });
});

describe("WHO LMS — validação exata contra tabelas oficiais WHO 2006 (meninas e meninos separados)", () => {
  const officialCheckpoints: Array<{
    indicator: WhoIndicator;
    sex: "female" | "male";
    day: number;
    sd3neg: number;
    sd2neg: number;
    sd0: number;
    sd2: number;
    sd3: number;
  }> = [
    // Weight-for-age Girls (wfa-girls-zscore-expanded-tables.xlsx)
    { indicator: "weight_for_age", sex: "female", day: 0, sd3neg: 2.033, sd2neg: 2.395, sd0: 3.232, sd2: 4.23, sd3: 4.793 },
    { indicator: "weight_for_age", sex: "female", day: 180, sd3neg: 5.061, sd2neg: 5.703, sd0: 7.265, sd2: 9.295, sd3: 10.531 },
    { indicator: "weight_for_age", sex: "female", day: 730, sd3neg: 8.064, sd2neg: 9.033, sd0: 11.474, sd2: 14.841, sd3: 17.008 },
    { indicator: "weight_for_age", sex: "female", day: 1856, sd3neg: 12.145, sd2neg: 13.854, sd0: 18.389, sd2: 25.19, sd3: 29.903 },
    // Weight-for-age Boys (wfa-boys-zscore-expanded-tables.xlsx)
    { indicator: "weight_for_age", sex: "male", day: 0, sd3neg: 2.08, sd2neg: 2.459, sd0: 3.346, sd2: 4.419, sd3: 5.031 },
    { indicator: "weight_for_age", sex: "male", day: 180, sd3neg: 5.646, sd2neg: 6.325, sd0: 7.9, sd2: 9.808, sd3: 10.904 },
    { indicator: "weight_for_age", sex: "male", day: 730, sd3neg: 8.63, sd2neg: 9.67, sd0: 12.148, sd2: 15.272, sd3: 17.128 },
    { indicator: "weight_for_age", sex: "male", day: 1856, sd3neg: 12.459, sd2neg: 14.175, sd0: 18.497, sd2: 24.411, sd3: 28.171 },
    // Length/height-for-age Girls (lhfa-girls-zscore-expanded-tables.xlsx)
    { indicator: "length_height_for_age", sex: "female", day: 0, sd3neg: 43.56, sd2neg: 45.422, sd0: 49.148, sd2: 52.873, sd3: 54.736 },
    { indicator: "length_height_for_age", sex: "female", day: 180, sd3neg: 58.804, sd2neg: 61.067, sd0: 65.591, sd2: 70.116, sd3: 72.378 },
    { indicator: "length_height_for_age", sex: "female", day: 730, sd3neg: 76.725, sd2neg: 79.95, sd0: 86.401, sd2: 92.851, sd3: 96.077 },
    { indicator: "length_height_for_age", sex: "female", day: 731, sd3neg: 76.049, sd2neg: 79.276, sd0: 85.73, sd2: 92.184, sd3: 95.411 },
    { indicator: "length_height_for_age", sex: "female", day: 1856, sd3neg: 95.562, sd2neg: 100.353, sd0: 109.935, sd2: 119.517, sd3: 124.308 },
    // Length/height-for-age Boys (lhfa-boys-zscore-expanded-tables.xlsx)
    { indicator: "length_height_for_age", sex: "male", day: 0, sd3neg: 44.205, sd2neg: 46.098, sd0: 49.884, sd2: 53.67, sd3: 55.564 },
    { indicator: "length_height_for_age", sex: "male", day: 180, sd3neg: 61.07, sd2neg: 63.208, sd0: 67.484, sd2: 71.759, sd3: 73.897 },
    { indicator: "length_height_for_age", sex: "male", day: 730, sd3neg: 78.638, sd2neg: 81.693, sd0: 87.802, sd2: 93.911, sd3: 96.966 },
    { indicator: "length_height_for_age", sex: "male", day: 731, sd3neg: 77.961, sd2neg: 81.017, sd0: 87.13, sd2: 93.243, sd3: 96.3 },
    { indicator: "length_height_for_age", sex: "male", day: 1856, sd3neg: 96.488, sd2neg: 101.158, sd0: 110.497, sd2: 119.836, sd3: 124.506 },
    // Head circumference-for-age Girls (hcfa-girls-zscore-expanded-tables.xlsx)
    { indicator: "head_circumference_for_age", sex: "female", day: 0, sd3neg: 30.326, sd2neg: 31.51, sd0: 33.879, sd2: 36.247, sd3: 37.432 },
    { indicator: "head_circumference_for_age", sex: "female", day: 180, sd3neg: 38.235, sd2neg: 39.537, sd0: 42.14, sd2: 44.744, sd3: 46.045 },
    { indicator: "head_circumference_for_age", sex: "female", day: 1856, sd3neg: 45.696, sd2neg: 47.119, sd0: 49.965, sd2: 52.811, sd3: 54.234 },
    // Head circumference-for-age Boys (hcfa-boys-zscore-expanded-tables.xlsx)
    { indicator: "head_circumference_for_age", sex: "male", day: 0, sd3neg: 30.651, sd2neg: 31.921, sd0: 34.462, sd2: 37.002, sd3: 38.273 },
    { indicator: "head_circumference_for_age", sex: "male", day: 180, sd3neg: 39.611, sd2neg: 40.83, sd0: 43.269, sd2: 45.708, sd3: 46.927 },
    { indicator: "head_circumference_for_age", sex: "male", day: 1856, sd3neg: 46.285, sd2neg: 47.781, sd0: 50.775, sd2: 53.769, sd3: 55.266 },
  ];

  it("reproduz os valores oficiais SD3neg, SD2neg, SD0, SD2 e SD3 dentro de 0,001 e inverte exatamente para z-score", () => {
    for (const cp of officialCheckpoints) {
      const lms = getWhoLmsParams(cp.sex, cp.indicator, cp.day);
      expect(lms).not.toBeNull();
      const restricted = cp.indicator === "weight_for_age";

      expect(Math.abs(valueAtWhoZScore(lms!, -3, restricted) - cp.sd3neg)).toBeLessThan(0.001);
      expect(Math.abs(valueAtWhoZScore(lms!, -2, restricted) - cp.sd2neg)).toBeLessThan(0.001);
      expect(Math.abs(valueAtWhoZScore(lms!, 0, restricted) - cp.sd0)).toBeLessThan(0.001);
      expect(Math.abs(valueAtWhoZScore(lms!, 2, restricted) - cp.sd2)).toBeLessThan(0.001);
      expect(Math.abs(valueAtWhoZScore(lms!, 3, restricted) - cp.sd3)).toBeLessThan(0.001);

      const resMed = calculateWhoZScoreAndPercentile({
        sex: cp.sex,
        indicator: cp.indicator,
        ageInDays: cp.day,
        value: cp.sd0,
      });
      expect(resMed.status).toBe("ok");
      if (resMed.status === "ok") {
        expect(Math.abs(resMed.zScore)).toBeLessThanOrEqual(0.01);
        expect(resMed.percentile).toBe(50.0);
      }

      const resPlus2 = calculateWhoZScoreAndPercentile({
        sex: cp.sex,
        indicator: cp.indicator,
        ageInDays: cp.day,
        value: cp.sd2,
      });
      expect(resPlus2.status).toBe("ok");
      if (resPlus2.status === "ok") {
        expect(Math.abs(resPlus2.zScore - 2)).toBeLessThanOrEqual(0.01);
        expect(resPlus2.percentile).toBe(97.7);
      }
    }
  });

  it("aplica a correção oficial de cauda (restricted tail) para |z| > 3 no peso por idade", () => {
    // wfa_girls day 180: SD4 = 11.767, SD4neg = 4.419
    const high = calculateWhoZScoreAndPercentile({
      sex: "female",
      indicator: "weight_for_age",
      ageInDays: 180,
      value: 11.767,
    });
    expect(high.status).toBe("ok");
    if (high.status === "ok") {
      expect(Math.abs(high.zScore - 4)).toBeLessThanOrEqual(0.01);
    }

    const low = calculateWhoZScoreAndPercentile({
      sex: "male",
      indicator: "weight_for_age",
      ageInDays: 180,
      value: 4.966,
    });
    expect(low.status).toBe("ok");
    if (low.status === "ok") {
      expect(Math.abs(low.zScore + 4)).toBeLessThanOrEqual(0.01);
    }
  });

  it("mantém meninas e meninos estritamente separados para a mesma medição e idade", () => {
    const girl = calculateWhoZScoreAndPercentile({
      sex: "female",
      indicator: "weight_for_age",
      ageInDays: 180,
      value: 7.9,
    });
    const boy = calculateWhoZScoreAndPercentile({
      sex: "male",
      indicator: "weight_for_age",
      ageInDays: 180,
      value: 7.9,
    });
    expect(girl.status).toBe("ok");
    expect(boy.status).toBe("ok");
    if (girl.status === "ok" && boy.status === "ok") {
      // 7.9 kg aos 180d é exatamente a mediana para meninos (z=0), mas acima da mediana para meninas (z>0.6)
      expect(Math.abs(boy.zScore)).toBeLessThanOrEqual(0.01);
      expect(girl.zScore).toBeGreaterThan(0.6);
      expect(girl.referenceLegend).toBe("Referência WHO — meninas");
      expect(boy.referenceLegend).toBe("Referência WHO — meninos");
    }
  });

  it("bloqueia cálculo e curvas quando o sexo de referência não está informado (sem fallback)", () => {
    const res = calculateWhoZScoreAndPercentile({
      sex: null,
      indicator: "weight_for_age",
      ageInDays: 180,
      value: 7.5,
    });
    expect(res.status).toBe("unavailable");
    if (res.status === "unavailable") {
      expect(res.reason).toBe("missing_sex");
      expect(res.message).toBe(WHO_MISSING_SEX_MESSAGE);
    }

    expect(
      buildWhoReferenceCurveSeries({
        sex: null,
        indicator: "weight_for_age",
        maxMonths: 24,
      }),
    ).toEqual([]);
  });

  it("não extrapola além de 60 meses completos (1856 dias) nem aceita idade negativa", () => {
    const over = calculateWhoZScoreAndPercentile({
      sex: "female",
      indicator: "weight_for_age",
      ageInDays: 1857,
      value: 19,
    });
    expect(over.status).toBe("unavailable");
    if (over.status === "unavailable") {
      expect(over.reason).toBe("age_out_of_range");
    }

    const neg = calculateWhoZScoreAndPercentile({
      sex: "male",
      indicator: "head_circumference_for_age",
      ageInDays: -1,
      value: 34,
    });
    expect(neg.status).toBe("unavailable");
  });

  it("aplica a correção metodológica WHO de 0,7 cm entre comprimento deitado e altura em pé sem alterar o valor bruto", () => {
    // Até 730 dias: padrão é deitado. Se medido em pé, soma +0,7 cm.
    expect(applyWhoHeightMethodAdjustment(80.0, 700, "standing_height")).toEqual({
      adjustedCm: 80.7,
      adjustmentCm: 0.7,
    });
    expect(applyWhoHeightMethodAdjustment(80.0, 700, "recumbent_length")).toEqual({
      adjustedCm: 80.0,
      adjustmentCm: 0,
    });

    // A partir de 731 dias: padrão é em pé. Se medido deitado, subtrai -0,7 cm.
    expect(applyWhoHeightMethodAdjustment(86.43, 731, "recumbent_length")).toEqual({
      adjustedCm: 85.73,
      adjustmentCm: -0.7,
    });

    const res = calculateWhoZScoreAndPercentile({
      sex: "female",
      indicator: "length_height_for_age",
      ageInDays: 731,
      value: 86.43,
      heightMeasurementMethod: "recumbent_length",
    });
    expect(res.status).toBe("ok");
    if (res.status === "ok") {
      expect(res.rawValue).toBe(86.43);
      expect(res.adjustedValue).toBe(85.73);
      expect(res.methodAdjustmentCm).toBe(-0.7);
      // 85.73 é exatamente SD0 da menina no dia 731!
      expect(Math.abs(res.zScore)).toBeLessThanOrEqual(0.01);
    }
  });

  it("gera séries das 7 curvas oficiais (-3 a +3) e inclui os dias exatos 730 e 731 na altura 0–60 meses", () => {
    const series = buildWhoReferenceCurveSeries({
      sex: "female",
      indicator: "length_height_for_age",
      maxMonths: 60,
    });
    expect(series).toHaveLength(7);
    expect(series.map((s) => s.level)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
    const medianDays = series[3]!.points.map((p) => p.day);
    expect(medianDays).toContain(0);
    expect(medianDays).toContain(730);
    expect(medianDays).toContain(731);
    expect(medianDays).toContain(1856);
  });

  it("formata z-score, percentil e legenda em pt-BR corretamente", () => {
    expect(standardNormalCdf(0)).toBeCloseTo(0.5, 6);
    expect(standardNormalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(formatWhoZScorePtBr(0.42)).toBe("+0,42");
    expect(formatWhoZScorePtBr(-1.15)).toBe("-1,15");
    expect(formatWhoZScorePtBr(0)).toBe("0,00");
    expect(formatWhoPercentilePtBr(50)).toBe("50,0%");
    expect(formatWhoPercentilePtBr(0.02)).toBe("< 0,1%");
    expect(formatWhoPercentilePtBr(99.98)).toBe("> 99,9%");
    expect(getWhoReferenceSexLegendPtBr("female")).toBe("Referência WHO — meninas");
    expect(getWhoReferenceSexLegendPtBr("male")).toBe("Referência WHO — meninos");
  });

  it("calcula intervalo padrão inicial (0 até idade em meses + 1) e suporta recorte dinâmico de meses", () => {
    // Bebê nascido em 2026-06-15 avaliado em 2026-12-08 tem 5 meses completos -> padrão 0 a 6 meses
    expect(
      calculateDefaultWhoMonthRange(
        "2026-06-15",
        new Date("2026-12-08T15:00:00Z"),
        "America/Sao_Paulo",
      ),
    ).toEqual({ minMonths: 0, maxMonths: 6 });

    // Recém-nascido (0 meses completos) -> padrão 0 a 1 mês
    expect(
      calculateDefaultWhoMonthRange(
        "2026-12-01",
        new Date("2026-12-08T15:00:00Z"),
        "America/Sao_Paulo",
      ),
    ).toEqual({ minMonths: 0, maxMonths: 1 });

    // Criança acima de 60 meses nunca extrapola além de 60
    expect(
      calculateDefaultWhoMonthRange(
        "2020-01-01",
        new Date("2026-12-08T15:00:00Z"),
        "America/Sao_Paulo",
      ),
    ).toEqual({ minMonths: 0, maxMonths: 60 });

    const zoomed = buildWhoReferenceCurveSeries({
      sex: "male",
      indicator: "weight_for_age",
      minMonths: 3,
      maxMonths: 9,
    });
    expect(zoomed).toHaveLength(7);
    const days = zoomed[3]!.points.map((p) => p.day);
    expect(days[0]).toBe(whoMonthToDay(3));
    expect(days[days.length - 1]).toBe(whoMonthToDay(9));
  });
});

