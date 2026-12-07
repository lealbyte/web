import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
  photoUploadSchema,
} from "@babycare/validation";

export const MAX_IMAGE_DIMENSION_PX = 1600;
export const PRIVATE_MEDIA_BUCKET = "baby-private-media";
export const SIGNED_URL_TTL_SECONDS = 300; // 5 minutos (curta duração LGPD)

export interface PreparedPrivateImage {
  blob: Blob;
  mimeType: "image/webp" | "image/jpeg" | "image/png";
  extension: "webp" | "jpg" | "png";
  sizeBytes: number;
  width: number;
  height: number;
  exifStripped: true;
}

/**
 * Calcula dimensões proporcionais respeitando o lado máximo sem distorcer a foto.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxSide: number = MAX_IMAGE_DIMENSION_PX,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    throw new Error("Dimensões de imagem inválidas.");
  }
  const longest = Math.max(width, height);
  if (longest <= maxSide) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function extensionForPhotoMime(
  mimeType: (typeof ALLOWED_PHOTO_MIME_TYPES)[number],
): "webp" | "jpg" | "png" {
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/png") return "png";
  return "jpg";
}

/**
 * Prepara uma foto de criança antes do upload para o Storage privado:
 * 1. Valida que o arquivo original é uma imagem suportada;
 * 2. Redesenha a imagem em um `<canvas>` limpo, removendo 100% dos metadados EXIF
 *    (incluindo coordenadas GPS da casa/creche e identificador da câmera);
 * 3. Comprime em WebP (ou JPEG fallback) e valida o limite de 5 MB via Zod.
 */
export async function preparePrivateImageForUpload(
  file: File,
  maxSide: number = MAX_IMAGE_DIMENSION_PX,
): Promise<PreparedPrivateImage> {
  if (
    !ALLOWED_PHOTO_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_PHOTO_MIME_TYPES)[number],
    )
  ) {
    throw new Error("Formato de imagem não suportado. Use JPEG, PNG ou WebP.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const target = computeScaledDimensions(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Não foi possível processar a imagem neste navegador.");
    }
    ctx.drawImage(bitmap, 0, 0, target.width, target.height);

    const blobFromCanvas = (
      type: "image/webp" | "image/jpeg",
      quality: number,
    ): Promise<Blob | null> =>
      new Promise((resolve) => canvas.toBlob(resolve, type, quality));

    let blob = await blobFromCanvas("image/webp", 0.82);
    let mimeType: "image/webp" | "image/jpeg" = "image/webp";

    if (!blob || blob.type !== "image/webp") {
      blob = await blobFromCanvas("image/jpeg", 0.84);
      mimeType = "image/jpeg";
    }

    if (!blob) {
      throw new Error("Falha ao comprimir a imagem para envio seguro.");
    }

    if (blob.size > MAX_PHOTO_SIZE_BYTES) {
      const retry = await blobFromCanvas(mimeType, 0.65);
      if (retry) {
        blob = retry;
      }
    }

    const validated = photoUploadSchema.safeParse({
      mimeType,
      sizeBytes: blob.size,
    });
    if (!validated.success) {
      throw new Error(
        validated.error.issues[0]?.message ??
          "A imagem ultrapassa o limite permitido de 5 MB.",
      );
    }

    return {
      blob,
      mimeType,
      extension: extensionForPhotoMime(mimeType),
      sizeBytes: blob.size,
      width: target.width,
      height: target.height,
      exifStripped: true,
    };
  } finally {
    bitmap.close();
  }
}
