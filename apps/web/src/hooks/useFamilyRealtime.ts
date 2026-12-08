"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export type RealtimeStatus = "connecting" | "live" | "offline";

/**
 * Assina alterações em tempo real (Supabase Realtime) da família ativa.
 * Quando outro responsável ou a babá registra um evento ou foto, atualiza a tela
 * automaticamente sem precisar recarregar.
 */
export function useFamilyRealtime(
  familyId: string | null,
  userId?: string | null,
  onRemoteUpdate?: () => void,
): RealtimeStatus {
  const router = useRouter();
  const [status, setStatus] = useState<RealtimeStatus>(
    familyId ? "connecting" : "offline",
  );
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(onRemoteUpdate);
  callbackRef.current = onRemoteUpdate;

  useEffect(() => {
    if (!familyId) {
      setStatus("offline");
      return;
    }

    setStatus("connecting");
    const supabase = createBrowserSupabaseClient();

    const triggerRefresh = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        router.refresh();
        callbackRef.current?.();
      }, 350);
    };

    let channel = supabase
      .channel(`babycare-family-${familyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "baby_events",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "event_photos",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "babies",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "baby_appointments",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "baby_vaccines",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "baby_growth_measurements",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "doctors",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "baby_birth_details",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "baby_vaccine_attachments",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "vaccination_reminder_preferences",
          filter: `family_id=eq.${familyId}`,
        },
        triggerRefresh,
      );

    if (userId) {
      channel = channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_user_id=eq.${userId}`,
        },
        triggerRefresh,
      );
    }

    channel.subscribe((channelStatus) => {
      if (channelStatus === "SUBSCRIBED") {
        setStatus("live");
      } else if (
        channelStatus === "CHANNEL_ERROR" ||
        channelStatus === "TIMED_OUT" ||
        channelStatus === "CLOSED"
      ) {
        setStatus("offline");
      }
    });

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      void supabase.removeChannel(channel);
    };
  }, [familyId, userId, router]);

  return status;
}
