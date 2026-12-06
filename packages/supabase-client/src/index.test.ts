import { describe, expect, it } from "vitest";
import { getSupabaseConfigStatus } from "./index";

describe("@babycare/supabase-client", () => {
  it("informa variáveis ausentes sem vazar valores", () => {
    const status = getSupabaseConfigStatus({});
    expect(status.configured).toBe(false);
    expect(status.missingVars).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ]);
  });

  it("valida formato quando ambas as variáveis públicas são fornecidas", () => {
    const invalid = getSupabaseConfigStatus({
      url: "not-a-url",
      anonKey: "curta",
    });
    expect(invalid.configured).toBe(false);

    const valid = getSupabaseConfigStatus({
      url: "https://example-project.supabase.co",
      anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder-public-key",
    });
    expect(valid.configured).toBe(true);
    expect(valid.missingVars).toEqual([]);
  });
});
