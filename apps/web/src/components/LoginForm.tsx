"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signInSchema } from "@babycare/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";
import { getSafeInternalRedirect } from "@/lib/redirect";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";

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
      <GoogleAuthButton nextPath={safeNext} label="Entrar com Google" />

      <div className="relative flex items-center py-1" aria-hidden="true">
        <div className="flex-grow border-t border-[#e5e0d8]" />
        <span className="mx-3 text-xs font-medium text-[#52606d]">
          ou com e-mail e senha
        </span>
        <div className="flex-grow border-t border-[#e5e0d8]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-[#1f2933]"
        >
          E-mail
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

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-[#1f2933]"
          >
            Senha
          </label>
          <Link
            href="/recuperar-senha"
            className="text-xs font-medium text-[#2e6f6d] hover:underline"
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
          className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d] focus:ring-2 focus:ring-[#2e6f6d]/20"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full cursor-pointer rounded-xl bg-[#2e6f6d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Entrando..." : "Entrar"}
      </button>

      <p className="pt-2 text-center text-sm text-[#52606d]">
        Ainda não tem conta?{" "}
        <Link
          href={
            nextPath
              ? `/cadastro?next=${encodeURIComponent(safeNext)}`
              : "/cadastro"
          }
          className="font-semibold text-[#2e6f6d] hover:underline"
        >
          Criar conta
        </Link>
      </p>
      </form>
    </div>
  );
}
