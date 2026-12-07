"use client";

import {
  CircleEllipsis,
  Frown,
  Info,
  Laugh,
  Moon,
  Smile,
  Thermometer,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { BABY_MOOD_LABELS_PT_BR, type BabyMood } from "@babycare/types";
import { FORM_INPUT_CLASS } from "@/components/ui";

const QUICK_TEMPS = ["36,5", "37,0", "37,5", "38,0"] as const;

const COMMON_SYMPTOMS = [
  "Coriza leve",
  "Tosse",
  "Irritação",
  "Gases / cólica",
  "Falta de apetite",
  "Manchas na pele",
] as const;

const MOOD_CARDS: Array<{
  value: BabyMood;
  shortLabel: string;
  Icon: LucideIcon;
}> = [
  { value: "tranquilo", shortLabel: "Tranquilo", Icon: Smile },
  { value: "alegre", shortLabel: "Alegre", Icon: Laugh },
  { value: "sonolento", shortLabel: "Sonolento", Icon: Moon },
  { value: "agitado", shortLabel: "Agitado", Icon: Zap },
  { value: "choroso", shortLabel: "Choroso", Icon: Frown },
  { value: "outro", shortLabel: "Outro", Icon: CircleEllipsis },
];

interface HealthNoteFormSectionProps {
  temperature: string;
  mood: BabyMood | "";
  symptomsText: string;
  onTemperatureChange: (val: string) => void;
  onMoodChange: (val: BabyMood | "") => void;
  onSymptomsTextChange: (val: string) => void;
}

/**
 * Tela 14 — Saúde / Observações (Colorido Premium).
 * Registro informativo com aviso explícito de que não substitui orientação profissional.
 */
export function HealthNoteFormSection({
  temperature,
  mood,
  symptomsText,
  onTemperatureChange,
  onMoodChange,
  onSymptomsTextChange,
}: HealthNoteFormSectionProps) {
  const currentSymptoms = symptomsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  function toggleSymptomChip(chip: string) {
    const exists = currentSymptoms.some(
      (s) => s.toLowerCase() === chip.toLowerCase(),
    );
    const next = exists
      ? currentSymptoms.filter((s) => s.toLowerCase() !== chip.toLowerCase())
      : [...currentSymptoms, chip];
    onSymptomsTextChange(next.join(", "));
  }

  return (
    <div className="space-y-4">
      {/* Aviso obrigatório não-médico */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-3 text-xs leading-relaxed text-[#0C4A6E]">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]"
        />
        <p>
          <strong>Registro informativo:</strong> usado apenas para
          acompanhamento da família. O BabyCare não realiza diagnóstico nem
          substitui orientação profissional.
        </p>
      </div>

      {/* Temperatura (°C) com atalhos rápidos */}
      <div className="rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
        <label
          htmlFor="health-temp-input"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#172554]"
        >
          <Thermometer
            aria-hidden="true"
            className="h-4 w-4 text-[#0284C7]"
          />
          <span>Temperatura (°C, opcional)</span>
        </label>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            id="health-temp-input"
            type="text"
            inputMode="decimal"
            value={temperature}
            onChange={(e) => onTemperatureChange(e.target.value)}
            placeholder="Ex.: 36,6"
            className={`max-w-[140px] ${FORM_INPUT_CLASS}`}
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TEMPS.map((val) => {
              const active = temperature === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onTemperatureChange(active ? "" : val)}
                  className={`min-h-9 cursor-pointer rounded-full border px-2.5 text-xs font-bold tabular-nums transition ${
                    active
                      ? "border-[#0284C7] bg-[#0284C7] text-white"
                      : "border-[#BAE6FD] bg-white text-[#0369A1] hover:bg-[#E0F2FE]"
                  }`}
                >
                  {val}°
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Humor / comportamento em cards visuais */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#172554]">
            Humor / comportamento (opcional)
          </span>
          {mood && (
            <span className="text-[11px] font-semibold text-[#0284C7]">
              {BABY_MOOD_LABELS_PT_BR[mood]}
            </span>
          )}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {MOOD_CARDS.map((card) => {
            const active = mood === card.value;
            const Icon = card.Icon;
            return (
              <button
                key={card.value}
                type="button"
                aria-pressed={active}
                onClick={() => onMoodChange(active ? "" : card.value)}
                className={`flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xs font-extrabold transition ${
                  active
                    ? "border-[#0284C7] bg-[#E0F2FE] text-[#0C4A6E] ring-2 ring-[#38BDF8]/30"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#BAE6FD] hover:text-[#172554]"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-4 w-4 ${active ? "text-[#0284C7]" : "text-[#94A3B8]"}`}
                />
                <span className="text-[11px]">{card.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sintomas observados com chips selecionáveis + campo livre */}
      <div>
        <label
          htmlFor="health-symptoms-input"
          className="block text-xs font-bold text-[#172554]"
        >
          Sintomas observados (opcional)
        </label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {COMMON_SYMPTOMS.map((chip) => {
            const active = currentSymptoms.some(
              (s) => s.toLowerCase() === chip.toLowerCase(),
            );
            return (
              <button
                key={chip}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSymptomChip(chip)}
                className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold transition ${
                  active
                    ? "border-[#0284C7] bg-[#0284C7] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#BAE6FD] hover:text-[#172554]"
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
        <input
          id="health-symptoms-input"
          type="text"
          value={symptomsText}
          onChange={(e) => onSymptomsTextChange(e.target.value)}
          placeholder="Ou digite separados por vírgula..."
          className={`mt-2 ${FORM_INPUT_CLASS}`}
        />
      </div>
    </div>
  );
}
