import { describe, expect, it } from "vitest";
import {
  MAX_PHOTO_SIZE_BYTES,
  babyBirthDetailsSchema,
  createAppointmentSchema,
  createBabySchema,
  createFamilySchema,
  createGrowthMeasurementSchema,
  createInvitationSchema,
  createVaccineSchema,
  doctorSchema,
  ianaTimezoneSchema,
  photoUploadSchema,
  recordDiaperSchema,
  recordFeedingSchema,
  recordHealthNoteSchema,
  recordMedicationSchema,
  recordSimpleEventSchema,
  recordSleepSchema,
  signUpSchema,
  sleepWindowSchema,
  updateAppointmentSchema,
  updateDiaperSchema,
  updateFeedingSchema,
  updateGrowthMeasurementSchema,
  updateHealthNoteSchema,
  updateMedicationSchema,
  updateNotificationPreferencesSchema,
  updateSimpleEventSchema,
  updateSleepSchema,
  updateVaccineSchema,
  vaccinationReminderPreferencesSchema,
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

    const baseInvite = {
      familyId: "11111111-1111-4111-8111-111111111111",
      invitedEmail: "baba.teste@exemplo.com",
      role: "caregiver" as const,
      allBabiesAccess: true,
      permissions: {
        canCreateEvents: true,
        canEditOwnEvents: true,
        canEditAnyEvent: false,
        canUploadPhotos: true,
        canViewHealthNotes: true,
        canManageBabies: false,
      },
    };

    expect(
      createInvitationSchema.safeParse({ ...baseInvite, expiresInHours: 72 })
        .success,
    ).toBe(true);

    // 30 dias (720h) e Indefinido (null)
    expect(
      createInvitationSchema.safeParse({ ...baseInvite, expiresInHours: 720 })
        .success,
    ).toBe(true);
    const indefinite = createInvitationSchema.safeParse({
      ...baseInvite,
      expiresInHours: null,
    });
    expect(indefinite.success).toBe(true);
    if (indefinite.success) {
      expect(indefinite.data.expiresInHours).toBeNull();
    }

    // Acima de 30 dias (721h) deve ser rejeitado
    expect(
      createInvitationSchema.safeParse({ ...baseInvite, expiresInHours: 721 })
        .success,
    ).toBe(false);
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

  it("valida cadastro de bebê e registro completo de sono com idempotencyKey", () => {
    expect(
      createBabySchema.safeParse({
        familyId: "11111111-1111-4111-8111-111111111111",
        name: "Bebê Teste Sol",
        nickname: "Solzinho",
        birthDate: "2026-06-15",
        notes: "Observação opcional",
      }).success,
    ).toBe(true);

    expect(
      createBabySchema.safeParse({
        familyId: "11111111-1111-4111-8111-111111111111",
        name: "Bebê Futuro",
        birthDate: "2099-01-01",
      }).success,
    ).toBe(false);

    expect(
      recordSleepSchema.safeParse({
        familyId: "11111111-1111-4111-8111-111111111111",
        babyId: "22222222-2222-4222-8222-222222222222",
        startedAt: "2026-12-06T23:30:00Z",
        endedAt: null,
        sleepType: "nap",
        location: null,
        notes: null,
        idempotencyKey: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(true);
  });

  it("valida alimentação, fralda, medicamento, saúde e banho/atividade", () => {
    const base = {
      familyId: "11111111-1111-4111-8111-111111111111",
      babyId: "22222222-2222-4222-8222-222222222222",
      occurredAt: "2026-12-06T14:00:00Z",
      idempotencyKey: "33333333-3333-4333-8333-333333333333",
    };

    expect(
      recordFeedingSchema.safeParse({
        ...base,
        feedingType: "bottle_formula",
        amount: 180,
        unit: "ml",
        acceptance: "good",
      }).success,
    ).toBe(true);

    // Quantidade sem unidade deve ser bloqueada
    expect(
      recordFeedingSchema.safeParse({
        ...base,
        feedingType: "bottle_formula",
        amount: 180,
        unit: null,
      }).success,
    ).toBe(false);

    expect(
      recordDiaperSchema.safeParse({
        ...base,
        diaperKind: "both",
        consistency: "normal",
        rashObserved: false,
      }).success,
    ).toBe(true);

    expect(
      recordMedicationSchema.safeParse({
        ...base,
        medicationName: "Vitamina D",
        doseValue: 2,
        doseUnit: "gotas",
      }).success,
    ).toBe(true);

    expect(
      recordHealthNoteSchema.safeParse({
        ...base,
        temperatureCelsius: 36.7,
        mood: "tranquilo",
        symptoms: ["nariz escorrendo"],
      }).success,
    ).toBe(true);

    expect(
      recordSimpleEventSchema.safeParse({
        ...base,
        eventType: "bath",
        subtype: "banheira",
      }).success,
    ).toBe(true);
  });

  it("valida preferências de notificação e rejeita horários inválidos", () => {
    expect(
      updateNotificationPreferencesSchema.safeParse({
        familyId: "11111111-1111-4111-8111-111111111111",
        enabledCategories: ["sleep", "feeding", "medication"],
        dailySummaryEnabled: true,
        dailySummaryHour: 20,
        hideSensitivePreview: true,
        quietHoursEnabled: true,
        quietStartHour: 22,
        quietEndHour: 7,
      }).success,
    ).toBe(true);

    expect(
      updateNotificationPreferencesSchema.safeParse({
        familyId: "11111111-1111-4111-8111-111111111111",
        enabledCategories: ["sleep"],
        dailySummaryEnabled: true,
        dailySummaryHour: 25,
        hideSensitivePreview: true,
        quietHoursEnabled: false,
        quietStartHour: 22,
        quietEndHour: 7,
      }).success,
    ).toBe(false);
  });

  it("valida consultas, vacinas e exige ao menos uma medida em crescimento", () => {
    const ids = {
      familyId: "11111111-1111-4111-8111-111111111111",
      babyId: "22222222-2222-4222-8222-222222222222",
      idempotencyKey: "33333333-3333-4333-8333-333333333333",
    };

    expect(
      createAppointmentSchema.safeParse({
        ...ids,
        title: "Consulta de rotina com pediatra",
        scheduledAt: "2026-12-15T14:00:00Z",
        location: "Clínica Central",
        professionalName: "Dra. Paula",
        reminderEnabled: true,
        notes: "Levar caderneta",
      }).success,
    ).toBe(true);

    expect(
      createVaccineSchema.safeParse({
        ...ids,
        vaccineName: "Pentavalente",
        administeredOn: "2026-12-07",
        doseLabel: "2ª dose",
        clinicOrLocation: "UBS Centro",
        lotNumber: "L2026A",
        notes: "",
      }).success,
    ).toBe(true);

    expect(
      createGrowthMeasurementSchema.safeParse({
        ...ids,
        measuredOn: "2026-12-07",
        weightKg: 7.45,
        heightCm: 66.5,
        headCircumferenceCm: 42.5,
        notes: "",
      }).success,
    ).toBe(true);

    // Deve rejeitar medição de crescimento sem nenhuma medida preenchida
    expect(
      createGrowthMeasurementSchema.safeParse({
        ...ids,
        measuredOn: "2026-12-07",
        weightKg: null,
        heightCm: null,
        headCircumferenceCm: null,
        notes: "Sem medidas",
      }).success,
    ).toBe(false);
  });

  it("valida cadastro de médicos (CRM + UF) e dados do nascimento (Apgar e alta)", () => {
    const familyId = "11111111-1111-4111-8111-111111111111";
    const babyId = "22222222-2222-4222-8222-222222222222";

    expect(
      doctorSchema.safeParse({
        familyId,
        fullName: "Dra. Ana Pediatra",
        crmNumber: "123456",
        crmState: "SP",
        phone: "(11) 99999-0000",
        email: "dra.ana@clinica.example.com",
        specialty: "Pediatria",
        clinicName: "Clínica Central",
        notes: "",
      }).success,
    ).toBe(true);

    // Cadastro de médico sem CRM (apenas nome) deve ser aceito e normalizar CRM/UF para null
    const noCrm = doctorSchema.safeParse({
      familyId,
      fullName: "Dr. Carlos Pediatra",
      crmNumber: "",
      crmState: "SP",
      phone: "(11) 98888-0000",
    });
    expect(noCrm.success).toBe(true);
    if (noCrm.success) {
      expect(noCrm.data.crmNumber).toBeNull();
      expect(noCrm.data.crmState).toBeNull();
    }

    // Se informar CRM sem UF, deve rejeitar
    expect(
      doctorSchema.safeParse({
        familyId,
        fullName: "Dr. Sem UF",
        crmNumber: "12345",
        crmState: "",
      }).success,
    ).toBe(false);

    // UF inválida deve ser rejeitada
    expect(
      doctorSchema.safeParse({
        familyId,
        fullName: "Dr. Teste",
        crmNumber: "12345",
        crmState: "XX",
      }).success,
    ).toBe(false);

    // Dados do nascimento válidos
    expect(
      babyBirthDetailsSchema.safeParse({
        familyId,
        babyId,
        birthDate: "2026-06-15",
        birthTime: "08:42",
        apgar1Min: 9,
        apgar5Min: 10,
        birthWeightGrams: 3280,
        birthLengthCm: 49.5,
        birthHeadCircumferenceCm: 34.2,
        deliveryType: "vaginal_spontaneous",
        hospitalDischargeDate: "2026-06-17",
        dischargeWeightGrams: 3120,
        isPremature: false,
        notes: "",
      }).success,
    ).toBe(true);

    // Apgar acima de 10 deve ser rejeitado
    expect(
      babyBirthDetailsSchema.safeParse({
        familyId,
        babyId,
        apgar1Min: 11,
      }).success,
    ).toBe(false);

    // Data de alta anterior ao nascimento deve ser rejeitada
    expect(
      babyBirthDetailsSchema.safeParse({
        familyId,
        babyId,
        birthDate: "2026-06-15",
        hospitalDischargeDate: "2026-06-14",
      }).success,
    ).toBe(false);
  });

  it("valida aplicação de vacina estruturada (PNI/SBIm, doses históricas) e preferências de lembrete", () => {
    const familyId = "11111111-1111-4111-8111-111111111111";
    const babyId = "22222222-2222-4222-8222-222222222222";
    const doctorId = "44444444-4444-4444-8444-444444444444";
    const idempotencyKey = "33333333-3333-4333-8333-333333333333";

    const parsed = createVaccineSchema.safeParse({
      familyId,
      babyId,
      vaccineCode: "pneumo_20",
      vaccineName: "Pneumocócica conjugada 20-valente (VPC20)",
      administeredOn: "2025-11-20",
      administeredTime: "10:15",
      doseCode: "dose_1",
      doseLabel: "1ª dose",
      scheduleSource: "sbim",
      scheduleVersion: "SBIm Criança 2026/2027",
      manufacturer: "Pfizer",
      locationType: "private_clinic",
      clinicOrLocation: "Clínica VacinaKids",
      lotNumber: "PF2026Z",
      doctorId,
      professionalName: "Enf. Marina",
      administrationRoute: "Intramuscular (IM)",
      anatomicalSite: "Vasto lateral da coxa esquerda",
      adverseReactionNotes: "Leve sensibilidade local",
      recordOrigin: "physical_card",
      isHistoricalEntry: true,
      verificationStatus: "receipt_attached",
      needsReview: false,
      notes: "Dose transcrita da caderneta física anterior à conta.",
      idempotencyKey,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.isHistoricalEntry).toBe(true);
      expect(parsed.data.doseCode).toBe("dose_1");
      expect(parsed.data.administeredTime).toBe("10:15");
    }

    // Horário inválido deve ser rejeitado
    expect(
      createVaccineSchema.safeParse({
        familyId,
        babyId,
        vaccineName: "BCG",
        administeredOn: "2026-06-16",
        administeredTime: "25:99",
        idempotencyKey,
      }).success,
    ).toBe(false);

    // Preferências de lembretes válidas e inválidas
    expect(
      vaccinationReminderPreferencesSchema.safeParse({
        familyId,
        babyId,
        notifyBeforeWindow: true,
        daysBeforeWindow: 7,
        notifyOnWindowStart: true,
        notifyOverdueReview: true,
        periodicSummaryEnabled: false,
      }).success,
    ).toBe(true);

    expect(
      vaccinationReminderPreferencesSchema.safeParse({
        familyId,
        babyId,
        notifyBeforeWindow: true,
        daysBeforeWindow: 45,
        notifyOnWindowStart: true,
        notifyOverdueReview: true,
        periodicSummaryEnabled: false,
      }).success,
    ).toBe(false);
  });

  it("valida schemas de edição de rotina (7 categorias), consultas e crescimento com lock otimista", () => {
    const eventId = "55555555-5555-4555-8555-555555555555";
    const expectedUpdatedAt = "2026-12-08T12:30:00.123456+00:00";

    expect(
      updateSleepSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        startedAt: "2026-12-08T10:00:00Z",
        endedAt: "2026-12-08T11:30:00Z",
        sleepType: "nap",
        location: "Berço",
        notes: "Corrigido horário",
      }).success,
    ).toBe(true);

    // Término antes do início deve falhar na edição de sono
    expect(
      updateSleepSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        startedAt: "2026-12-08T12:00:00Z",
        endedAt: "2026-12-08T11:00:00Z",
      }).success,
    ).toBe(false);

    expect(
      updateFeedingSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        occurredAt: "2026-12-08T12:00:00Z",
        feedingType: "bottle_formula",
        amount: 150,
        unit: "ml",
        acceptance: "good",
      }).success,
    ).toBe(true);

    // Quantidade sem unidade deve falhar
    expect(
      updateFeedingSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        occurredAt: "2026-12-08T12:00:00Z",
        feedingType: "bottle_formula",
        amount: 150,
        unit: null,
      }).success,
    ).toBe(false);

    expect(
      updateDiaperSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        occurredAt: "2026-12-08T12:00:00Z",
        diaperKind: "both",
        consistency: "normal",
        rashObserved: true,
      }).success,
    ).toBe(true);

    expect(
      updateMedicationSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        occurredAt: "2026-12-08T12:00:00Z",
        medicationName: "Vitamina D",
        doseValue: 3,
        doseUnit: "gotas",
      }).success,
    ).toBe(true);

    expect(
      updateHealthNoteSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        occurredAt: "2026-12-08T12:00:00Z",
        temperatureCelsius: 37.2,
        symptoms: ["Coriza leve"],
        mood: "sonolento",
      }).success,
    ).toBe(true);

    // Temperatura fora dos limites deve falhar
    expect(
      updateHealthNoteSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        occurredAt: "2026-12-08T12:00:00Z",
        temperatureCelsius: 52,
      }).success,
    ).toBe(false);

    expect(
      updateSimpleEventSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        eventType: "bath",
        occurredAt: "2026-12-08T12:00:00Z",
        subtype: "banheira",
      }).success,
    ).toBe(true);

    expect(
      updateSimpleEventSchema.safeParse({
        eventId,
        expectedUpdatedAt,
        eventType: "activity",
        occurredAt: "2026-12-08T12:00:00Z",
        subtype: "passeio",
      }).success,
    ).toBe(true);

    expect(
      updateAppointmentSchema.safeParse({
        id: eventId,
        expectedUpdatedAt,
        title: "Retorno pediatria",
        scheduledAt: "2026-12-20T15:00:00Z",
        status: "scheduled",
        reminderEnabled: true,
      }).success,
    ).toBe(true);

    expect(
      updateGrowthMeasurementSchema.safeParse({
        id: eventId,
        expectedUpdatedAt,
        measuredOn: "2026-12-08",
        measuredTime: "09:30",
        weightKg: 7.8,
        heightCm: 68,
        heightMeasurementMethod: "recumbent_length",
        headCircumferenceCm: 43,
      }).success,
    ).toBe(true);

    // Sem nenhuma medida deve falhar na edição de crescimento
    expect(
      updateGrowthMeasurementSchema.safeParse({
        id: eventId,
        expectedUpdatedAt,
        measuredOn: "2026-12-08",
        weightKg: null,
        heightCm: null,
        headCircumferenceCm: null,
      }).success,
    ).toBe(false);

    expect(
      updateVaccineSchema.safeParse({
        id: eventId,
        expectedUpdatedAt,
        vaccineCode: "bcg",
        vaccineName: "BCG (Bacilo de Calmette e Guérin)",
        administeredOn: "2026-12-08",
        administeredTime: "10:15",
        doseCode: "unique",
        doseLabel: "Dose única",
        scheduleSource: "pni",
        scheduleVersion: "PNI 2026",
        manufacturer: "FAP / Butantan",
        locationType: "ubs",
        clinicOrLocation: "UBS Vila Mariana",
        lotNumber: "LOT123",
        notes: "Sem reações",
      }).success,
    ).toBe(true);

    // Sem expectedUpdatedAt ou com data inválida deve falhar na edição de vacina
    expect(
      updateVaccineSchema.safeParse({
        id: eventId,
        expectedUpdatedAt: "",
        vaccineName: "BCG",
        administeredOn: "2026-12-08",
      }).success,
    ).toBe(false);

    expect(
      updateVaccineSchema.safeParse({
        id: eventId,
        expectedUpdatedAt,
        vaccineName: "BCG",
        administeredOn: "08/12/2026",
      }).success,
    ).toBe(false);
  });
});
