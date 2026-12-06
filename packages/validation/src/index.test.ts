import { describe, expect, it } from "vitest";
import {
  MAX_PHOTO_SIZE_BYTES,
  ianaTimezoneSchema,
  photoUploadSchema,
  sleepWindowSchema,
} from "./index";

describe("@babycare/validation", () => {
  it("valida fuso horário IANA brasileiro válido e rejeita fuso inexistente", () => {
    expect(ianaTimezoneSchema.safeParse("America/Sao_Paulo").success).toBe(true);
    expect(ianaTimezoneSchema.safeParse("America/Manaus").success).toBe(true);
    expect(ianaTimezoneSchema.safeParse("Invalid/Zone").success).toBe(false);
  });

  it("aplica limite de 5 MB e formatos seguros para upload de fotos", () => {
    expect(
      photoUploadSchema.safeParse({
        mimeType: "image/webp",
        sizeBytes: 1024 * 500,
      }).success,
    ).toBe(true);

    expect(
      photoUploadSchema.safeParse({
        mimeType: "image/svg+xml",
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    expect(
      photoUploadSchema.safeParse({
        mimeType: "image/jpeg",
        sizeBytes: MAX_PHOTO_SIZE_BYTES + 1,
      }).success,
    ).toBe(false);
  });

  it("permite sono em aberto ou cruzando meia-noite e bloqueia duração negativa", () => {
    expect(
      sleepWindowSchema.safeParse({
        startedAt: "2026-12-06T23:30:00Z",
        endedAt: null,
      }).success,
    ).toBe(true);

    expect(
      sleepWindowSchema.safeParse({
        startedAt: "2026-12-06T23:30:00Z",
        endedAt: "2026-12-07T02:15:00Z",
      }).success,
    ).toBe(true);

    expect(
      sleepWindowSchema.safeParse({
        startedAt: "2026-12-06T23:30:00Z",
        endedAt: "2026-12-06T23:00:00Z",
      }).success,
    ).toBe(false);
  });
});
