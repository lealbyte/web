"use client";

import { AlertCircle, CheckCircle2, Heart, Smile, User, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signUpSchema } from "@babycare/validation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";
import { getSafeInternalRedirect } from "@/lib/redirect";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { FORM_INPUT_CLASS, FormField } from "@/components/ui";

interface SignUpFormProps {
  nextPath?: string;
}

const ROLE_HINTS = [
  { id: "Mãe", label: "Mãe", icon: Heart, tint: "border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48]" },
  { id: "Pai", label: "Pai", icon: User, tint: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0284C7]" },
  { id: "Babá", label: "Babá", icon: Users, tint: "border-[#FEF08A] bg-[#FEFCE8] text-[#A16207]" },
  { id: "Outro", label: "Outro", icon: Smile, tint: "border-[#DDD6FE] bg-[#F3EEFF] text-[#7C3AED]" },
] as const;

export function SignUpForm({ nextPath }: SignUpFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [relationshipHint, setRelationshipHint] = useState<string>("Mãe");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const safeNext = getSafeInternalRedirect(nextPath, "/app");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!acceptedTerms) {
      setError(
        "Confirme o aceite da privacidade e do uso informativo antes de criar sua conta.",
      );
      return;
    }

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
            relationship_hint: relationshipHint,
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
      <GoogleAuthButton nextPath={safeNext} label="Continuar com Google" />

      <div className="relative flex items-center py-1" aria-hidden="true">
        <div className="flex-grow border-t border-[#E2E8F0]" />
        <span className="mx-3 text-xs font-medium text-[#64748B]">
          ou crie com e-mail e senha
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

        {successMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-emerald-900"
          >
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
            />
            <span>{successMessage}</span>
          </div>
        )}

        <FormField id="fullName" label="Seu nome completo" required>
          <input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ex.: Ana Silva"
            className={FORM_INPUT_CLASS}
          />
        </FormField>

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

        {/* Seletor visual de vínculo (Tela 02 — Colorido Premium) */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-[#172554]">
            Você é:
          </span>
          <div className="grid grid-cols-4 gap-2">
            {ROLE_HINTS.map((role) => {
              const Icon = role.icon;
              const selected = relationshipHint === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRelationshipHint(role.id)}
                  className={`flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-xs font-bold transition ${
                    selected
                      ? "border-[#7C3AED] bg-[#F3EEFF] text-[#7C3AED] ring-2 ring-[#7C3AED]/20"
                      : `${role.tint} opacity-80 hover:opacity-100`
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  <span>{role.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <FormField
          id="password"
          label="Senha"
          required
          helperText="Mínimo de 8 caracteres."
        >
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Crie uma senha segura"
            className={FORM_INPUT_CLASS}
          />
        </FormField>

        <FormField id="confirmPassword" label="Confirmar senha" required>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repita a senha"
            className={FORM_INPUT_CLASS}
          />
        </FormField>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#475569]">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#7C3AED]"
          />
          <span>
            Concordo com o uso privado dos registros conforme a LGPD e estou
            ciente de que o BabyCare não faz diagnósticos nem prescrições
            médicas.
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="min-h-12 w-full cursor-pointer rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Criando conta..." : "Criar conta"}
        </button>

        <p className="pt-2 text-center text-sm text-[#64748B]">
          Já tem conta?{" "}
          <Link
            href={
              nextPath
                ? `/entrar?next=${encodeURIComponent(safeNext)}`
                : "/entrar"
            }
            className="font-bold text-[#7C3AED] hover:underline"
          >
            Entrar
          </Link>
        </p>
      </form>
    </div>
  );
}
