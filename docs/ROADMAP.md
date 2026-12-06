# Roadmap de entrega

## Fase 0 — Planejamento
- Ler PRD e arquitetura.
- Confirmar stack e estrutura.
- Criar backlog e critérios de aceite.
- Identificar serviços, contas e custos.
**Saída:** plano aprovado, sem implementação prematura.

## Fase 1 — Fundação
- Criar estrutura do projeto.
- Configurar lint, typecheck, testes e CI.
- Criar projeto Supabase após autorização do usuário.
- Configurar variáveis sem versionar segredos.
- Criar migrations iniciais.
**Saída:** aplicação inicia e conecta ao backend de desenvolvimento.

## Fase 2 — Identidade e família
- Auth e Google OAuth.
- Perfil.
- Família.
- Convites.
- Participantes e permissões.
- Testes de isolamento/RLS.
**Saída:** pai convida babá e acesso fica corretamente limitado.

## Fase 3 — Bebês e eventos
- Cadastro multibebê.
- Sono.
- Alimentação.
- Fraldas.
- Banho/atividade/observação.
- Auditoria.
**Saída:** CRUD real, validações e testes.

## Fase 4 — Experiência diária
- Dashboard.
- Linha do tempo.
- Fotos privadas.
- Realtime.
- Notificações para pais.
**Saída:** fluxo ponta a ponta em dois dispositivos.

## Fase 5 — Homologação MVP
- Testes E2E.
- Testes de segurança.
- Testes responsivos.
- Revisão de acessibilidade.
- Correções e documentação.
**Saída:** checklist de homologação concluído.

## Fase 6 — Evolução
- Passagem de turno.
- Offline.
- Relatórios.
- Agenda, vacinas e crescimento.
- Resumo com IA.
- Preparação de publicação nas lojas.
