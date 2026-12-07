import { Heart, Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

interface AuthCardProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  afterCard?: ReactNode;
}

export function AuthCard({
  title,
  subtitle,
  children,
  afterCard,
}: AuthCardProps) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F3EEFF]/70 via-[#FFFDFC] to-[#FFF1F2]/40 px-4 py-8 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md flex-col justify-between">
        <div>
          <div className="mb-6 flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#7C3AED] transition hover:opacity-90"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#7C3AED] text-white shadow-[0_6px_16px_-4px_rgba(124,58,237,0.45)]">
                <Heart
                  aria-hidden="true"
                  className="h-4.5 w-4.5 fill-[#FB7185] text-[#FB7185]"
                />
              </span>
              <span>BabyCare</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEFF] px-3 py-1 text-xs font-bold text-[#6D28D9]">
              <Lock aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Acesso privado</span>
            </span>
          </div>

          <section className="rounded-[24px] border border-[#E2E8F0] bg-white p-6 shadow-[0_4px_24px_-4px_rgba(23,37,84,0.08)] sm:p-7">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#172554]">
              {title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
              {subtitle}
            </p>
            <div className="mt-6">{children}</div>
          </section>

          {afterCard}
        </div>

        <footer className="mt-8 rounded-[20px] border border-[#E2E8F0] bg-white/90 px-4 py-3 text-xs leading-relaxed text-[#64748B]">
          <strong className="text-[#172554]">Privacidade e aviso:</strong> o
          BabyCare é um diário compartilhado pelos responsáveis, com isolamento
          rigoroso por família (RLS). Não realiza diagnósticos ou prescrições
          médicas.
        </footer>
      </div>
    </main>
  );
}
