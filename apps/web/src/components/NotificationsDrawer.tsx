"use client";

import { Bell, CheckCheck, ShieldCheck, Sliders, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  DEFAULT_ENABLED_NOTIFICATION_CATEGORIES,
  type EventType,
  type NotificationPreferencesRecord,
  type NotificationRecord,
} from "@babycare/types";
import { updateNotificationPreferencesSchema } from "@babycare/validation";
import { formatDateTimeBR } from "@babycare/domain";
import { CATEGORY_TOKENS, ORDERED_CATEGORY_TYPES } from "@/design-system/tokens";
import { CategoryIcon } from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface NotificationsDrawerProps {
  familyId: string;
  familyName: string;
  userId: string;
  isAdmin: boolean;
  timeZone: string;
  notifications: NotificationRecord[];
  preferences: NotificationPreferencesRecord | null;
  onClose: () => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function formatHour(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

/**
 * Tela 25 — Notificações (Colorido Premium).
 * Lista de alertas com estado lida/não lida, preferências por categoria,
 * resumo diário configurável, horário de silêncio e proteção de tela bloqueada (LGPD).
 */
export function NotificationsDrawer({
  familyId,
  familyName,
  userId,
  isAdmin,
  timeZone,
  notifications,
  preferences,
  onClose,
  onFeedback,
}: NotificationsDrawerProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"alerts" | "prefs">("alerts");
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [enabledCategories, setEnabledCategories] = useState<EventType[]>(
    preferences?.enabled_categories ?? [
      ...DEFAULT_ENABLED_NOTIFICATION_CATEGORIES,
    ],
  );
  const [hideSensitivePreview, setHideSensitivePreview] = useState<boolean>(
    preferences?.hide_sensitive_preview ?? true,
  );
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState<boolean>(
    preferences?.daily_summary_enabled ?? true,
  );
  const [dailySummaryHour, setDailySummaryHour] = useState<number>(
    preferences?.daily_summary_hour ?? 20,
  );
  const [quietHoursEnabled, setQuietHoursEnabled] = useState<boolean>(
    preferences?.quiet_hours_enabled ?? false,
  );
  const [quietStartHour, setQuietStartHour] = useState<number>(
    preferences?.quiet_start_hour ?? 22,
  );
  const [quietEndHour, setQuietEndHour] = useState<number>(
    preferences?.quiet_end_hour ?? 7,
  );
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => n.read_at === null).length;

  function toggleCategory(cat: EventType) {
    setEnabledCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  }

  async function handleMarkRead(notificationId: string) {
    setBusyId(notificationId);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", notificationId);
      if (error) {
        setLocalError(translateAuthError(error.message));
        return;
      }
      router.refresh();
    } catch {
      setLocalError("Não foi possível atualizar a notificação.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.rpc("mark_all_notifications_read", {
        p_family_id: familyId,
      });
      if (error) {
        setLocalError(translateAuthError(error.message));
        return;
      }
      const msg = "Todas as notificações foram marcadas como lidas.";
      setLocalSuccess(msg);
      onFeedback("success", msg);
      router.refresh();
    } catch {
      setLocalError("Erro inesperado ao marcar notificações como lidas.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleSavePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);

    const parsed = updateNotificationPreferencesSchema.safeParse({
      familyId,
      enabledCategories,
      dailySummaryEnabled,
      dailySummaryHour,
      hideSensitivePreview,
      quietHoursEnabled,
      quietStartHour,
      quietEndHour,
    });
    if (!parsed.success) {
      setLocalError(
        parsed.error.issues[0]?.message ?? "Verifique as preferências.",
      );
      return;
    }

    setSavingPrefs(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.from("notification_preferences").upsert(
        {
          family_id: parsed.data.familyId,
          user_id: userId,
          enabled_categories: parsed.data.enabledCategories,
          daily_summary_enabled: parsed.data.dailySummaryEnabled,
          daily_summary_hour: parsed.data.dailySummaryHour,
          hide_sensitive_preview: parsed.data.hideSensitivePreview,
          quiet_hours_enabled: parsed.data.quietHoursEnabled,
          quiet_start_hour: parsed.data.quietStartHour,
          quiet_end_hour: parsed.data.quietEndHour,
        },
        { onConflict: "family_id,user_id" },
      );

      if (error) {
        setLocalError(translateAuthError(error.message));
        return;
      }

      const msg = "Preferências de notificação salvas com sucesso.";
      setLocalSuccess(msg);
      onFeedback("success", msg);
      router.refresh();
    } catch {
      setLocalError("Erro inesperado ao salvar preferências.");
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Central de notificações"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172554]/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[#E2E8F0] bg-white shadow-2xl sm:rounded-[28px]"
      >
        {/* Cabeçalho Colorido Premium */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3EEFF] text-[#7C3AED]">
              <Bell aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold text-[#172554]">
                Notificações · {familyName}
              </h2>
              <p className="truncate text-xs text-[#64748B]">
                {isAdmin
                  ? "Alertas dos registros da rotina em tempo real."
                  : "Personalize alertas dos bebês autorizados."}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar notificações"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172554]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {/* Abas Alertas | Preferências */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#FAF8FF] px-5 py-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("alerts")}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold transition ${
                tab === "alerts"
                  ? "bg-[#7C3AED] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172554]"
              }`}
            >
              <Bell aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Alertas{unreadCount > 0 ? ` (${unreadCount})` : ""}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("prefs")}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold transition ${
                tab === "prefs"
                  ? "bg-[#7C3AED] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172554]"
              }`}
            >
              <Sliders aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Preferências</span>
            </button>
          </div>

          {tab === "alerts" && unreadCount > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={handleMarkAllRead}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-xs font-extrabold text-[#7C3AED] hover:underline disabled:opacity-60"
            >
              <CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />
              <span>
                {markingAll ? "Marcando..." : "Marcar todas como lidas"}
              </span>
            </button>
          )}
        </div>

        {localError && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
          >
            {localError}
          </div>
        )}

        {localSuccess && (
          <div
            role="status"
            className="mx-5 mt-3 rounded-2xl border border-emerald-200 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-emerald-900"
          >
            {localSuccess}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "alerts" ? (
            notifications.length === 0 ? (
              <div className="rounded-[20px] border border-dashed border-[#C4B5FD] bg-[#FAF8FF] p-6 text-center text-xs text-[#64748B]">
                Nenhuma notificação nesta família ainda. Quando outro
                responsável ou a babá registrar uma atividade, o alerta
                aparecerá aqui automaticamente.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {notifications.map((n) => {
                  const isUnread = n.read_at === null;
                  return (
                    <li
                      key={n.id}
                      className={`rounded-[20px] border p-3.5 transition ${
                        isUnread
                          ? "border-[#C4B5FD] bg-[#FAF8FF]"
                          : "border-[#E2E8F0] bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {isUnread && (
                              <span
                                aria-label="Não lida"
                                className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#FB7185]"
                              />
                            )}
                            <p className="text-sm font-extrabold text-[#172554]">
                              {n.title}
                            </p>
                          </div>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {n.body}
                          </p>
                          <p className="mt-1.5 text-[11px] font-medium text-[#94A3B8] tabular-nums">
                            {formatDateTimeBR(n.created_at, timeZone)}
                          </p>
                        </div>

                        {isUnread && (
                          <button
                            type="button"
                            disabled={busyId === n.id}
                            onClick={() => handleMarkRead(n.id)}
                            className="min-h-8 shrink-0 cursor-pointer rounded-xl border border-[#DDD6FE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C3AED] hover:bg-[#F3EEFF] disabled:opacity-60"
                          >
                            {busyId === n.id ? "..." : "Lida"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : (
            <form onSubmit={handleSavePreferences} className="space-y-4">
              <div>
                <p className="text-xs font-extrabold text-[#172554]">
                  Quais atividades devem gerar alerta para você?
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ORDERED_CATEGORY_TYPES.map((cat) => {
                    const token = CATEGORY_TOKENS[cat];
                    const checked = enabledCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                          checked
                            ? "border-[#C4B5FD] bg-[#FAF8FF] text-[#172554]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat)}
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        <CategoryIcon
                          type={cat}
                          className={`h-4 w-4 ${token.iconColorClass}`}
                        />
                        <span>{token.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={hideSensitivePreview}
                    onChange={(e) => setHideSensitivePreview(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#7C3AED]"
                  />
                  <span>
                    <strong className="inline-flex items-center gap-1 text-[#172554]">
                      <ShieldCheck
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-[#10B981]"
                      />
                      <span>
                        Ocultar detalhes de saúde e medicamentos nas
                        pré-visualizações (LGPD)
                      </span>
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-[#64748B]">
                      Mostra apenas &quot;Atualização privada&quot; no texto da
                      notificação, protegendo dados sensíveis na tela bloqueada.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border-t border-[#E2E8F0] pt-3">
                  <input
                    type="checkbox"
                    checked={dailySummaryEnabled}
                    onChange={(e) => setDailySummaryEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#7C3AED]"
                  />
                  <span className="flex-1">
                    <strong className="text-[#172554]">
                      Preferência de resumo diário
                    </strong>
                    {dailySummaryEnabled && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <label
                          htmlFor="dailySummaryHour"
                          className="text-[11px] text-[#64748B]"
                        >
                          Horário preferido:
                        </label>
                        <select
                          id="dailySummaryHour"
                          value={dailySummaryHour}
                          onChange={(e) =>
                            setDailySummaryHour(Number(e.target.value))
                          }
                          className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#172554]"
                        >
                          {HOURS.map((h) => (
                            <option key={h} value={h}>
                              {formatHour(h)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border-t border-[#E2E8F0] pt-3">
                  <input
                    type="checkbox"
                    checked={quietHoursEnabled}
                    onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#7C3AED]"
                  />
                  <span className="flex-1">
                    <strong className="text-[#172554]">
                      Ativar horário de silêncio
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-[#64748B]">
                      Não gera novos alertas neste intervalo (fuso {timeZone}).
                    </span>
                    {quietHoursEnabled && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="quietStartHour"
                          className="text-[11px] text-[#64748B]"
                        >
                          De:
                        </label>
                        <select
                          id="quietStartHour"
                          value={quietStartHour}
                          onChange={(e) =>
                            setQuietStartHour(Number(e.target.value))
                          }
                          className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#172554]"
                        >
                          {HOURS.map((h) => (
                            <option key={h} value={h}>
                              {formatHour(h)}
                            </option>
                          ))}
                        </select>
                        <label
                          htmlFor="quietEndHour"
                          className="text-[11px] text-[#64748B]"
                        >
                          Até:
                        </label>
                        <select
                          id="quietEndHour"
                          value={quietEndHour}
                          onChange={(e) =>
                            setQuietEndHour(Number(e.target.value))
                          }
                          className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#172554]"
                        >
                          {HOURS.map((h) => (
                            <option key={h} value={h}>
                              {formatHour(h)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingPrefs}
                className="min-h-12 w-full cursor-pointer rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {savingPrefs ? "Salvando..." : "Salvar preferências"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
