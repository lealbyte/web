import { describe, expect, it } from "vitest";
import {
  aggregateFeedingByUnit,
  buildPrivateBabyAvatarPath,
  buildPrivateEventPhotoPath,
  calculateCompletedSleepSeconds,
  formatBabyAgePtBr,
  formatDateTimeBR,
  formatDurationPtBr,
  formatIsoDateBR,
  formatTimeBR,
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
});
