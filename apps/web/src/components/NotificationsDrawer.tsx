"use client";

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
import {
  EVENT_CATEGORY_META,
  ORDERED_EVENT_TYPES,
} from "@/components/categoryMeta";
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[#e9e2d8] px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-[#1c2731]">
              Notificações · {familyName}
            </h2>
            <p className="text-xs text-[#5a6772]">
              {isAdmin
                ? "Alertas dos registros da rotina em tempo real."
                : "Personalize alertas dos bebês autorizados."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar notificações"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#e9e2d8] px-3 py-1.5 text-xs font-bold text-[#5a6772] hover:bg-[#faf7f2]"
          >
            Fechar
          </button>
        </div>

        {/* Abas Alertas | Preferências */}
        <div className="flex items-center justify-between gap-2 border-b border-[#e9e2d8] bg-[#faf7f2] px-5 py-2.5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("alerts")}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-bold transition ${
                tab === "alerts"
                  ? "bg-[#2e6f6d] text-white"
                  : "border border-[#e9e2d8] bg-white text-[#5a6772]"
              }`}
            >
              Alertas{unreadCount > 0 ? ` (${unreadCount})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setTab("prefs")}
              className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-bold transition ${
                tab === "prefs"
                  ? "bg-[#2e6f6d] text-white"
                  : "border border-[#e9e2d8] bg-white text-[#5a6772]"
              }`}
            >
              Preferências
            </button>
          </div>

          {tab === "alerts" && unreadCount > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={handleMarkAllRead}
              className="cursor-pointer text-xs font-bold text-[#2e6f6d] hover:underline disabled:opacity-60"
            >
              {markingAll ? "Marcando..." : "Marcar todas como lidas"}
            </button>
          )}
        </div>

        {localError && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-800"
          >
            {localError}
          </div>
        )}

        {localSuccess && (
          <div
            role="status"
            className="mx-5 mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900"
          >
            {localSuccess}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "alerts" ? (
            notifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#dcd4c8] bg-[#faf7f2] p-6 text-center text-xs text-[#5a6772]">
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
                      className={`rounded-2xl border p-3.5 transition ${
                        isUnread
                          ? "border-[#2e6f6d]/40 bg-[#e6f2f1]/50"
                          : "border-[#e9e2d8] bg-[#faf7f2]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {isUnread && (
                              <span
                                aria-label="Não lida"
                                className="h-2 w-2 shrink-0 rounded-full bg-[#2e6f6d]"
                              />
                            )}
                            <p className="text-sm font-bold text-[#1c2731]">
                              {n.title}
                            </p>
                          </div>
                          <p className="mt-1 text-xs text-[#5a6772]">
                            {n.body}
                          </p>
                          <p className="mt-1.5 text-[11px] text-[#5a6772]">
                            {formatDateTimeBR(n.created_at, timeZone)}
                          </p>
                        </div>

                        {isUnread && (
                          <button
                            type="button"
                            disabled={busyId === n.id}
                            onClick={() => handleMarkRead(n.id)}
                            className="shrink-0 cursor-pointer rounded-lg border border-[#2e6f6d]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2e6f6d] hover:bg-[#e6f2f1] disabled:opacity-60"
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
                <p className="text-xs font-bold text-[#1c2731]">
                  Quais atividades devem gerar alerta para você?
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ORDERED_EVENT_TYPES.map((cat) => {
                    const meta = EVENT_CATEGORY_META[cat];
                    const checked = enabledCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#e9e2d8] bg-[#faf7f2] px-3 py-2 text-xs font-medium text-[#1c2731]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat)}
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        <CategoryIcon
                          type={cat}
                          className={`h-4 w-4 ${meta.badgeTextClass}`}
                        />
                        <span>{meta.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-[#e9e2d8] bg-[#faf7f2] p-3.5 text-xs">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={hideSensitivePreview}
                    onChange={(e) => setHideSensitivePreview(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#2e6f6d]"
                  />
                  <span>
                    <strong className="text-[#1c2731]">
                      Ocultar detalhes de saúde e medicamentos nas
                      pré-visualizações (LGPD)
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-[#5a6772]">
                      Mostra apenas &quot;Atualização privada&quot; no texto da
                      notificação, protegendo dados sensíveis na tela bloqueada.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    checked={dailySummaryEnabled}
                    onChange={(e) => setDailySummaryEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#2e6f6d]"
                  />
                  <span className="flex-1">
                    <strong className="text-[#1c2731]">
                      Preferência de resumo diário
                    </strong>
                    {dailySummaryEnabled && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <label
                          htmlFor="dailySummaryHour"
                          className="text-[11px] text-[#5a6772]"
                        >
                          Horário preferido:
                        </label>
                        <select
                          id="dailySummaryHour"
                          value={dailySummaryHour}
                          onChange={(e) =>
                            setDailySummaryHour(Number(e.target.value))
                          }
                          className="rounded-lg border border-[#dcd4c8] bg-white px-2 py-1 text-xs font-semibold text-[#1c2731]"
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

                <label className="flex cursor-pointer items-start gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    checked={quietHoursEnabled}
                    onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#2e6f6d]"
                  />
                  <span className="flex-1">
                    <strong className="text-[#1c2731]">
                      Ativar horário de silêncio
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-[#5a6772]">
                      Não gera novos alertas neste intervalo (fuso {timeZone}).
                    </span>
                    {quietHoursEnabled && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="quietStartHour"
                          className="text-[11px] text-[#5a6772]"
                        >
                          De:
                        </label>
                        <select
                          id="quietStartHour"
                          value={quietStartHour}
                          onChange={(e) =>
                            setQuietStartHour(Number(e.target.value))
                          }
                          className="rounded-lg border border-[#dcd4c8] bg-white px-2 py-1 text-xs font-semibold text-[#1c2731]"
                        >
                          {HOURS.map((h) => (
                            <option key={h} value={h}>
                              {formatHour(h)}
                            </option>
                          ))}
                        </select>
                        <label
                          htmlFor="quietEndHour"
                          className="text-[11px] text-[#5a6772]"
                        >
                          Até:
                        </label>
                        <select
                          id="quietEndHour"
                          value={quietEndHour}
                          onChange={(e) =>
                            setQuietEndHour(Number(e.target.value))
                          }
                          className="rounded-lg border border-[#dcd4c8] bg-white px-2 py-1 text-xs font-semibold text-[#1c2731]"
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
                className="w-full cursor-pointer rounded-2xl bg-[#2e6f6d] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#235957] disabled:opacity-60"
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
