"use client";

import { AlertCircle, Clock, ShieldCheck, Users } from "lucide-react";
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
          className="flex items-start gap-2 rounded-2xl border border-[#FEF08A] bg-[#FEFCE8] p-4 text-xs font-medium text-amber-950"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Este link de convite não foi encontrado ou está incompleto. Solicite
            um novo convite ao responsável administrador da família.
          </span>
        </div>
        <Link
          href="/entrar"
          className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white hover:bg-[#6D28D9]"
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
      router.push(
        familyId ? `/app?familia=${encodeURIComponent(familyId)}` : "/app",
      );
      router.refresh();
    } catch {
      setError("Erro inesperado ao aceitar o convite. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <dl className="space-y-3 rounded-[20px] border border-[#DDD6FE] bg-[#F5F3FF] p-4 text-sm">
        <div className="flex items-start gap-2.5">
          <Users
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]"
          />
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Família
            </dt>
            <dd className="mt-0.5 font-bold text-[#172554]">
              {preview.family_name}
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]"
          />
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Papel concedido
            </dt>
            <dd className="mt-0.5 font-bold text-[#6D28D9]">
              {FAMILY_ROLE_LABELS_PT_BR[preview.role]}
            </dd>
          </div>
        </div>
        <div className="pl-6.5">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
            E-mail convidado
          </dt>
          <dd className="mt-0.5 font-mono text-xs text-[#172554]">
            {preview.invited_email_masked}
          </dd>
        </div>
        <div className="flex items-start gap-2.5">
          <Clock
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]"
          />
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Validade
            </dt>
            <dd className="mt-0.5 text-xs tabular-nums text-[#64748B]">
              {preview.expires_at
                ? `${formatDateTimeBR(preview.expires_at, DEFAULT_TIMEZONE)} (horário de Brasília)`
                : "Indefinido (sem prazo de expiração)"}
            </dd>
          </div>
        </div>
      </dl>

      {!isActionable && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-[#FEF08A] bg-[#FEFCE8] p-3.5 text-xs font-medium text-amber-950"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {preview.status === "accepted"
              ? "Este convite já foi aceito anteriormente."
              : preview.status === "revoked"
                ? "Este convite foi revogado pelo administrador da família."
                : "Este convite expirou. Peça um novo convite ao administrador da família."}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-red-200 bg-[#FEF2F2] p-3.5 text-xs font-medium text-red-900"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isActionable && !currentUserEmail && (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-[#64748B]">
            Para aceitar o convite com segurança, entre ou crie sua conta
            utilizando exatamente o e-mail convidado.
          </p>
          <Link
            href={`/entrar?next=${encodeURIComponent(invitePath)}`}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] hover:bg-[#6D28D9]"
          >
            Entrar com minha conta
          </Link>
          <Link
            href={`/cadastro?next=${encodeURIComponent(invitePath)}`}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F3EEFF] px-4 py-3 text-sm font-bold text-[#6D28D9] hover:bg-[#EDE9FE]"
          >
            Criar minha conta
          </Link>
        </div>
      )}

      {isActionable && currentUserEmail && (
        <div className="space-y-3">
          <p className="text-xs text-[#64748B]">
            Conectado como{" "}
            <strong className="text-[#172554]">{currentUserEmail}</strong>.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={handleAccept}
            className="min-h-12 w-full cursor-pointer rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? "Confirmando acesso..."
              : "Aceitar convite e entrar na família"}
          </button>
        </div>
      )}
    </div>
  );
}
