import { z } from "zod";

export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (ADR 0001)

export const ALLOWED_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const DEFAULT_FAMILY_TIMEZONE = "America/Sao_Paulo";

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
