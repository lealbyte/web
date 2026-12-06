import { describe, expect, it } from "vitest";
import { translateAuthError } from "./errors";

describe("translateAuthError", () => {
  it("traduz erros comuns do Supabase e RLS para português claro", () => {
    expect(translateAuthError("Invalid login credentials")).toContain(
      "E-mail ou senha incorretos",
    );
    expect(translateAuthError("Email not confirmed")).toContain(
      "não foi confirmado",
    );
    expect(
      translateAuthError("new row violates row-level security policy"),
    ).toContain("não tem permissão");
  });
});
