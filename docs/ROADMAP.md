# Roadmap de entrega

## Fase 0 — Planejamento ✅ Concluída
- Ler PRD e arquitetura.
- Confirmar stack e estrutura (`docs/adr/0001-arquitetura-monorepo.md`).
- Criar backlog e critérios de aceite.
- Identificar serviços, contas e custos.
**Saída:** plano aprovado, sem implementação prematura.

## Fase 1 — Fundação ✅ Concluída
- Estrutura do monorepo (`pnpm` workspaces, Next.js 15, pacotes compartilhados).
- Lint, typecheck estrito, Vitest e CI (GitHub Actions).
- Projeto Supabase de desenvolvimento (`babycare-dev`) conectado sem segredos no código.
- Migrações iniciais (`0001` a `0003`: 17 tabelas com RLS forçada + bucket privado `baby-private-media`).
**Saída:** aplicação inicia e conecta ao backend de desenvolvimento.

## Fase 2 — Identidade e família ✅ Concluída
- Auth e-mail/senha, recuperação de senha e Google OAuth (PKCE).
- Perfil, criação de família e seletor de família ativa.
- Convites com hash SHA-256 vinculados ao e-mail, papéis, permissões e revogação imediata (`0004` a `0006`).
- Testes automatizados de isolamento/RLS entre famílias.
**Saída:** pai convida babá e acesso fica corretamente limitado.

## Fase 3 — Bebês e eventos ✅ Concluída
- Cadastro multibebê, acesso granular por bebê específico e arquivamento reversível.
- Sono (início/fim, travessia de meia-noite, bloqueio de 2 sonos simultâneos — `0007`, `0008`).
- Alimentação (peito por lado, mamadeira, sólidos sem misturar unidades), fraldas, banho, medicamentos, atividades e saúde/observação (`0009`).
- Design v2 aprovado e trilha de auditoria (`audit_logs`).
**Saída:** CRUD real, validações e testes passando no banco ao vivo.

## Fase 4 — Experiência diária ✅ Concluída
- Dashboard diário, ações rápidas e linha do tempo cronológica com filtros por data e categoria.
- Fotos privadas com compressão/remoção de EXIF/GPS, URLs assinadas curtas (5 min), foto do bebê e lightbox (`0010`).
- Sincronização em tempo real (Supabase Realtime) com selo "Ao vivo".
- Notificações automáticas para pais com preferências, proteção LGPD, horário de silêncio e cartão de passagem de turno (`0011`).
**Saída:** fluxo ponta a ponta validado com testes reais e navegador (desktop e celular).

## Fase 5 — Homologação MVP ✅ Concluída
- PWA instalável (`manifest.webmanifest`, ícones e metadados mobile).
- Aviso de fuso horário em viagem e bloco Privacidade/LGPD com exportação JSON para administradores.
- Cobertura dos 5 testes obrigatórios de `docs/SECURITY-LGPD.md` (incluindo `viewer` somente leitura e auditoria do bundle compilado `.next/static`).
- Documentação e checklist de pré-produção atualizados.
**Saída:** MVP Web/PWA homologado e pronto para decisão de deploy em produção ou evolução para Fase 6.

## Fase 6 — Evolução (Pós-MVP) ⏳ Não iniciada
- Checklist de rotina.
- Modo offline completo com fila persistente e sincronização.
- Relatórios semanal/mensal e exportação PDF.
- Agenda de consultas, vacinas e curvas de crescimento.
- Resumo assistido por IA (somente informativo, sem aconselhamento clínico).
- App nativo Android/iOS (Expo) com push nativo e publicação nas lojas.
