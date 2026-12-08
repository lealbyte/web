"use client";

import { Bell, BellOff, Check, Info, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { VaccinationReminderPreferencesRecord } from "@babycare/types";
import { vaccinationReminderPreferencesSchema } from "@babycare/validation";
import {
  formatIsoDateBR,
  type EvaluatedVaccinationPlan,
} from "@babycare/domain";
import { FORM_INPUT_CLASS } from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface VaccineReminderSettingsProps {
  familyId: string;
  babyId: string;
  babyName: string;
  userId: string;
  isAdmin: boolean;
  preferences: VaccinationReminderPreferencesRecord | null;
  plan: EvaluatedVaccinationPlan;
  onClose: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

const PRESET_DAYS = [3, 7, 15, 30] as const;

export function VaccineReminderSettings({
  familyId,
  babyId,
  babyName,
  userId,
  isAdmin,
  preferences,
  plan,
  onClose,
  onFeedback,
}: VaccineReminderSettingsProps) {
  const router = useRouter();

  // Regra de privacidade: por padrão, apenas pais/administradores iniciam com lembretes ligados.
  const [notifyBeforeWindow, setNotifyBeforeWindow] = useState<boolean>(
    preferences ? preferences.notify_before_window : isAdmin,
  );
  const [daysBeforeWindow, setDaysBeforeWindow] = useState<number>(
    preferences?.days_before_window ?? 7,
  );
  const [notifyOnWindowStart, setNotifyOnWindowStart] = useState<boolean>(
    preferences ? preferences.notify_on_window_start : isAdmin,
  );
  const [notifyOverdueReview, setNotifyOverdueReview] = useState<boolean>(
    preferences ? preferences.notify_overdue_review : isAdmin,
  );
  const [periodicSummaryEnabled, setPeriodicSummaryEnabled] = useState<boolean>(
    preferences?.periodic_summary_enabled ?? false,
  );
  const [saving, setSaving] = useState(false);

  const anyEnabled =
    notifyBeforeWindow ||
    notifyOnWindowStart ||
    notifyOverdueReview ||
    periodicSummaryEnabled;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = vaccinationReminderPreferencesSchema.safeParse({
      familyId,
      babyId,
      notifyBeforeWindow,
      daysBeforeWindow: Number(daysBeforeWindow),
      notifyOnWindowStart,
      notifyOverdueReview,
      periodicSummaryEnabled,
    });

    if (!parsed.success) {
      onFeedback(
        "error",
        parsed.error.issues[0]?.message ??
          "Verifique as preferências de lembretes.",
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("vaccination_reminder_preferences")
        .upsert(
          {
            family_id: parsed.data.familyId,
            baby_id: parsed.data.babyId,
            user_id: userId,
            notify_before_window: parsed.data.notifyBeforeWindow,
            days_before_window: parsed.data.daysBeforeWindow,
            notify_on_window_start: parsed.data.notifyOnWindowStart,
            notify_overdue_review: parsed.data.notifyOverdueReview,
            periodic_summary_enabled: parsed.data.periodicSummaryEnabled,
          },
          { onConflict: "family_id,baby_id,user_id" },
        );

      if (error) {
        onFeedback("error", translateAuthError(error.message));
        return;
      }

      onFeedback(
        "success",
        `Preferências de lembretes de vacinação de ${babyName} salvas com sucesso.`,
      );
      router.refresh();
      onClose();
    } catch {
      onFeedback(
        "error",
        "Erro inesperado ao salvar as preferências de lembretes.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="space-y-4 rounded-[24px] border border-[#DDD6FE] bg-white p-5 shadow-[0_8px_24px_-6px_rgba(124,58,237,0.12)] sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]"
          >
            {anyEnabled ? (
              <Bell className="h-5 w-5" />
            ) : (
              <BellOff className="h-5 w-5" />
            )}
          </span>
          <div>
            <h3 className="text-base font-extrabold text-[#172554]">
              Lembretes de vacinação · {babyName}
            </h3>
            <p className="text-xs text-[#64748B]">
              Configuração individual por responsável e por criança (protegida
              por RLS).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar lembretes de vacinação"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172554]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#FAF8FF]/60 p-4">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#172554]">
          <input
            type="checkbox"
            checked={notifyBeforeWindow}
            onChange={(e) => setNotifyBeforeWindow(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7C3AED] focus:ring-[#7C3AED]"
          />
          <span>
            Avisar antes da data prevista de cada vacina
            <span className="mt-0.5 block font-normal text-[#64748B]">
              Ajuda os pais a planejarem ida à UBS ou clínica privada com calma.
            </span>
          </span>
        </label>

        {notifyBeforeWindow && (
          <div className="ml-6 space-y-2 rounded-xl border border-[#DDD6FE] bg-white p-3">
            <label
              htmlFor="vaccineDaysBefore"
              className="block text-xs font-extrabold text-[#172554]"
            >
              Antecedência do aviso (1 a 30 dias)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDaysBeforeWindow(d)}
                  className={`min-h-9 cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                    daysBeforeWindow === d
                      ? "border-[#7C3AED] bg-[#7C3AED] text-white"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#A78BFA]"
                  }`}
                >
                  {d} dias
                </button>
              ))}
              <input
                id="vaccineDaysBefore"
                type="number"
                min={1}
                max={30}
                value={daysBeforeWindow}
                onChange={(e) =>
                  setDaysBeforeWindow(
                    Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                  )
                }
                className={`${FORM_INPUT_CLASS} w-24`}
              />
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#172554]">
          <input
            type="checkbox"
            checked={notifyOnWindowStart}
            onChange={(e) => setNotifyOnWindowStart(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7C3AED] focus:ring-[#7C3AED]"
          />
          <span>
            Avisar quando a vacina entrar no período recomendado
            <span className="mt-0.5 block font-normal text-[#64748B]">
              Sinaliza o início da faixa etária conforme o calendário{" "}
              {plan.metadata.shortName}.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#172554]">
          <input
            type="checkbox"
            checked={notifyOverdueReview}
            onChange={(e) => setNotifyOverdueReview(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7C3AED] focus:ring-[#7C3AED]"
          />
          <span>
            Avisar quando uma data recomendada passar (para conferência)
            <span className="mt-0.5 block font-normal text-[#64748B]">
              Lembrete informativo para conferir a caderneta ou conversar com o
              pediatra — nunca substitui avaliação clínica.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#172554]">
          <input
            type="checkbox"
            checked={periodicSummaryEnabled}
            onChange={(e) => setPeriodicSummaryEnabled(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#7C3AED] focus:ring-[#7C3AED]"
          />
          <span>
            Receber resumo periódico da caderneta vacinal
            <span className="mt-0.5 block font-normal text-[#64748B]">
              Consolida próximas doses e comprovantes pendentes de anexo.
            </span>
          </span>
        </label>
      </div>

      {/* Prévia informativa da próxima dose */}
      {plan.nextExpectedSlot && plan.nextExpectedSlot.recommendedDateIso && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#475569]">
          <strong className="text-[#172554]">Próximo marco monitorado:</strong>{" "}
          {plan.nextExpectedSlot.catalogItem?.displayName ??
            plan.nextExpectedSlot.rule.vaccineCode}{" "}
          ({plan.nextExpectedSlot.rule.doseDisplayLabel}) — faixa{" "}
          <strong>{plan.nextExpectedSlot.rule.phaseLabel}</strong>, prevista
          para{" "}
          <strong className="tabular-nums">
            {formatIsoDateBR(plan.nextExpectedSlot.recommendedDateIso)}
          </strong>
          .
        </div>
      )}

      <p className="flex items-start gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]" />
        <span>
          Por privacidade, babás e cuidadores sem permissão de saúde não acessam
          vacinas nem recebem lembretes vacinais. Suas preferências ficam salvas
          na sua conta para alertas no app e sincronização futura com o app
          móvel.
        </span>
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-10 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] disabled:opacity-60"
        >
          <Check className="h-4 w-4" />
          <span>{saving ? "Salvando..." : "Salvar lembretes"}</span>
        </button>
      </div>
    </form>
  );
}
