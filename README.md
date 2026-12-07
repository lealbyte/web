# BabyCare — Gestão Compartilhada da Rotina de Bebês

Plataforma privada multi-família e multi-bebê (Web/PWA preparado para evolução Android/iOS) para registrar e compartilhar a rotina diária de bebês entre pais, babás e responsáveis autorizados.

> **Aviso de produto:** o BabyCare apenas registra informações fornecidas pelos responsáveis. Não faz diagnósticos, prescrições, recomendações de dosagem nem substitui orientação pediátrica.

## Estado atual — MVP Web/PWA Homologado (Fases 0 a 5 concluídas)

- **Identidade e Família:** cadastro/login por e-mail e senha, Google OAuth (PKCE), recuperação de senha, multi-família, convites seguros com hash SHA-256 vinculados ao e-mail, papéis (`admin`, `caregiver`, `viewer`), permissões granulares, restrição por bebê específico, revogação imediata preservando autoria e trilha de auditoria (`audit_logs`).
- **Bebês e Rotina Completa:** cadastro multi-bebê (nome, apelido, nascimento com idade em pt-BR, sexo opcional, alergias/saúde opcionais, arquivamento reversível) e os 7 registros essenciais: **Sono** (início/fim, travessia de meia-noite, bloqueio de 2 sonos simultâneos), **Alimentação** (amamentação por lado, mamadeira, sólidos sem misturar unidades `ml`/`g`/`oz`/`porções`), **Fralda**, **Banho**, **Medicamento**, **Atividade/Passeio** e **Saúde/Observação**.
- **Fotos Privadas (LGPD):** compressão no navegador (`<= 1600 px`, `<= 5 MB`) com remoção automática de metadados EXIF/GPS antes do upload para o bucket privado `baby-private-media` e exibição exclusiva via URLs assinadas de curta duração (5 minutos).
- **Tempo Real, Notificações e Passagem de Turno:** sincronização ao vivo via Supabase Realtime, notificações automáticas aos pais (com categorias configuráveis, proteção de pré-visualização sensível e horário de silêncio), resumo de **Passagem de turno** pronto para copiar, PWA instalável (`manifest.webmanifest`) e exportação JSON de portabilidade LGPD para administradores.

## Estrutura do Monorepo

```text
├── apps/
│   └── web/                  # Next.js 15 (App Router, TypeScript estrito, Tailwind CSS v4, PWA)
├── packages/
│   ├── domain/               # Regras puras (sono, meia-noite, pt-BR/24h, fuso, passagem de turno, paths privados)
│   ├── types/                # Tipos e contratos compartilhados
│   ├── validation/           # Schemas Zod compartilhados (cliente e servidor)
│   └── supabase-client/      # Cliente seguro usando somente chave pública e PKCE
├── supabase/
│   ├── config.toml           # Configuração local do Supabase
│   ├── migrations/           # 11 migrações SQL versionadas (esquema, RLS, Storage, RPCs, Realtime, notificações)
│   ├── seed/                 # Convenções seguras de seed (sem dados reais de crianças)
│   └── tests/                # Testes estáticos de segurança/bundle e testes reais de isolamento RLS/Storage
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
3. Preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` em `apps/web/.env.local`.
4. Execute a verificação completa (build + lint + typecheck + testes unitários e auditoria de segurança/bundle):
   ```bash
   pnpm verify
   ```
5. Inicie a aplicação web:
   ```bash
   pnpm dev
   ```
   - Página inicial: `http://localhost:3000`
   - Autenticação: `/entrar`, `/cadastro`, `/recuperar-senha`, `/redefinir-senha`, `/auth/callback`
   - Painel privado: `/app`
   - Aceite de convite: `/convite/<token>`
   - Manifesto PWA: `/manifest.webmanifest`
   - Saúde da aplicação: `/api/health`
6. Executar testes reais de isolamento multi-família, `viewer` somente leitura, Storage privado, expiração de URL assinada e notificações contra o ambiente dev:
   ```bash
   set -a && source apps/web/.env.local && set +a && RUN_LIVE_RLS_TESTS=1 pnpm test
   ```

## Checklist obrigatório antes de abrir para famílias reais (Produção)

- [ ] **Reativar "Confirm email"** em *Supabase Dashboard → Authentication → Providers → Email* (desativado apenas no projeto `babycare-dev` para testes automatizados).
- [ ] Configurar provedor SMTP/e-mail transacional dedicado (ex.: Resend) no Supabase para não depender do limite gratuito de e-mails/hora.
- [ ] Criar projeto Supabase de produção separado do `babycare-dev` e aplicar as 11 migrações em ordem (`0001` a `0011`).
- [ ] Atualizar URLs autorizadas de redirecionamento (`/auth/callback`) no Google Cloud Console e no Supabase Auth para o domínio oficial de produção (HTTPS).
- [ ] Revisar Política de Privacidade e Termos de Uso com assessoria jurídica (LGPD para dados de crianças) antes de cadastrar dados reais.

## Documentação

- [AGENTS.md](./AGENTS.md): regras permanentes de engenharia e segurança.
- [docs/PRD.md](./docs/PRD.md): visão, personas, regras de negócio e critérios de aceite.
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): arquitetura do sistema.
- [docs/ROADMAP.md](./docs/ROADMAP.md): fases de entrega e status.
- [docs/SECURITY-LGPD.md](./docs/SECURITY-LGPD.md): requisitos de segurança e privacidade infantil.
- [docs/adr/0001-arquitetura-monorepo.md](./docs/adr/0001-arquitetura-monorepo.md): decisões arquiteturais.
