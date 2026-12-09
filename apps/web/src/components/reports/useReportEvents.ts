"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  DiaperDetailView,
  EventType,
  FeedingDetailView,
  HealthNoteDetailView,
  MedicationDetailView,
  SleepDetailView,
  TimelineEventRecord,
} from "@babycare/types";
import {
  computePreviousEquivalentPeriod,
  localDateTimeToUtcIso,
  shiftIsoDate,
} from "@babycare/domain";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface UseReportEventsParams {
  familyId: string;
  babyId: string;
  startDate: string;
  endDate: string;
  comparePrevious: boolean;
  timeZone: string;
  validRange: boolean;
  memberRelationships: ReadonlyMap<string, string | null>;
  refreshSignal?: number;
}

interface UseReportEventsResult {
  events: TimelineEventRecord[];
  loading: boolean;
  error: string | null;
  truncated: boolean;
  refetch: () => void;
}

const PAGE_SIZE = 1000;
const MAX_ROWS = 5000;

function firstOrNull<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Busca registros reais de `baby_events` no Supabase para o intervalo filtrado do relatório,
 * respeitando RLS por família/bebê, com margem de 24h antes do início para sessões de sono
 * que atravessam a meia-noite e janela estendida quando a comparação de período está ativa.
 */
export function useReportEvents({
  familyId,
  babyId,
  startDate,
  endDate,
  comparePrevious,
  timeZone,
  validRange,
  memberRelationships,
  refreshSignal = 0,
}: UseReportEventsParams): UseReportEventsResult {
  const [events, setEvents] = useState<TimelineEventRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refetch = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!validRange || !familyId || !babyId) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setTruncated(false);

      try {
        const previousRange = comparePrevious
          ? computePreviousEquivalentPeriod(startDate, endDate)
          : null;
        const effectiveStartDate = previousRange
          ? previousRange.startDate
          : startDate;

        // Margem de 1 dia antes para capturar sessões de sono iniciadas no dia anterior que cruzam a meia-noite
        const queryStartDate = shiftIsoDate(effectiveStartDate, -1);
        const queryStartUtc = localDateTimeToUtcIso(
          `${queryStartDate}T00:00:00`,
          timeZone,
        );
        const queryEndUtc = localDateTimeToUtcIso(
          `${endDate}T23:59:59`,
          timeZone,
        );

        const supabase = createBrowserSupabaseClient();
        const accumulated: TimelineEventRecord[] = [];
        let from = 0;
        let hitLimit = false;

        while (from < MAX_ROWS) {
          const to = from + PAGE_SIZE - 1;
          const { data, error: queryError } = await supabase
            .from("baby_events")
            .select(
              "id, family_id, baby_id, event_type, occurred_at, ended_at, created_at, updated_at, created_by, updated_by, subtype, notes, author:profiles!baby_events_created_by_fkey(id, full_name), editor:profiles!baby_events_updated_by_fkey(id, full_name), sleep:sleep_sessions(started_at, ended_at, sleep_type, location, duration_seconds), feeding:feeding_details(feeding_type, amount, unit, breast_side, left_duration_sec, right_duration_sec, acceptance, food_description), diaper:diaper_details(diaper_kind, consistency, color, rash_observed), medication:medication_details(medication_name, dose_value, dose_unit, scheduled_at, administered_at, guidance_note), health:health_note_details(temperature_celsius, symptoms, mood)",
            )
            .eq("family_id", familyId)
            .eq("baby_id", babyId)
            .eq("status", "active")
            .gte("occurred_at", queryStartUtc)
            .lte("occurred_at", queryEndUtc)
            .order("occurred_at", { ascending: false })
            .range(from, to);

          if (cancelled) return;

          if (queryError) {
            setError(translateAuthError(queryError.message));
            setLoading(false);
            return;
          }

          const rows = data ?? [];
          for (const row of rows) {
            const author = firstOrNull(row.author);
            const editor = firstOrNull(row.editor);
            const rawSleep = firstOrNull(row.sleep) as SleepDetailView | null;
            const rawFeeding = firstOrNull(
              row.feeding,
            ) as FeedingDetailView | null;
            const rawDiaper = firstOrNull(
              row.diaper,
            ) as DiaperDetailView | null;
            const rawMedication = firstOrNull(
              row.medication,
            ) as MedicationDetailView | null;
            const rawHealth = firstOrNull(
              row.health,
            ) as HealthNoteDetailView | null;

            const sleep: SleepDetailView | null = rawSleep
              ? {
                  ...rawSleep,
                  duration_seconds: toFiniteNumberOrNull(
                    rawSleep.duration_seconds,
                  ),
                }
              : null;

            const feeding: FeedingDetailView | null = rawFeeding
              ? {
                  ...rawFeeding,
                  amount: toFiniteNumberOrNull(rawFeeding.amount),
                  left_duration_sec: toFiniteNumberOrNull(
                    rawFeeding.left_duration_sec,
                  ),
                  right_duration_sec: toFiniteNumberOrNull(
                    rawFeeding.right_duration_sec,
                  ),
                }
              : null;

            const medication: MedicationDetailView | null = rawMedication
              ? {
                  ...rawMedication,
                  dose_value: toFiniteNumberOrNull(rawMedication.dose_value),
                }
              : null;

            const health: HealthNoteDetailView | null = rawHealth
              ? {
                  ...rawHealth,
                  temperature_celsius: toFiniteNumberOrNull(
                    rawHealth.temperature_celsius,
                  ),
                }
              : null;

            const createdBy = row.created_by as string;
            const updatedBy = (row.updated_by as string | null) ?? null;
            accumulated.push({
              id: row.id as string,
              family_id: row.family_id as string,
              baby_id: row.baby_id as string,
              event_type: row.event_type as EventType,
              occurred_at: row.occurred_at as string,
              ended_at: (sleep?.ended_at ?? row.ended_at ?? null) as
                | string
                | null,
              created_at: row.created_at as string,
              updated_at: (row.updated_at as string | undefined) ?? undefined,
              created_by: createdBy,
              updated_by: updatedBy,
              author_name: String(author?.full_name || "Responsável"),
              author_relationship: memberRelationships.get(createdBy) ?? null,
              editor_name: updatedBy
                ? String(editor?.full_name || "Responsável")
                : null,
              editor_relationship: updatedBy
                ? (memberRelationships.get(updatedBy) ?? null)
                : null,
              subtype: (row.subtype as string | null) ?? null,
              notes: (row.notes as string | null) ?? null,
              sleep,
              feeding,
              diaper: rawDiaper,
              medication,
              health,
              photos: [],
            });
          }

          if (rows.length < PAGE_SIZE) {
            break;
          }
          from += PAGE_SIZE;
          if (from >= MAX_ROWS) {
            hitLimit = true;
          }
        }

        if (!cancelled) {
          setEvents(accumulated);
          setTruncated(hitLimit);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar os dados do relatório.",
          );
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    familyId,
    babyId,
    startDate,
    endDate,
    comparePrevious,
    timeZone,
    validRange,
    memberRelationships,
    reloadNonce,
    refreshSignal,
  ]);

  return { events, loading, error, truncated, refetch };
}
