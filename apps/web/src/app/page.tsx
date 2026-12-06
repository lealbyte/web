import { DEFAULT_TIMEZONE, formatDateTimeBR } from "@babycare/domain";
import { getSupabaseConfigStatus } from "@babycare/supabase-client";

export const dynamic = "force-dynamic";

export default function FoundationStatusPage() {
  const supabaseStatus = getSupabaseConfigStatus({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  const nowUtc = new Date().toISOString();
  const formattedNowBr = formatDateTimeBR(nowUtc, DEFAULT_TIMEZONE);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-between px-4 py-8 sm:px-6 sm:py-12">
      <div className="space-y-6">
        <header className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center rounded-full bg-[#e6f2f1] px-3 py-1 text-xs font-semibold text-[#2e6f6d]">
              Fase 1 — Fundação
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
        </header>

        <section
          aria-labelledby="status-ambiente"
          className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs"
        >
          <h2
            id="status-ambiente"
            className="text-base font-semibold text-[#1f2933]"
          >
            Estado real da fundação técnica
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
                  ? "Conectado (variáveis configuradas)"
                  : "Aguardando configuração do projeto dev"}
              </dd>
              {!supabaseStatus.configured && (
                <p className="mt-2 text-xs text-[#52606d]">
                  Variáveis pendentes:{" "}
                  <code className="rounded bg-white px-1 py-0.5 text-[11px]">
                    {supabaseStatus.missingVars.join(", ")}
                  </code>
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#e5e0d8] bg-[#faf8f5] p-4">
              <dt className="text-xs font-medium text-[#52606d]">
                Padrões ativos
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#1f2933]">
                pt-BR · Relógio 24h · Storage privado
              </dd>
              <p className="mt-2 text-xs text-[#52606d]">
                17 tabelas com RLS obrigatória e auditoria versionadas em{" "}
                <code className="rounded bg-white px-1 py-0.5 text-[11px]">
                  supabase/migrations
                </code>
                .
              </p>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby="proximas-etapas"
          className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs"
        >
          <h2
            id="proximas-etapas"
            className="text-base font-semibold text-[#1f2933]"
          >
            Andamento do Roadmap
          </h2>
          <ol className="mt-4 space-y-2.5 text-sm text-[#52606d]">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                ✓
              </span>
              <span>
                <strong className="text-[#1f2933]">Fase 0 — Planejamento:</strong>{" "}
                arquitetura, modelo ER, regras RLS e LGPD aprovados.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e6f2f1] text-xs font-bold text-[#2e6f6d]">
                1
              </span>
              <span>
                <strong className="text-[#1f2933]">Fase 1 — Fundação:</strong>{" "}
                monorepo, validações, testes automatizados e migrations SQL
                prontos para conectar ao Supabase de desenvolvimento.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                2
              </span>
              <span>
                <strong className="text-[#1f2933]">
                  Fase 2 — Identidade e Família (próxima):
                </strong>{" "}
                login real por e-mail/Google, criação de família, convites e
                testes de isolamento entre famílias.
              </span>
            </li>
          </ol>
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
