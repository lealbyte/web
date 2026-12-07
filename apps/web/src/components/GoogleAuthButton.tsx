"use client";

import { AlertCircle } from "lucide-react";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";
import { getSafeInternalRedirect } from "@/lib/redirect";

interface GoogleAuthButtonProps {
  nextPath?: string;
  label?: string;
}

export function GoogleAuthButton({
  nextPath,
  label = "Continuar com Google",
}: GoogleAuthButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeNext = getSafeInternalRedirect(nextPath, "/app");

  async function handleGoogleSignIn() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (oauthError) {
        setError(translateAuthError(oauthError.message));
        setLoading(false);
      }
    } catch {
      setError("Não foi possível iniciar o login com Google. Tente novamente.");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-red-200 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-red-900"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        disabled={loading}
        onClick={handleGoogleSignIn}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-bold text-[#172554] shadow-2xs transition hover:border-[#A78BFA] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0"
        >
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.12A12 12 0 0 0 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.27a7.2 7.2 0 0 1 0-4.54V6.61H1.28a12 12 0 0 0 0 10.78l4-3.12Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.12C6.23 6.89 8.88 4.78 12 4.78Z"
          />
        </svg>
        <span>{loading ? "Redirecionando para o Google..." : label}</span>
      </button>
    </div>
  );
}
