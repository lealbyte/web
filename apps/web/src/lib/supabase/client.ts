import { createBrowserClient } from "@supabase/ssr";
import { publicSupabaseEnvSchema } from "@babycare/validation";

export function createBrowserSupabaseClient() {
  const parsed = publicSupabaseEnvSchema.parse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  return createBrowserClient(parsed.url, parsed.anonKey);
}
