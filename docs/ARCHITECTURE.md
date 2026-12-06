# Arquitetura proposta

## 1. Proposta inicial
Validar com o agente antes de codificar:
- Monorepo TypeScript.
- Web: Next.js + React.
- Mobile: Expo + React Native.
- Backend gerenciado: Supabase (PostgreSQL, Auth, Storage, Realtime).
- Push: Expo Notifications, com tokens por dispositivo.
- Testes: unitários, integração, RLS e E2E.

## 2. Estrutura sugerida
```text
babycare/
├── AGENTS.md
├── README.md
├── apps/
│   ├── web/
│   └── mobile/
├── packages/
│   ├── domain/          # regras de negócio compartilhadas
│   ├── types/           # tipos e contratos
│   ├── validation/      # schemas de validação
│   └── ui/              # componentes compartilhados quando viável
├── supabase/
│   ├── migrations/
│   ├── seed/
│   └── tests/
├── docs/
├── prompts/
├── .env.example
└── package.json
```

O agente deve confirmar compatibilidade e custo da estratégia monorepo antes de criar a estrutura definitiva.

## 3. Modelo de domínio
Entidades sugeridas:
- profiles
- families
- family_members
- family_invitations
- babies
- baby_events
- sleep_sessions
- feeding_details
- diaper_details
- medication_details
- event_photos
- notification_preferences
- device_push_tokens
- notifications
- audit_logs
- routines
- appointments
- growth_records
- vaccination_records

Cada registro privado deve possuir relacionamento inequívoco com família e bebê. Evitar confiar em `family_id` enviado pelo cliente: validar associação e autorização no banco/servidor.

## 4. Segurança
- RLS em todas as tabelas privadas.
- Policies de SELECT/INSERT/UPDATE/DELETE testadas por papel.
- Storage privado com policies equivalentes.
- Nunca expor service role no cliente.
- Chaves públicas/publishable apenas com RLS corretamente configurada.
- Segredos em variáveis de ambiente seguras.
- OAuth redirect URLs restritas aos domínios autorizados.
- Rate limiting e validação server-side quando necessário.

## 5. Realtime e offline
MVP: sincronização online em tempo real. Não prometer modo offline completo até implementar armazenamento local, fila, retry, idempotência e estratégia de conflitos.

Cada evento deve ter UUID/idempotency key. Preservar occurred_at, created_at e synced_at quando aplicável.

## 6. Decisões que exigem validação
- Estratégia final de monorepo e compartilhamento de UI.
- Se mobile será Expo desde o MVP ou após validar web/PWA.
- Estratégia de push e resumo diário.
- Política de retenção, exportação e exclusão.
- Fuso horário da família e comportamento em viagens.
- Limites de tamanho/formato de fotos e custos de Storage.
