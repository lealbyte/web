# ADR 0001 — Arquitetura Monorepo, Stack Multiplataforma e Isolamento de Dados

- **Data:** 2026-12-06
- **Status:** Aprovado (Fase 0)

## Contexto
O BabyCare precisa atender Web, Android e iOS com isolamento estrito entre famílias, suporte a múltiplos bebês, proteção reforçada para dados e fotos de crianças (LGPD) e governança conduzida por um Product Manager não-desenvolvedor.

## Decisões Aprovadas
1. **Monorepo TypeScript (`pnpm workspaces`):** mantemos `apps/web`, futuro `apps/mobile`, `packages/` compartilhados e `supabase/` no mesmo repositório (`lealbyte/web`), com execução topológica nativa do `pnpm`.
2. **Estratégia Web/PWA primeiro, Mobile Nativo na sequência:** entregamos o MVP em Web/PWA com Next.js (Fases 1–5) compartilhando `packages/domain`, `packages/validation`, `packages/types` e `packages/supabase-client`, e plugamos `apps/mobile` (Expo/React Native) na Fase 6 sem reescrever regras nem backend.
3. **Sem pacote visual compartilhado (`packages/ui`) no MVP:** a camada de interface permanece nativa de cada plataforma (Tailwind CSS na web; React Native no mobile) para evitar fragilidade técnica e acelerar entregas.
4. **Backend gerenciado Supabase (PostgreSQL + Auth + Storage + Realtime + Edge Functions):** com `ENABLE ROW LEVEL SECURITY` e `FORCE ROW LEVEL SECURITY` em 100% das tabelas privadas.
5. **Permissão por bebê específico (`member_baby_access`):** além de papéis por família (`admin`, `caregiver`, `viewer`), administradores podem restringir participantes a bebês específicos ou liberar todos os bebês da família.
6. **Fotos privadas e privacidade (LGPD):** bucket privado (`baby-private-media`), limite de 5 MB, formatos seguros (`JPEG`, `PNG`, `WebP`), remoção obrigatória de metadados EXIF/GPS antes do upload e leitura apenas por URL assinada temporária.
7. **Retenção e exclusão lógica:** exclusão lógica padrão com retenção de 30 dias na lixeira antes de expurgo definitivo (banco + Storage).
8. **Fuso horário:** armazenamento obrigatório em UTC (`TIMESTAMPTZ`), exibição padrão no fuso configurado da família (`America/Sao_Paulo` por padrão) no formato pt-BR e relógio 24h, com aviso discreto quando o dispositivo estiver em fuso diferente.

## Consequências
- Regras críticas (sono atravessando meia-noite, validações e tipos) são testadas uma única vez e reutilizadas em Web e Mobile.
- Qualquer vazamento potencial de `service_role` ou ausência de RLS é bloqueado automaticamente na suíte de testes e CI.
