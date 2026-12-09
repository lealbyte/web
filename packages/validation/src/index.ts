import { z } from "zod";

export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (ADR 0001)

export const ALLOWED_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const DEFAULT_FAMILY_TIMEZONE = "America/Sao_Paulo";

export const BRAZILIAN_TIMEZONES = [
  { value: "America/Sao_Paulo", label: "Brasília / São Paulo (UTC-3)" },
  { value: "America/Manaus", label: "Manaus / Amazonas (UTC-4)" },
  { value: "America/Rio_Branco", label: "Rio Branco / Acre (UTC-5)" },
  { value: "America/Noronha", label: "Fernando de Noronha (UTC-2)" },
] as const;

export const uuidSchema = z.string().uuid("Identificador inválido.");

export const utcTimestampSchema = z
  .string()
  .datetime({ offset: true, message: "Horário deve estar em formato ISO com fuso/UTC." });

export const ianaTimezoneSchema = z
  .string()
  .min(1, "Fuso horário obrigatório.")
  .refine((tz) => {
    try {
      Intl.DateTimeFormat("pt-BR", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Fuso horário IANA inválido.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Informe um endereço de e-mail válido.");

export const passwordSchema = z
  .string()
  .min(8, "A senha deve ter pelo menos 8 caracteres.")
  .max(72, "A senha deve ter no máximo 72 caracteres.");

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Informe seu nome (mínimo de 2 caracteres).")
  .max(100, "Nome muito longo (máximo de 100 caracteres).");

const optionalTrimmedText = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} limitado a ${maxLen} caracteres.`)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe sua senha."),
});

export const signUpSchema = z
  .object({
    fullName: fullNameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirme sua senha."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem.",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirme a nova senha."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem.",
    path: ["confirmPassword"],
  });

export const updateProfileSchema = z.object({
  fullName: fullNameSchema,
  phone: optionalTrimmedText(30, "Telefone"),
  preferredTimezone: ianaTimezoneSchema,
});

export const familyRoleSchema = z.enum(["admin", "caregiver", "viewer"]);

export const familyPermissionsSchema = z.object({
  canCreateEvents: z.boolean(),
  canEditOwnEvents: z.boolean(),
  canEditAnyEvent: z.boolean(),
  canUploadPhotos: z.boolean(),
  canViewHealthNotes: z.boolean(),
  canManageBabies: z.boolean(),
});

export const createFamilySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome da família deve ter pelo menos 2 caracteres.")
    .max(80, "O nome da família deve ter no máximo 80 caracteres."),
  defaultTimezone: ianaTimezoneSchema.default(DEFAULT_FAMILY_TIMEZONE),
});

export const createInvitationSchema = z.object({
  familyId: uuidSchema,
  invitedEmail: emailSchema,
  role: familyRoleSchema,
  allBabiesAccess: z.boolean().default(true),
  permissions: familyPermissionsSchema,
  expiresInHours: z
    .number()
    .int()
    .min(1, "Validade mínima de 1 hora.")
    .max(720, "Validade máxima de 30 dias (720 horas).")
    .nullable()
    .default(72),
});

export const photoUploadSchema = z.object({
  mimeType: z.enum(ALLOWED_PHOTO_MIME_TYPES, {
    errorMap: () => ({
      message: "Formato de imagem não suportado. Use JPEG, PNG ou WebP.",
    }),
  }),
  sizeBytes: z
    .number()
    .int()
    .positive("O arquivo de imagem não pode estar vazio.")
    .max(
      MAX_PHOTO_SIZE_BYTES,
      "A foto ultrapassa o limite máximo de 5 MB.",
    ),
});

export const sleepTypeSchema = z.enum(["nap", "night"]);

export const babySexSchema = z.enum(["female", "male", "other", "unspecified"]);

export const whoReferenceSexSchema = z.enum(["female", "male"]);

export const birthDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data de nascimento válida (AAAA-MM-DD).")
  .refine((value) => {
    const parsed = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed) && parsed <= Date.now() + 86_400_000;
  }, "A data de nascimento não pode estar no futuro.");

export const createBabySchema = z.object({
  familyId: uuidSchema,
  name: z
    .string()
    .trim()
    .min(1, "Informe o nome do bebê.")
    .max(80, "Nome muito longo (máximo de 80 caracteres)."),
  nickname: optionalTrimmedText(40, "Apelido"),
  birthDate: z
    .union([birthDateSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sex: z
    .union([babySexSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  whoReferenceSex: z
    .union([whoReferenceSexSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  allergies: optionalTrimmedText(300, "Alergias e restrições"),
  healthNotes: optionalTrimmedText(500, "Informações de saúde"),
  notes: optionalTrimmedText(500, "Observações"),
});

export const recordSleepSchema = z
  .object({
    familyId: uuidSchema,
    babyId: uuidSchema,
    startedAt: utcTimestampSchema,
    endedAt: utcTimestampSchema.nullable().optional(),
    sleepType: sleepTypeSchema.default("nap"),
    location: optionalTrimmedText(80, "Local"),
    notes: optionalTrimmedText(500, "Observações"),
    idempotencyKey: uuidSchema,
  })
  .refine(
    (data) => {
      if (!data.endedAt) {
        return true;
      }
      return (
        new Date(data.endedAt).getTime() >= new Date(data.startedAt).getTime()
      );
    },
    {
      message: "O horário de término do sono não pode ser anterior ao início.",
      path: ["endedAt"],
    },
  );

export const feedingTypeSchema = z.enum([
  "breastfeeding",
  "bottle_formula",
  "bottle_breast_milk",
  "baby_food",
  "fruit",
  "solid",
  "water",
  "other",
]);

export const feedingUnitSchema = z.enum(["ml", "g", "oz", "portions"]);

export const feedingAcceptanceSchema = z.enum(["good", "partial", "refused"]);

export const breastSideSchema = z.enum(["left", "right", "both"]);

export const recordFeedingSchema = z
  .object({
    familyId: uuidSchema,
    babyId: uuidSchema,
    occurredAt: utcTimestampSchema,
    feedingType: feedingTypeSchema,
    amount: z.number().min(0, "Quantidade não pode ser negativa.").max(5000).nullable().optional(),
    unit: feedingUnitSchema.nullable().optional(),
    breastSide: breastSideSchema.nullable().optional(),
    leftDurationSec: z.number().int().min(0).max(14400).nullable().optional(),
    rightDurationSec: z.number().int().min(0).max(14400).nullable().optional(),
    acceptance: feedingAcceptanceSchema.nullable().optional(),
    foodDescription: optionalTrimmedText(160, "Descrição do alimento"),
    notes: optionalTrimmedText(500, "Observações"),
    idempotencyKey: uuidSchema,
  })
  .refine(
    (data) => data.amount === null || data.amount === undefined || Boolean(data.unit),
    {
      message: "Selecione a unidade ao informar uma quantidade.",
      path: ["unit"],
    },
  );

export const diaperKindSchema = z.enum(["wet", "dirty", "both", "dry_change"]);

export const recordDiaperSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  occurredAt: utcTimestampSchema,
  diaperKind: diaperKindSchema,
  consistency: optionalTrimmedText(40, "Característica das fezes"),
  color: optionalTrimmedText(40, "Cor"),
  rashObserved: z.boolean().default(false),
  notes: optionalTrimmedText(500, "Observações"),
  idempotencyKey: uuidSchema,
});

export const recordMedicationSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  occurredAt: utcTimestampSchema,
  medicationName: z
    .string()
    .trim()
    .min(1, "Informe o nome do medicamento.")
    .max(120, "Nome do medicamento limitado a 120 caracteres."),
  doseValue: z.number().positive("A dose deve ser maior que zero.").max(10000).nullable().optional(),
  doseUnit: optionalTrimmedText(30, "Unidade da dose"),
  scheduledAt: utcTimestampSchema.nullable().optional(),
  administeredAt: utcTimestampSchema.nullable().optional(),
  guidanceNote: optionalTrimmedText(300, "Orientação informada"),
  notes: optionalTrimmedText(500, "Observações"),
  idempotencyKey: uuidSchema,
});

export const babyMoodSchema = z.enum([
  "tranquilo",
  "alegre",
  "sonolento",
  "agitado",
  "choroso",
  "outro",
]);

export const recordHealthNoteSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  occurredAt: utcTimestampSchema,
  temperatureCelsius: z
    .number()
    .min(30, "Temperatura fora do intervalo esperado (30°C a 45°C).")
    .max(45, "Temperatura fora do intervalo esperado (30°C a 45°C).")
    .nullable()
    .optional(),
  symptoms: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
  mood: babyMoodSchema.nullable().optional(),
  notes: optionalTrimmedText(500, "Observações"),
  idempotencyKey: uuidSchema,
});

export const recordSimpleEventSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  eventType: z.enum(["bath", "activity"]),
  occurredAt: utcTimestampSchema,
  subtype: optionalTrimmedText(60, "Tipo"),
  notes: optionalTrimmedText(500, "Observações"),
  idempotencyKey: uuidSchema,
});

export const sleepWindowSchema = z
  .object({
    startedAt: utcTimestampSchema,
    endedAt: utcTimestampSchema.nullable().optional(),
  })
  .refine(
    (data) => {
      if (!data.endedAt) {
        return true;
      }
      return new Date(data.endedAt).getTime() >= new Date(data.startedAt).getTime();
    },
    {
      message: "O horário de término do sono não pode ser anterior ao início.",
      path: ["endedAt"],
    },
  );

export const eventTypeSchema = z.enum([
  "sleep",
  "feeding",
  "diaper",
  "bath",
  "medication",
  "activity",
  "health_note",
]);

export const updateNotificationPreferencesSchema = z.object({
  familyId: uuidSchema,
  enabledCategories: z.array(eventTypeSchema).max(7),
  dailySummaryEnabled: z.boolean(),
  dailySummaryHour: z
    .number()
    .int()
    .min(0, "Hora deve estar entre 0 e 23.")
    .max(23, "Hora deve estar entre 0 e 23."),
  hideSensitivePreview: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietStartHour: z
    .number()
    .int()
    .min(0, "Hora deve estar entre 0 e 23.")
    .max(23, "Hora deve estar entre 0 e 23."),
  quietEndHour: z
    .number()
    .int()
    .min(0, "Hora deve estar entre 0 e 23.")
    .max(23, "Hora deve estar entre 0 e 23."),
});

export const publicSupabaseEnvSchema = z.object({
  url: z.string().url("URL do Supabase inválida."),
  anonKey: z.string().min(20, "Chave pública (anon key) do Supabase inválida."),
});

const isoDateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida (AAAA-MM-DD).");

const timeHmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Informe um horário válido (HH:mm).");

export const brazilianUfSchema = z.enum([
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
]);

export const deliveryTypeSchema = z.enum([
  "vaginal_spontaneous",
  "vaginal_forceps",
  "vaginal_vacuum",
  "cesarean",
  "other",
  "not_informed",
]);

export const heightMeasurementMethodSchema = z.enum([
  "recumbent_length",
  "standing_height",
]);

export const doctorSchema = z
  .object({
    familyId: uuidSchema,
    fullName: z
      .string()
      .trim()
      .min(2, "Informe o nome completo do médico.")
      .max(120, "Nome do médico limitado a 120 caracteres."),
    crmNumber: z
      .union([
        z
          .string()
          .trim()
          .min(2, "Informe pelo menos 2 caracteres para o número do CRM.")
          .max(20, "CRM limitado a 20 caracteres.")
          .regex(
            /^[0-9A-Za-z.\-/ ]+$/,
            "CRM deve conter apenas números, letras ou separadores simples.",
          ),
        z.literal(""),
      ])
      .nullable()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim().toUpperCase() : null)),
    crmState: z
      .union([brazilianUfSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    phone: optionalTrimmedText(30, "Telefone"),
    email: z
      .union([
        z
          .string()
          .trim()
          .email("Informe um e-mail válido para o médico.")
          .max(120, "E-mail limitado a 120 caracteres."),
        z.literal(""),
      ])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
    specialty: optionalTrimmedText(80, "Especialidade"),
    clinicName: optionalTrimmedText(140, "Clínica / local"),
    notes: optionalTrimmedText(500, "Observações"),
  })
  .transform((data) => ({
    ...data,
    // Se CRM não foi informado, normaliza UF para null para manter consistência com o banco
    crmState: data.crmNumber ? data.crmState : null,
  }))
  .superRefine((data, ctx) => {
    if (data.crmNumber && !data.crmState) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["crmState"],
        message: "Selecione a UF do CRM quando informar o número do CRM.",
      });
    }
  });

export const babyBirthDetailsSchema = z
  .object({
    familyId: uuidSchema,
    babyId: uuidSchema,
    birthDate: z
      .union([isoDateOnlySchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    birthTime: z
      .union([timeHmSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.slice(0, 5) : null)),
    apgar1Min: z
      .number()
      .int("Apgar 1º minuto deve ser um número inteiro.")
      .min(0, "Apgar 1º minuto deve estar entre 0 e 10.")
      .max(10, "Apgar 1º minuto deve estar entre 0 e 10.")
      .nullable()
      .optional(),
    apgar5Min: z
      .number()
      .int("Apgar 5º minuto deve ser um número inteiro.")
      .min(0, "Apgar 5º minuto deve estar entre 0 e 10.")
      .max(10, "Apgar 5º minuto deve estar entre 0 e 10.")
      .nullable()
      .optional(),
    birthWeightGrams: z
      .number()
      .int("Peso ao nascer em gramas deve ser inteiro.")
      .positive("O peso ao nascer deve ser maior que zero.")
      .max(15000, "Peso ao nascer acima do limite aceito (15.000 g).")
      .nullable()
      .optional(),
    birthLengthCm: z
      .number()
      .positive("O comprimento ao nascer deve ser maior que zero.")
      .max(100, "Comprimento ao nascer acima do limite aceito (100 cm).")
      .nullable()
      .optional(),
    birthHeadCircumferenceCm: z
      .number()
      .positive("O perímetro cefálico ao nascer deve ser maior que zero.")
      .max(60, "Perímetro cefálico ao nascer acima do limite aceito (60 cm).")
      .nullable()
      .optional(),
    deliveryType: z
      .union([deliveryTypeSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    hospitalDischargeDate: z
      .union([isoDateOnlySchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    dischargeWeightGrams: z
      .number()
      .int("Peso na alta em gramas deve ser inteiro.")
      .positive("O peso na alta deve ser maior que zero.")
      .max(15000, "Peso na alta acima do limite aceito (15.000 g).")
      .nullable()
      .optional(),
    isPremature: z.boolean().nullable().optional(),
    gestationalAgeWeeks: z
      .number()
      .int("Semanas de idade gestacional deve ser inteiro.")
      .min(20, "Idade gestacional mínima aceita: 20 semanas.")
      .max(44, "Idade gestacional máxima aceita: 44 semanas.")
      .nullable()
      .optional(),
    gestationalAgeDays: z
      .number()
      .int("Dias de idade gestacional deve ser inteiro.")
      .min(0, "Dias de idade gestacional devem estar entre 0 e 6.")
      .max(6, "Dias de idade gestacional devem estar entre 0 e 6.")
      .nullable()
      .optional(),
    notes: optionalTrimmedText(500, "Observações do nascimento"),
  })
  .refine(
    (data) => {
      if (!data.hospitalDischargeDate || !data.birthDate) {
        return true;
      }
      return data.hospitalDischargeDate >= data.birthDate;
    },
    {
      message:
        "A data da alta hospitalar não pode ser anterior à data de nascimento do bebê.",
      path: ["hospitalDischargeDate"],
    },
  );

export const createAppointmentSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  doctorId: z
    .union([uuidSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  title: z
    .string()
    .trim()
    .min(2, "Informe o título da consulta ou compromisso.")
    .max(120, "Título limitado a 120 caracteres."),
  scheduledAt: utcTimestampSchema,
  location: optionalTrimmedText(160, "Local"),
  professionalName: optionalTrimmedText(120, "Profissional / especialidade"),
  reminderEnabled: z.boolean().default(false),
  notes: optionalTrimmedText(500, "Observações"),
  idempotencyKey: uuidSchema,
});

export const vaccineScheduleSourceSchema = z.enum(["pni", "sbim"]);

export const vaccineDoseCodeSchema = z.enum([
  "unique",
  "dose_0",
  "dose_1",
  "dose_2",
  "dose_3",
  "booster_1",
  "booster_2",
  "annual",
  "additional_other",
]);

export const vaccineLocationTypeSchema = z.enum([
  "ubs",
  "private_clinic",
  "hospital",
  "campaign",
  "other",
]);

export const vaccineRecordOriginSchema = z.enum([
  "physical_card",
  "official_document",
  "family_report",
  "manual_family",
  "other",
]);

export const vaccineVerificationStatusSchema = z.enum([
  "family_reported",
  "receipt_attached",
  "professional_verified",
]);

export const createVaccineSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  vaccineCode: optionalTrimmedText(60, "Código da vacina"),
  vaccineName: z
    .string()
    .trim()
    .min(2, "Informe o nome da vacina.")
    .max(120, "Nome da vacina limitado a 120 caracteres."),
  administeredOn: isoDateOnlySchema,
  administeredTime: z
    .union([timeHmSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.slice(0, 5) : null)),
  doseCode: z
    .union([vaccineDoseCodeSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  doseLabel: optionalTrimmedText(60, "Dose"),
  scheduleSource: z
    .union([z.enum(["pni", "sbim", "other"]), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  scheduleVersion: optionalTrimmedText(80, "Versão do calendário"),
  manufacturer: optionalTrimmedText(100, "Fabricante"),
  locationType: z
    .union([vaccineLocationTypeSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  clinicOrLocation: optionalTrimmedText(120, "Local / clínica"),
  lotNumber: optionalTrimmedText(60, "Lote"),
  doctorId: z
    .union([uuidSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  professionalName: optionalTrimmedText(120, "Profissional"),
  administrationRoute: optionalTrimmedText(60, "Via de administração"),
  anatomicalSite: optionalTrimmedText(80, "Local anatômico"),
  adverseReactionNotes: optionalTrimmedText(500, "Reações observadas"),
  recordOrigin: vaccineRecordOriginSchema.optional().default("manual_family"),
  isHistoricalEntry: z.boolean().optional().default(false),
  verificationStatus: vaccineVerificationStatusSchema
    .optional()
    .default("family_reported"),
  needsReview: z.boolean().optional().default(false),
  reviewReason: optionalTrimmedText(300, "Motivo da revisão"),
  notes: optionalTrimmedText(500, "Observações"),
  idempotencyKey: uuidSchema,
});

export const vaccinationReminderPreferencesSchema = z.object({
  familyId: uuidSchema,
  babyId: uuidSchema,
  notifyBeforeWindow: z.boolean(),
  daysBeforeWindow: z
    .number()
    .int("Antecedência em dias deve ser um número inteiro.")
    .min(1, "Antecedência mínima: 1 dia.")
    .max(30, "Antecedência máxima: 30 dias."),
  notifyOnWindowStart: z.boolean(),
  notifyOverdueReview: z.boolean(),
  periodicSummaryEnabled: z.boolean(),
});

export const createGrowthMeasurementSchema = z
  .object({
    familyId: uuidSchema,
    babyId: uuidSchema,
    measuredOn: isoDateOnlySchema,
    measuredTime: z
      .union([timeHmSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.slice(0, 5) : null)),
    weightKg: z
      .number()
      .positive("O peso deve ser maior que zero.")
      .max(60, "Peso acima do limite aceito (60 kg).")
      .nullable()
      .optional(),
    heightCm: z
      .number()
      .positive("A altura deve ser maior que zero.")
      .max(200, "Altura acima do limite aceito (200 cm).")
      .nullable()
      .optional(),
    heightMeasurementMethod: z
      .union([heightMeasurementMethodSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    headCircumferenceCm: z
      .number()
      .positive("O perímetro cefálico deve ser maior que zero.")
      .max(80, "Perímetro cefálico acima do limite aceito (80 cm).")
      .nullable()
      .optional(),
    appointmentId: z
      .union([uuidSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    doctorId: z
      .union([uuidSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: optionalTrimmedText(500, "Observações"),
    idempotencyKey: uuidSchema,
  })
  .refine(
    (data) =>
      (data.weightKg !== null && data.weightKg !== undefined) ||
      (data.heightCm !== null && data.heightCm !== undefined) ||
      (data.headCircumferenceCm !== null &&
        data.headCircumferenceCm !== undefined),
    {
      message:
        "Informe pelo menos uma medida (peso, altura/comprimento ou perímetro cefálico).",
      path: ["weightKg"],
    },
  );

// ============================================================================
// Schemas de edição de registros existentes (com lock otimista expectedUpdatedAt)
// ============================================================================
export const updateSleepSchema = z
  .object({
    eventId: uuidSchema,
    expectedUpdatedAt: utcTimestampSchema,
    startedAt: utcTimestampSchema,
    endedAt: utcTimestampSchema.nullable().optional(),
    sleepType: sleepTypeSchema.default("nap"),
    location: optionalTrimmedText(80, "Local"),
    notes: optionalTrimmedText(500, "Observações"),
  })
  .refine(
    (data) => {
      if (!data.endedAt) {
        return true;
      }
      return (
        new Date(data.endedAt).getTime() >= new Date(data.startedAt).getTime()
      );
    },
    {
      message: "O horário de término do sono não pode ser anterior ao início.",
      path: ["endedAt"],
    },
  );

export const updateFeedingSchema = z
  .object({
    eventId: uuidSchema,
    expectedUpdatedAt: utcTimestampSchema,
    occurredAt: utcTimestampSchema,
    feedingType: feedingTypeSchema,
    amount: z
      .number()
      .min(0, "Quantidade não pode ser negativa.")
      .max(5000)
      .nullable()
      .optional(),
    unit: feedingUnitSchema.nullable().optional(),
    breastSide: breastSideSchema.nullable().optional(),
    leftDurationSec: z.number().int().min(0).max(14400).nullable().optional(),
    rightDurationSec: z.number().int().min(0).max(14400).nullable().optional(),
    acceptance: feedingAcceptanceSchema.nullable().optional(),
    foodDescription: optionalTrimmedText(160, "Descrição do alimento"),
    notes: optionalTrimmedText(500, "Observações"),
  })
  .refine(
    (data) =>
      data.amount === null || data.amount === undefined || Boolean(data.unit),
    {
      message: "Selecione a unidade ao informar uma quantidade.",
      path: ["unit"],
    },
  );

export const updateDiaperSchema = z.object({
  eventId: uuidSchema,
  expectedUpdatedAt: utcTimestampSchema,
  occurredAt: utcTimestampSchema,
  diaperKind: diaperKindSchema,
  consistency: optionalTrimmedText(40, "Característica das fezes"),
  color: optionalTrimmedText(40, "Cor"),
  rashObserved: z.boolean().default(false),
  notes: optionalTrimmedText(500, "Observações"),
});

export const updateMedicationSchema = z.object({
  eventId: uuidSchema,
  expectedUpdatedAt: utcTimestampSchema,
  occurredAt: utcTimestampSchema,
  medicationName: z
    .string()
    .trim()
    .min(1, "Informe o nome do medicamento.")
    .max(120, "Nome do medicamento limitado a 120 caracteres."),
  doseValue: z
    .number()
    .positive("A dose deve ser maior que zero.")
    .max(10000)
    .nullable()
    .optional(),
  doseUnit: optionalTrimmedText(30, "Unidade da dose"),
  scheduledAt: utcTimestampSchema.nullable().optional(),
  administeredAt: utcTimestampSchema.nullable().optional(),
  guidanceNote: optionalTrimmedText(300, "Orientação informada"),
  notes: optionalTrimmedText(500, "Observações"),
});

export const updateHealthNoteSchema = z.object({
  eventId: uuidSchema,
  expectedUpdatedAt: utcTimestampSchema,
  occurredAt: utcTimestampSchema,
  temperatureCelsius: z
    .number()
    .min(30, "Temperatura fora do intervalo esperado (30°C a 45°C).")
    .max(45, "Temperatura fora do intervalo esperado (30°C a 45°C).")
    .nullable()
    .optional(),
  symptoms: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
  mood: babyMoodSchema.nullable().optional(),
  notes: optionalTrimmedText(500, "Observações"),
});

export const updateSimpleEventSchema = z.object({
  eventId: uuidSchema,
  expectedUpdatedAt: utcTimestampSchema,
  eventType: z.enum(["bath", "activity"]),
  occurredAt: utcTimestampSchema,
  subtype: optionalTrimmedText(60, "Tipo"),
  notes: optionalTrimmedText(500, "Observações"),
});

export const appointmentStatusSchema = z.enum([
  "scheduled",
  "completed",
  "canceled",
]);

export const updateAppointmentSchema = z.object({
  id: uuidSchema,
  expectedUpdatedAt: utcTimestampSchema,
  doctorId: z
    .union([uuidSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  title: z
    .string()
    .trim()
    .min(2, "Informe o título da consulta ou compromisso.")
    .max(120, "Título limitado a 120 caracteres."),
  scheduledAt: utcTimestampSchema,
  location: optionalTrimmedText(160, "Local"),
  professionalName: optionalTrimmedText(120, "Profissional / especialidade"),
  status: appointmentStatusSchema.optional(),
  reminderEnabled: z.boolean().default(false),
  notes: optionalTrimmedText(500, "Observações"),
});

export const updateGrowthMeasurementSchema = z
  .object({
    id: uuidSchema,
    expectedUpdatedAt: utcTimestampSchema,
    measuredOn: isoDateOnlySchema,
    measuredTime: z
      .union([timeHmSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.slice(0, 5) : null)),
    weightKg: z
      .number()
      .positive("O peso deve ser maior que zero.")
      .max(60, "Peso acima do limite aceito (60 kg).")
      .nullable()
      .optional(),
    heightCm: z
      .number()
      .positive("A altura deve ser maior que zero.")
      .max(200, "Altura acima do limite aceito (200 cm).")
      .nullable()
      .optional(),
    heightMeasurementMethod: z
      .union([heightMeasurementMethodSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    headCircumferenceCm: z
      .number()
      .positive("O perímetro cefálico deve ser maior que zero.")
      .max(80, "Perímetro cefálico acima do limite aceito (80 cm).")
      .nullable()
      .optional(),
    appointmentId: z
      .union([uuidSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    doctorId: z
      .union([uuidSchema, z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: optionalTrimmedText(500, "Observações"),
  })
  .refine(
    (data) =>
      (data.weightKg !== null && data.weightKg !== undefined) ||
      (data.heightCm !== null && data.heightCm !== undefined) ||
      (data.headCircumferenceCm !== null &&
        data.headCircumferenceCm !== undefined),
    {
      message:
        "Informe pelo menos uma medida (peso, altura/comprimento ou perímetro cefálico).",
      path: ["weightKg"],
    },
  );

export const updateVaccineSchema = createVaccineSchema
  .omit({
    familyId: true,
    babyId: true,
    idempotencyKey: true,
  })
  .extend({
    id: uuidSchema,
    expectedUpdatedAt: utcTimestampSchema,
  });


