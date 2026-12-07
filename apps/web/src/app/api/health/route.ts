import { NextResponse } from "next/server";
import { getSupabaseConfigStatus } from "@babycare/supabase-client";

export const dynamic = "force-dynamic";

export function GET() {
  const supabase = getSupabaseConfigStatus({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  return NextResponse.json({
    status: "ok",
    phase: "phase-4b-notifications-handoff",
    supabaseConfigured: supabase.configured,
    timestampUtc: new Date().toISOString(),
  });
}
