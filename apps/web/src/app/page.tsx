import Link from "next/link";
import { DEFAULT_TIMEZONE, formatDateTimeBR } from "@babycare/domain";
import { getSupabaseConfigStatus } from "@babycare/supabase-client";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabaseStatus = getSupabaseConfigStatus({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  let userEmail: string | null = null;
  if (supabaseStatus.configured) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userEmail = user?.email ?? null;
    } catch {
      userEmail = null;
    }
  }

  const nowUtc = new Date().toISOString();
  const formattedNowBr = formatDateTimeBR(nowUtc, DEFAULT_TIMEZONE);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-between px-4 py-8 sm:px-6 sm:py-12">
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center rounded-full bg-[#e6f2f1] px-3 py-1 text-xs font-semibold text-[#2e6f6d]">
              Fase 4B — Notificações e Passagem de Turno
            </span>
            <span className="text-xs font-medium text-[#52606d]">
              Horário local ({DEFAULT_TIMEZONE}): {formattedNowBr}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1f2933] sm:text-3xl">
            BabyCare
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52606d] sm:text-base">
            Plataforma privada para registrar e compartilhar a rotina diária de
            bebês entre pais, babás e responsáveis autorizados, com isolamento
            rigoroso entre famílias e proteção de dados conforme a LGPD.
          </p>

          {supabaseStatus.configured && (
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {userEmail ? (
                <Link
                  href="/app"
                  className="inline-flex items-center justify-center rounded-xl bg-[#2e6f6d] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#245957]"
                >
                  Abrir meu painel ({userEmail})
                </Link>
              ) : (
                <>
                  <Link
                    href="/entrar"
                    className="inline-flex items-center justify-center rounded-xl bg-[#2e6f6d] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#245957]"
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/cadastro"
                    className="inline-flex items-center justify-center rounded-xl border border-[#2e6f6d] bg-white px-5 py-3 text-sm font-semibold text-[#2e6f6d] transition hover:bg-[#e6f2f1]"
                  >
                    Criar conta
                  </Link>
                </>
              )}
            </div>
          )}
        </header>

        <section
          aria-labelledby="status-ambiente"
          className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs"
        >
          <h2
            id="status-ambiente"
            className="text-base font-semibold text-[#1f2933]"
          >
            Estado do ambiente
          </h2>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4">
              <dt className="text-xs font-medium text-[#52606d]">
                Backend de desenvolvimento (Supabase)
              </dt>
              <dd className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-[#1f2933]">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                    supabaseStatus.configured ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                />
                {supabaseStatus.configured
                  ? "Conectado (17 tabelas com RLS ativa)"
                  : "Aguardando configuração do projeto dev"}
              </dd>
            </div>

            <div className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4">
              <dt className="text-xs font-medium text-[#52606d]">
                Segurança e privacidade
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#1f2933]">
                Isolamento por família · Convites com hash · Auditoria
              </dd>
              <p className="mt-1 text-xs text-[#52606d]">
                Cada participante usa conta própria e perde acesso imediatamente
                ao ser revogado.
              </p>
            </div>
          </dl>
        </section>
      </div>

      <footer className="mt-8 rounded-xl border border-[#e5e0d8] bg-white/80 px-4 py-3 text-xs leading-relaxed text-[#52606d]">
        <strong className="text-[#1f2933]">Aviso importante:</strong> o BabyCare
        apenas registra informações fornecidas pelos responsáveis. O aplicativo
        não realiza diagnósticos, prescrições ou recomendações médicas e não
        substitui orientação pediátrica.
      </footer>
    </main>
  );
}
