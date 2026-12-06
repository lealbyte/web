import Link from "next/link";
import type { ReactNode } from "react";

interface AuthCardProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthCard({ title, subtitle, children }: AuthCardProps) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-between px-4 py-8 sm:py-12">
      <div>
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="text-lg font-bold tracking-tight text-[#2e6f6d] hover:underline"
          >
            BabyCare
          </Link>
          <span className="rounded-full bg-[#e6f2f1] px-2.5 py-1 text-xs font-medium text-[#2e6f6d]">
            Acesso privado
          </span>
        </div>

        <section className="rounded-2xl border border-[#e5e0d8] bg-white p-6 shadow-xs">
          <h1 className="text-xl font-bold text-[#1f2933] sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#52606d]">
            {subtitle}
          </p>
          <div className="mt-6">{children}</div>
        </section>
      </div>

      <footer className="mt-8 rounded-xl border border-[#e5e0d8] bg-white/80 px-4 py-3 text-xs leading-relaxed text-[#52606d]">
        <strong className="text-[#1f2933]">Privacidade e aviso:</strong> o
        BabyCare é um diário compartilhado pelos responsáveis, com isolamento
        por família. Não realiza diagnósticos ou prescrições médicas.
      </footer>
    </main>
  );
}
