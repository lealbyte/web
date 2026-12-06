"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  FAMILY_ROLE_LABELS_PT_BR,
  type InvitationPreview,
} from "@babycare/types";
import { DEFAULT_TIMEZONE, formatDateTimeBR } from "@babycare/domain";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/supabase/errors";

interface AcceptInviteClientProps {
  token: string;
  preview: InvitationPreview | null;
  currentUserEmail: string | null;
}

export function AcceptInviteClient({
  token,
  preview,
  currentUserEmail,
}: AcceptInviteClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!preview) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          Este link de convite não foi encontrado ou está incompleto. Solicite
          um novo convite ao responsável administrador da família.
        </div>
        <Link
          href="/entrar"
          className="block w-full rounded-xl bg-[#2e6f6d] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#245957]"
        >
          Ir para entrar
        </Link>
      </div>
    );
  }

  const isActionable = preview.status === "pending" && !preview.is_expired;
  const invitePath = `/convite/${encodeURIComponent(token)}`;

  async function handleAccept() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error: rpcError } = await supabase.rpc(
        "accept_family_invitation",
        { p_raw_token: token },
      );

      if (rpcError) {
        setError(translateAuthError(rpcError.message));
        return;
      }

      const accepted = Array.isArray(data) ? data[0] : data;
      const familyId = accepted?.family_id as string | undefined;
      router.push(familyId ? `/app?familia=${encodeURIComponent(familyId)}` : "/app");
      router.refresh();
    } catch {
      setError("Erro inesperado ao aceitar o convite. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <dl className="space-y-3 rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4 text-sm">
        <div>
          <dt className="text-xs font-medium text-[#52606d]">Família</dt>
          <dd className="mt-0.5 font-semibold text-[#1f2933]">
            {preview.family_name}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#52606d]">Papel concedido</dt>
          <dd className="mt-0.5 font-semibold text-[#2e6f6d]">
            {FAMILY_ROLE_LABELS_PT_BR[preview.role]}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#52606d]">
            E-mail convidado
          </dt>
          <dd className="mt-0.5 font-mono text-xs text-[#1f2933]">
            {preview.invited_email_masked}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#52606d]">Validade</dt>
          <dd className="mt-0.5 text-xs text-[#52606d]">
            {formatDateTimeBR(preview.expires_at, DEFAULT_TIMEZONE)} (horário de
            Brasília)
          </dd>
        </div>
      </dl>

      {!isActionable && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900"
        >
          {preview.status === "accepted"
            ? "Este convite já foi aceito anteriormente."
            : preview.status === "revoked"
              ? "Este convite foi revogado pelo administrador da família."
              : "Este convite expirou. Peça um novo convite ao administrador da família."}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {isActionable && !currentUserEmail && (
        <div className="space-y-3">
          <p className="text-sm text-[#52606d]">
            Para aceitar o convite com segurança, entre ou crie sua conta
            utilizando exatamente o e-mail convidado.
          </p>
          <Link
            href={`/entrar?next=${encodeURIComponent(invitePath)}`}
            className="block w-full rounded-xl bg-[#2e6f6d] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#245957]"
          >
            Entrar com minha conta
          </Link>
          <Link
            href={`/cadastro?next=${encodeURIComponent(invitePath)}`}
            className="block w-full rounded-xl border border-[#2e6f6d] bg-white px-4 py-3 text-center text-sm font-semibold text-[#2e6f6d] hover:bg-[#e6f2f1]"
          >
            Criar minha conta
          </Link>
        </div>
      )}

      {isActionable && currentUserEmail && (
        <div className="space-y-3">
          <p className="text-xs text-[#52606d]">
            Conectado como{" "}
            <strong className="text-[#1f2933]">{currentUserEmail}</strong>.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={handleAccept}
            className="w-full cursor-pointer rounded-xl bg-[#2e6f6d] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#245957] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Confirmando acesso..." : "Aceitar convite e entrar na família"}
          </button>
        </div>
      )}
    </div>
  );
}
