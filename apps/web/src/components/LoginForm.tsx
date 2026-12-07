"use client";

import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signInSchema } from "@babycare/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";
import { getSafeInternalRedirect } from "@/lib/redirect";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { FORM_INPUT_CLASS, FormField } from "@/components/ui";

interface LoginFormProps {
  nextPath?: string;
  initialError?: string;
}

export function LoginForm({ nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [loading, setLoading] = useState(false);

  const safeNext = getSafeInternalRedirect(nextPath, "/app");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Verifique os campos.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (authError) {
        setError(translateAuthError(authError.message));
        return;
      }

      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Erro inesperado ao tentar entrar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <GoogleAuthButton nextPath={safeNext} label="Continuar com Google" />

      <div className="relative flex items-center py-1" aria-hidden="true">
        <div className="flex-grow border-t border-[#E2E8F0]" />
        <span className="mx-3 text-xs font-medium text-[#64748B]">
          ou entrar com e-mail
        </span>
        <div className="flex-grow border-t border-[#E2E8F0]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-200 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-red-900"
          >
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        <FormField id="email" label="E-mail" required>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com"
            className={FORM_INPUT_CLASS}
          />
        </FormField>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-[#172554]"
            >
              Senha
              <span aria-hidden="true" className="ml-0.5 text-[#FB7185]">
                *
              </span>
            </label>
            <Link
              href="/recuperar-senha"
              className="text-xs font-bold text-[#7C3AED] hover:underline"
            >
              Esqueci minha senha
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
            className={FORM_INPUT_CLASS}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="min-h-12 w-full cursor-pointer rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Entrando..." : "Entrar"}
        </button>

        <p className="pt-2 text-center text-sm text-[#64748B]">
          Ainda não tem conta?{" "}
          <Link
            href={
              nextPath
                ? `/cadastro?next=${encodeURIComponent(safeNext)}`
                : "/cadastro"
            }
            className="font-bold text-[#7C3AED] hover:underline"
          >
            Criar conta
          </Link>
        </p>
      </form>
    </div>
  );
}
