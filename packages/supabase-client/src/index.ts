import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SupabaseConfigStatus } from "@babycare/types";
import { publicSupabaseEnvSchema } from "@babycare/validation";

export interface PublicSupabaseEnv {
  url?: string;
  anonKey?: string;
}

/**
 * Verifica se as variáveis públicas mínimas do Supabase estão presentes e válidas,
 * sem jamais retornar ou logar os valores reais das chaves.
 */
export function getSupabaseConfigStatus(
  env: PublicSupabaseEnv,
): SupabaseConfigStatus {
  const missingVars: string[] = [];

  if (!env.url?.trim()) {
    missingVars.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!env.anonKey?.trim()) {
    missingVars.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  if (missingVars.length > 0) {
    return { configured: false, missingVars };
  }

  const parsed = publicSupabaseEnvSchema.safeParse({
    url: env.url,
    anonKey: env.anonKey,
  });

  return {
    configured: parsed.success,
    missingVars: parsed.success
      ? []
      : ["NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (formato inválido)"],
  };
}

/**
 * Cria cliente Supabase seguro para uso com chave pública (`anonKey`) e RLS obrigatória.
 * Nunca utiliza `service_role`.
 */
export function createPublicSupabaseClient(
  env: PublicSupabaseEnv,
): SupabaseClient {
  const parsed = publicSupabaseEnvSchema.parse({
    url: env.url,
    anonKey: env.anonKey,
  });

  return createClient(parsed.url, parsed.anonKey, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

/**
 * Cria cliente Supabase efêmero (sem persistência de sessão) para testes automatizados multiusuário.
 */
export function createEphemeralSupabaseClient(
  env: PublicSupabaseEnv,
): SupabaseClient {
  const parsed = publicSupabaseEnvSchema.parse({
    url: env.url,
    anonKey: env.anonKey,
  });

  return createClient(parsed.url, parsed.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
