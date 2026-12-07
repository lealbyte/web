"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signUpSchema } from "@babycare/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";
import { getSafeInternalRedirect } from "@/lib/redirect";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";

interface SignUpFormProps {
  nextPath?: string;
}

export function SignUpForm({ nextPath }: SignUpFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const safeNext = getSafeInternalRedirect(nextPath, "/app");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const parsed = signUpSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Verifique os campos.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

      const { data, error: authError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: callbackUrl,
          data: {
            full_name: parsed.data.fullName,
          },
        },
      });

      if (authError) {
        setError(translateAuthError(authError.message));
        return;
      }

      if (data.session) {
        router.push(safeNext);
        router.refresh();
        return;
      }

      setSuccessMessage(
        "Conta criada! Enviamos um link de confirmação para o seu e-mail. Após confirmar, você poderá acessar sua família.",
      );
    } catch {
      setError("Erro inesperado ao criar conta. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <GoogleAuthButton nextPath={safeNext} label="Cadastrar com Google" />

      <div className="relative flex items-center py-1" aria-hidden="true">
        <div className="flex-grow border-t border-[#e5e0d8]" />
        <span className="mx-3 text-xs font-medium text-[#52606d]">
          ou crie com e-mail e senha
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

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
        >
          {successMessage}
        </div>
      )}

      <div>
        <label
          htmlFor="fullName"
          className="block text-sm font-medium text-[#1f2933]"
        >
          Seu nome completo
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Ex.: Ana Silva"
          className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d] focus:ring-2 focus:ring-[#2e6f6d]/20"
        />
      </div>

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
        <label
          htmlFor="password"
          className="block text-sm font-medium text-[#1f2933]"
        >
          Senha (mínimo de 8 caracteres)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Crie uma senha forte"
          className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d] focus:ring-2 focus:ring-[#2e6f6d]/20"
        />
      </div>

      <div>
        <label
          htmlFor="confirmPassword"
          className="block text-sm font-medium text-[#1f2933]"
        >
          Confirmar senha
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Repita a senha"
          className="mt-1.5 w-full rounded-xl border border-[#d6cfc4] bg-white px-3.5 py-2.5 text-sm text-[#1f2933] outline-none focus:border-[#2e6f6d] focus:ring-2 focus:ring-[#2e6f6d]/20"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full cursor-pointer rounded-xl bg-[#2e6f6d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Criando conta..." : "Criar conta"}
      </button>

      <p className="pt-2 text-center text-sm text-[#52606d]">
        Já tem conta?{" "}
        <Link
          href={
            nextPath
              ? `/entrar?next=${encodeURIComponent(safeNext)}`
              : "/entrar"
          }
          className="font-semibold text-[#2e6f6d] hover:underline"
        >
          Entrar
        </Link>
      </p>
      </form>
    </div>
  );
}
