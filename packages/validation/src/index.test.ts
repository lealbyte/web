import { describe, expect, it } from "vitest";
import {
  MAX_PHOTO_SIZE_BYTES,
  createFamilySchema,
  createInvitationSchema,
  ianaTimezoneSchema,
  photoUploadSchema,
  signUpSchema,
  sleepWindowSchema,
} from "./index";

describe("@babycare/validation", () => {
  it("valida fuso horário IANA brasileiro válido e rejeita fuso inexistente", () => {
    expect(ianaTimezoneSchema.safeParse("America/Sao_Paulo").success).toBe(true);
    expect(ianaTimezoneSchema.safeParse("America/Manaus").success).toBe(true);
    expect(ianaTimezoneSchema.safeParse("Invalid/Zone").success).toBe(false);
  });

  it("valida cadastro com senha forte e confirmação idêntica", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "Maria Responsável",
        email: "Maria@Exemplo.com",
        password: "SenhaForte123",
        confirmPassword: "SenhaForte123",
      }).success,
    ).toBe(true);

    expect(
      signUpSchema.safeParse({
        fullName: "Maria Responsável",
        email: "maria@exemplo.com",
        password: "123",
        confirmPassword: "123",
      }).success,
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        fullName: "Maria Responsável",
        email: "maria@exemplo.com",
        password: "SenhaForte123",
        confirmPassword: "OutraSenha123",
      }).success,
    ).toBe(false);
  });

  it("valida criação de família e convite com permissões", () => {
    expect(
      createFamilySchema.safeParse({
        name: "Família Teste Sol",
        defaultTimezone: "America/Sao_Paulo",
      }).success,
    ).toBe(true);

    expect(
      createFamilySchema.safeParse({
        name: "A",
        defaultTimezone: "America/Sao_Paulo",
      }).success,
    ).toBe(false);

    expect(
      createInvitationSchema.safeParse({
        familyId: "11111111-1111-4111-8111-111111111111",
        invitedEmail: "baba.teste@exemplo.com",
        role: "caregiver",
        allBabiesAccess: true,
        permissions: {
          canCreateEvents: true,
          canEditOwnEvents: true,
          canEditAnyEvent: false,
          canUploadPhotos: true,
          canViewHealthNotes: true,
          canManageBabies: false,
        },
        expiresInHours: 72,
      }).success,
    ).toBe(true);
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
