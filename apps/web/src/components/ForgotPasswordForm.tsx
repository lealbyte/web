"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { forgotPasswordSchema } from "@babycare/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Informe um e-mail válido.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/redefinir-senha`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        { redirectTo },
      );

      if (resetError) {
        setError(translateAuthError(resetError.message));
        return;
      }

      setSent(true);
    } catch {
      setError("Não foi possível enviar o e-mail de recuperação agora.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {sent && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
        >
          Se este e-mail estiver cadastrado, enviamos um link seguro para você
          definir uma nova senha. Verifique sua caixa de entrada e spam.
        </div>
      )}

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-[#1f2933]"
        >
          E-mail cadastrado
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="voce@exemplo.com"
          className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d] focus:ring-2 focus:ring-[#2e6f6d]/20"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full cursor-pointer rounded-xl bg-[#2e6f6d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Enviando..." : "Enviar link de recuperação"}
      </button>

      <p className="pt-2 text-center text-sm text-[#52606d]">
        <Link
          href="/entrar"
          className="font-semibold text-[#2e6f6d] hover:underline"
        >
          Voltar para entrar
        </Link>
      </p>
    </form>
  );
}
