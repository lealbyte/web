import {
  Bell,
  ChartNoAxesCombined,
  Heart,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { DEFAULT_TIMEZONE, formatDateTimeBR } from "@babycare/domain";
import { getSupabaseConfigStatus } from "@babycare/supabase-client";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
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
    <main className="min-h-screen bg-gradient-to-b from-[#F3EEFF]/80 via-[#FFFDFC] to-[#FFF1F2]/50 px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-4xl flex-col justify-between gap-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Coluna principal de Boas-vindas (Tela 01 — Colorido Premium) */}
          <section className="rounded-[28px] border border-[#E2E8F0] bg-white p-6 shadow-[0_8px_30px_-8px_rgba(23,37,84,0.08)] sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#7C3AED]">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#7C3AED] text-white shadow-[0_6px_16px_-4px_rgba(124,58,237,0.45)]">
                  <Heart
                    aria-hidden="true"
                    className="h-5 w-5 fill-[#FB7185] text-[#FB7185]"
                  />
                </span>
                BabyCare
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-emerald-800">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#10B981]"
                />
                {supabaseStatus.configured ? "Online e privado" : "Em configuração"}
              </span>
            </div>

            {/* Ilustração vetorial leve (sem fotos reais de crianças) */}
            <div
              aria-hidden="true"
              className="mt-6 flex items-center justify-center rounded-[24px] bg-gradient-to-r from-[#F3EEFF] via-[#FFF1F2] to-[#F0F9FF] py-6"
            >
              <svg
                viewBox="0 0 260 110"
                className="h-24 w-60"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="52" cy="58" r="28" fill="#EDE9FE" />
                <path
                  d="M60 36C49 38 41 48 41 60C41 72 51 82 63 82C69 82 74 79 78 75C72 76 66 74 62 69C56 62 56 50 62 42C63 40 62 37 60 36Z"
                  fill="#FACC15"
                />
                <rect
                  x="96"
                  y="24"
                  width="68"
                  height="68"
                  rx="24"
                  fill="#7C3AED"
                />
                <path
                  d="M130 74C130 74 111 63 111 49C111 43 115.5 39 121 39C124.5 39 127.6 40.9 130 43.8C132.4 40.9 135.5 39 139 39C144.5 39 149 43 149 49C149 63 130 74 130 74Z"
                  fill="#FB7185"
                />
                <circle cx="206" cy="56" r="24" fill="#E0F2FE" />
                <circle cx="206" cy="56" r="12" fill="#38BDF8" />
                <circle cx="84" cy="28" r="4" fill="#A78BFA" />
                <circle cx="178" cy="30" r="5" fill="#34D399" />
                <circle cx="184" cy="84" r="3.5" fill="#FB7185" />
              </svg>
            </div>

            <h1 className="mt-6 text-2xl font-extrabold leading-tight tracking-tight text-[#172554] sm:text-3xl">
              A rotina do seu bebê, sempre com você
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Organize sono, alimentação, fraldas, banho, fotos privadas e
              observações em família — compartilhado em tempo real entre pais,
              babá e responsáveis autorizados.
            </p>

            {supabaseStatus.configured && (
              <div className="mt-6 space-y-3">
                {userEmail ? (
                  <Link
                    href="/app"
                    className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#7C3AED] px-5 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.45)] transition hover:bg-[#6D28D9]"
                  >
                    Abrir meu painel ({userEmail})
                  </Link>
                ) : (
                  <>
                    <GoogleAuthButton label="Continuar com Google" />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Link
                        href="/entrar"
                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#DDD6FE] bg-[#F3EEFF] px-4 py-3 text-sm font-bold text-[#6D28D9] transition hover:bg-[#EDE9FE]"
                      >
                        <Mail aria-hidden="true" className="h-4 w-4" />
                        <span>Entrar com e-mail</span>
                      </Link>
                      <Link
                        href="/cadastro"
                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.4)] transition hover:bg-[#6D28D9]"
                      >
                        <Sparkles aria-hidden="true" className="h-4 w-4" />
                        <span>Criar conta</span>
                      </Link>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Coluna lateral de benefícios (Colorido Premium) */}
          <aside className="space-y-3 lg:col-span-5">
            {[
              {
                icon: RefreshCw,
                title: "Em tempo real",
                desc: "A babá registra no celular dela e os pais acompanham na hora, sem precisar recarregar.",
                tint: "bg-[#F3EEFF] text-[#7C3AED]",
              },
              {
                icon: Users,
                title: "Compartilhado com a família",
                desc: "Contas individuais, múltiplas famílias, vários bebês e permissões sob controle dos pais.",
                tint: "bg-[#FFF1F2] text-[#E11D48]",
              },
              {
                icon: Bell,
                title: "Notificações inteligentes",
                desc: "Alertas por categoria, horário de silêncio e proteção de privacidade na pré-visualização.",
                tint: "bg-[#FEFCE8] text-[#A16207]",
              },
              {
                icon: ChartNoAxesCombined,
                title: "Diário e passagem de turno",
                desc: "Histórico cronológico completo com autor, fotos privadas e resumo pronto do dia.",
                tint: "bg-[#F0F9FF] text-[#0284C7]",
              },
              {
                icon: ShieldCheck,
                title: "Seguro e privado (LGPD)",
                desc: "Isolamento por família no banco (RLS), remoção de EXIF/GPS e links temporários de 5 minutos.",
                tint: "bg-[#ECFDF5] text-[#059669]",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-2xs"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${item.tint}`}
                  >
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#172554]">
                      {item.title}
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}

            <p className="px-2 text-right text-[11px] font-medium tabular-nums text-[#64748B]">
              Horário de referência ({DEFAULT_TIMEZONE}): {formattedNowBr}
            </p>
          </aside>
        </div>

        <footer className="rounded-[20px] border border-[#E2E8F0] bg-white/90 px-4 py-3 text-xs leading-relaxed text-[#64748B]">
          <strong className="text-[#172554]">Aviso importante:</strong> o
          BabyCare apenas registra informações fornecidas pelos responsáveis. O
          aplicativo não realiza diagnósticos, prescrições ou recomendações
          médicas e não substitui orientação pediátrica.
        </footer>
      </div>
    </main>
  );
}
