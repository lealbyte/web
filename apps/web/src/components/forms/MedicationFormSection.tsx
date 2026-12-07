"use client";

import { CheckCircle2, Clock, Info, Pill } from "lucide-react";
import { FORM_INPUT_CLASS } from "@/components/ui";

const QUICK_DOSE_UNITS = ["gotas", "ml", "mg", "comp.", "jatos"] as const;

interface MedicationFormSectionProps {
  medName: string;
  medDose: string;
  medUnit: string;
  medScheduledLocal: string;
  medGuidance: string;
  medConfirmed: boolean;
  onMedNameChange: (val: string) => void;
  onMedDoseChange: (val: string) => void;
  onMedUnitChange: (val: string) => void;
  onMedScheduledLocalChange: (val: string) => void;
  onMedGuidanceChange: (val: string) => void;
  onMedConfirmedChange: (val: boolean) => void;
}

/**
 * Tela 12 — Medicamento (Colorido Premium).
 * Paleta rosa/roxo (#C026D3, nunca vermelho clínico), horário previsto opcional
 * e confirmação explícita obrigatória antes de marcar como administrado.
 */
export function MedicationFormSection({
  medName,
  medDose,
  medUnit,
  medScheduledLocal,
  medGuidance,
  medConfirmed,
  onMedNameChange,
  onMedDoseChange,
  onMedUnitChange,
  onMedScheduledLocalChange,
  onMedGuidanceChange,
  onMedConfirmedChange,
}: MedicationFormSectionProps) {
  return (
    <div className="space-y-4">
      {/* Aviso de limite de uso (rosa/roxo acolhedor, sem vermelho clínico) */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#F5D0FE] bg-[#FDF4FF] px-3.5 py-3 text-xs leading-relaxed text-[#701A75]">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-[#C026D3]"
        />
        <p>
          <strong>Registro informativo:</strong> anote apenas medicamentos e
          doses conforme orientação fornecida pelos responsáveis ou pediatra. O
          BabyCare não recomenda nem prescreve medicamentos.
        </p>
      </div>

      {/* Nome do medicamento */}
      <div>
        <label
          htmlFor="med-name-input"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172554]"
        >
          <Pill aria-hidden="true" className="h-3.5 w-3.5 text-[#C026D3]" />
          <span>Nome do medicamento *</span>
        </label>
        <input
          id="med-name-input"
          type="text"
          required
          value={medName}
          onChange={(e) => onMedNameChange(e.target.value)}
          placeholder="Ex.: Vitamina D"
          className={`mt-1.5 ${FORM_INPUT_CLASS}`}
        />
      </div>

      {/* Dose + Unidade com chips rápidos */}
      <div className="space-y-2 rounded-[20px] border border-[#F5D0FE] bg-[#FDF4FF]/50 p-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="med-dose-input"
              className="block text-xs font-bold text-[#172554]"
            >
              Dose (opcional)
            </label>
            <input
              id="med-dose-input"
              type="number"
              step="any"
              min="0"
              value={medDose}
              onChange={(e) => onMedDoseChange(e.target.value)}
              placeholder="Ex.: 2"
              className={`mt-1 ${FORM_INPUT_CLASS}`}
            />
          </div>
          <div>
            <label
              htmlFor="med-unit-input"
              className="block text-xs font-bold text-[#172554]"
            >
              Unidade
            </label>
            <input
              id="med-unit-input"
              type="text"
              value={medUnit}
              onChange={(e) => onMedUnitChange(e.target.value)}
              placeholder="gotas, ml, mg..."
              className={`mt-1 ${FORM_INPUT_CLASS}`}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {QUICK_DOSE_UNITS.map((unit) => {
            const active = medUnit.toLowerCase() === unit.toLowerCase();
            return (
              <button
                key={unit}
                type="button"
                onClick={() => onMedUnitChange(unit)}
                className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold transition ${
                  active
                    ? "border-[#C026D3] bg-[#C026D3] text-white"
                    : "border-[#F5D0FE] bg-white text-[#86198F] hover:bg-[#FAE8FF]"
                }`}
              >
                {unit}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horário previsto (opcional) */}
      <div>
        <label
          htmlFor="med-scheduled-input"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172554]"
        >
          <Clock aria-hidden="true" className="h-3.5 w-3.5 text-[#C026D3]" />
          <span>Horário previsto (opcional)</span>
        </label>
        <input
          id="med-scheduled-input"
          type="datetime-local"
          value={medScheduledLocal}
          onChange={(e) => onMedScheduledLocalChange(e.target.value)}
          className={`mt-1.5 ${FORM_INPUT_CLASS}`}
        />
      </div>

      {/* Orientação informada pelos responsáveis */}
      <div>
        <label
          htmlFor="med-guidance-input"
          className="block text-xs font-bold text-[#172554]"
        >
          Orientação informada pelos responsáveis (opcional)
        </label>
        <input
          id="med-guidance-input"
          type="text"
          value={medGuidance}
          onChange={(e) => onMedGuidanceChange(e.target.value)}
          placeholder="Ex.: Após a primeira mamada da manhã"
          className={`mt-1.5 ${FORM_INPUT_CLASS}`}
        />
      </div>

      {/* Confirmação explícita obrigatória antes de marcar como administrado */}
      <label
        className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-[20px] border p-3.5 transition ${
          medConfirmed
            ? "border-[#C026D3] bg-[#FAE8FF]/70 text-[#701A75] ring-2 ring-[#C026D3]/20"
            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#172554] hover:border-[#F0ABFC]"
        }`}
      >
        <input
          id="med-confirmed-checkbox"
          type="checkbox"
          checked={medConfirmed}
          onChange={(e) => onMedConfirmedChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#C026D3]"
        />
        <span className="text-xs leading-relaxed">
          <span className="inline-flex items-center gap-1 font-extrabold">
            <CheckCircle2
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${
                medConfirmed ? "text-[#C026D3]" : "text-[#94A3B8]"
              }`}
            />
            <span>Confirmação de administração *</span>
          </span>
          <span className="mt-0.5 block text-[11px] opacity-85">
            Confirmo que o medicamento e a dose informados acima foram
            administrados conforme orientação dos responsáveis.
          </span>
        </span>
      </label>
    </div>
  );
}
