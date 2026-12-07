"use client";

import { Camera, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";

interface PhotoUploaderProps {
  id?: string;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Seletor de foto privada (LGPD) com pré-visualização 4:3 e aviso transparente
 * de remoção de EXIF/GPS antes do envio ao bucket privado baby-private-media.
 */
export function PhotoUploader({
  id = "privatePhotoInput",
  file,
  onChange,
  disabled = false,
  label = "Foto privada (opcional)",
}: PhotoUploaderProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="space-y-2 rounded-[20px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#172554]">{label}</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#10B981]" />
          <span>EXIF/GPS removido</span>
        </span>
      </div>

      {previewUrl && file ? (
        <div className="flex items-center gap-3">
          <div className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Pré-visualização da foto selecionada"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#172554]">
              Selecionada: {file.name}
            </p>
            <p className="text-[11px] text-[#64748B]">
              Será comprimida e enviada ao armazenamento privado.
            </p>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(null)}
              className="mt-1.5 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B] hover:text-red-700"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Remover foto</span>
            </button>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#DDD6FE] bg-white px-4 py-2.5 text-xs font-bold text-[#7C3AED] transition hover:bg-[#F3EEFF]"
        >
          <Camera aria-hidden="true" className="h-4 w-4" />
          <span>Adicionar foto (JPEG, PNG ou WebP · até 5 MB)</span>
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled}
            className="sr-only"
            onChange={(e) => {
              const selected = e.target.files?.[0] ?? null;
              e.target.value = "";
              onChange(selected);
            }}
          />
        </label>
      )}
    </div>
  );
}
