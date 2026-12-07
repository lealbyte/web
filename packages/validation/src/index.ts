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
    .max(168, "Validade máxima de 7 dias (168 horas).")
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
  nickname: z
    .string()
    .trim()
    .max(40, "Apelido muito longo (máximo de 40 caracteres).")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  birthDate: z
    .union([birthDateSchema, z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  notes: z
    .string()
    .trim()
    .max(500, "Observações limitadas a 500 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const recordSleepSchema = z
  .object({
    familyId: uuidSchema,
    babyId: uuidSchema,
    startedAt: utcTimestampSchema,
    endedAt: utcTimestampSchema.nullable().optional(),
    sleepType: sleepTypeSchema.default("nap"),
    location: z
      .string()
      .trim()
      .max(80, "Local limitado a 80 caracteres.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: z
      .string()
      .trim()
      .max(500, "Observações limitadas a 500 caracteres.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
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

export const publicSupabaseEnvSchema = z.object({
  url: z.string().url("URL do Supabase inválida."),
  anonKey: z.string().min(20, "Chave pública (anon key) do Supabase inválida."),
});
