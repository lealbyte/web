import { describe, expect, it } from "vitest";
import {
  buildPrivateEventPhotoPath,
  calculateCompletedSleepSeconds,
  formatDateTimeBR,
  formatDurationPtBr,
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

  it("formata instantes UTC no padrão brasileiro e relógio 24h", () => {
    const formatted = formatDateTimeBR(
      "2026-12-06T23:30:00Z",
      "America/Sao_Paulo",
    );
    expect(formatted).toContain("06/12/2026");
    expect(formatted).toContain("20:30");
  });

  it("gera caminho de foto isolado por família e bebê", () => {
    const path = buildPrivateEventPhotoPath({
      familyId: "fam-1",
      babyId: "baby-1",
      eventId: "evt-1",
      photoId: "photo-1",
      extension: "webp",
    });
    expect(path).toBe("families/fam-1/babies/baby-1/events/evt-1/photo-1.webp");
  });
});
