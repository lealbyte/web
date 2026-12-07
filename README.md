# BabyCare — Gestão Compartilhada da Rotina de Bebês

Plataforma privada multi-família e multi-bebê para registrar e compartilhar a rotina diária de bebês entre pais, babás e responsáveis autorizados.

> **Aviso de produto:** o BabyCare apenas registra informações fornecidas pelos responsáveis. Não faz diagnósticos, prescrições, recomendações de dosagem nem substitui orientação pediátrica.

## Estrutura do Monorepo (Fase 1 — Fundação)

```text
├── apps/
│   └── web/                  # Next.js (App Router, TypeScript estrito, Tailwind CSS, PWA)
├── packages/
│   ├── domain/               # Regras puras (cálculo de sono, meia-noite, pt-BR/24h, paths privados)
│   ├── types/                # Tipos e contratos compartilhados
│   ├── validation/           # Schemas Zod compartilhados (cliente e servidor)
│   └── supabase-client/      # Cliente seguro usando somente chave pública e PKCE
├── supabase/
│   ├── config.toml           # Configuração local do Supabase
│   ├── migrations/           # Migrações SQL versionadas (esquema, RLS e Storage privado)
│   ├── seed/                 # Convenções seguras de seed (sem dados reais de crianças)
│   └── tests/                # Testes automatizados de segurança/RLS
├── docs/                     # PRD, Arquitetura, Roadmap, Segurança/LGPD e ADRs
└── prompts/                  # Prompts operacionais do projeto
```

## Como executar localmente

Pré-requisitos: **Node.js 22+** e **pnpm 12+**.

1. Instale as dependências:
   ```bash
   pnpm install
   ```
2. Copie o modelo de variáveis para desenvolvimento local (nunca versione segredos):
   ```bash
   cp .env.example apps/web/.env.local
   ```
3. Preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` em `apps/web/.env.local` após criar seu projeto Supabase de desenvolvimento (`babycare-dev`).
4. Execute as verificações de qualidade:
   ```bash
   pnpm verify
   ```
   *(equivale a `pnpm build`, `pnpm lint`, `pnpm typecheck` e `pnpm test`)*
5. Inicie a aplicação web de desenvolvimento:
   ```bash
   pnpm dev
   ```
   - Página inicial: `http://localhost:3000`
   - Login (e-mail/senha e Google OAuth) / Cadastro / Recuperação: `/entrar`, `/cadastro`, `/recuperar-senha`
   - Callback OAuth/PKCE autorizado: `/auth/callback` (o `Client Secret` do Google fica exclusivamente no painel do Supabase, nunca no código)
   - Painel privado (famílias, participantes, convites, permissões e auditoria): `/app`
   - Aceite de convite: `/convite/<token>`
   - Saúde da aplicação: `/api/health`
6. *(Opcional em ambiente dev com `Confirm email` desativado temporariamente)* Executar testes reais de isolamento multi-família e RLS:
   ```bash
   RUN_LIVE_RLS_TESTS=1 pnpm test
   ```

## Documentação

- [AGENTS.md](./AGENTS.md): regras permanentes de engenharia e segurança.
- [docs/PRD.md](./docs/PRD.md): visão, personas e requisitos do produto.
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): arquitetura proposta.
- [docs/ROADMAP.md](./docs/ROADMAP.md): fases de entrega.
- [docs/SECURITY-LGPD.md](./docs/SECURITY-LGPD.md): requisitos de segurança e privacidade infantil.
- [docs/adr/0001-arquitetura-monorepo.md](./docs/adr/0001-arquitetura-monorepo.md): decisões arquiteturais aprovadas na Fase 0.
