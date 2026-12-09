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

## Fase 5 — Homologação e Publicação MVP ✅ Concluída
- PWA instalável (`manifest.webmanifest`, ícones e metadados mobile).
- Aviso de fuso horário em viagem e bloco Privacidade/LGPD com exportação JSON para administradores.
- Cobertura dos 5 testes obrigatórios de `docs/SECURITY-LGPD.md` (incluindo `viewer` somente leitura e auditoria do bundle compilado `.next/static`).
- Produção configurada em Supabase `babycare-prod` (`sa-east-1`, 11 migrações aplicadas, Google OAuth + confirmação de e-mail) e publicada na Vercel (`https://web-swart-five-81.vercel.app`).
**Saída:** MVP Web/PWA homologado e publicado em produção.

## Identidade Visual Colorido Premium (Fases A–G) ✅ Concluída
- **Fase A:** Tokens oficiais (`#7C3AED`, `#A78BFA`, `#FB7185`, `#FACC15`, `#38BDF8`, `#34D399`), ícones Lucide arredondados, 15 componentes reutilizáveis em `apps/web/src/components/ui/`, `AppShell` responsivo e barra inferior de 5 posições (`Início`, `Diário`, `+ Registrar`, `Relatórios`, `Mais`).
- **Fase B (Telas 01–05):** Boas-vindas com ilustração vetorial, Login, Cadastro com papel/termos, Recuperação/Redefinição de senha, Convites e Bebês com edição inline real.
- **Fase C (Telas 06–07):** Dashboard com Card "Agora" dinâmico (dormindo ao vivo / acordado com última atividade / primeiro uso) e Seletor "O que vai registrar?" com atalho de sono em andamento.
- **Fase D (Telas 08–10):** Formulários dedicados de Sono (cronômetro ao vivo, modo manual com cálculo de duração, histórico de hoje), Alimentação (8 cartões visuais, stepper sem misturar unidades, lados de peito, aceitação visual) e Fralda (4 cartões de 1 toque, consistência informativa e assadura).
- **Fase E (Telas 11–14):** Formulários dedicados de Banho, Medicamento (rosa/roxo `#C026D3`, horário previsto e confirmação explícita obrigatória), Atividade/Passeio e Saúde/Observações (aviso não-médico, temperatura rápida, humor e chips de sintomas).
- **Fase F (Telas 15, 16 e 23):** Diário com calendário e filtros, Detalhe completo do evento com trilha de auditoria para administrador e Galeria privada agrupada por data com links assinados de 5 min.
- **Fase G (Telas 17, 18, 19, 24, 25 e 26):** Relatórios reais (`Hoje`, `Semana`, `Mês`) com gráficos SVG acessíveis e resumo textual, Família/Permissões com avatares circulares, Central Mais sem destinos vazios, Passagem de turno, Notificações e Perfil/LGPD.
**Saída:** todas as telas do MVP no padrão Colorido Premium testadas (`34/34` testes unitários + E2E desktop/celular) e enviadas para `origin/master`.

## Fase 6 / Fase H — Evolução (Pós-MVP) 🔄 Em andamento
- **Fase H — Etapa H1 (`0012`) ✅ Concluída (`babycare-dev` e `babycare-prod`):** Migração aditiva [`202612070012_post_mvp_care_records.sql`](../supabase/migrations/202612070012_post_mvp_care_records.sql) com as tabelas `baby_appointments`, `baby_vaccines` e `baby_growth_measurements`, RLS forçada (20 tabelas privadas validadas no teste estático), auditoria, idempotência e Realtime.
- **Fase H — Etapa H2 (Telas 20, 21 e 22) ✅ Concluída:** Agenda de consultas (`AppointmentsSection`), Vacinas com comprovante privado e aviso não-clínico (`VaccinesSection`) e Crescimento (`GrowthSection`), integrados na central `Mais` com `36/36` testes unitários e validação E2E desktop/celular.
- **Fase H — Etapa H3 (Produção) ✅ Concluída:** Migração `0012` aplicada no `babycare-prod` e código publicado em `origin/master` / Vercel (`https://web-swart-five-81.vercel.app`).
- **Pacote Médicos, Nascimento e Curvas Oficiais WHO 2006 por Sexo (`0013`) ✅ Concluída (`babycare-dev` e `babycare-prod`):**
  - **Migração `0013`:** [`202612080013_doctors_birth_details_growth_who.sql`](../supabase/migrations/202612080013_doctors_birth_details_growth_who.sql) (100% aditiva; `public.doctors`, `public.baby_birth_details`, `babies.who_reference_sex`, `doctor_id` em consultas/crescimento, `measured_time`, `height_measurement_method` e `appointment_id` em crescimento; RLS forçada em 22 tabelas privadas + ajuste de `write_audit_log()` para tabelas 1:1). Aplicada e validada em `babycare-dev` e `babycare-prod`.
  - **Médicos e Consultas:** CRUD completo com CRM + UF (27 UFs), arquivamento reversível, seleção de médico em consultas e cadastro rápido inline sem perda dos dados da consulta.
  - **Dados do Nascimento e Sexo de Referência WHO:** seção dedicada no cadastro do bebê (hora, Apgar 1º/5º min, peso/comprimento/PC ao nascer, 6 vias de parto, alta hospitalar validada no servidor `>=` nascimento, prematuridade/idade gestacional e campo explícito `Menina` / `Menino`).
  - **Crescimento vinculado ou avulso + 3 gráficos oficiais WHO 2006 (`0–60 meses`):** 6 datasets oficiais baixados diretamente de `cdn.who.int` com SHA-256 registrados em [`packages/domain/src/who/manifest.ts`](../packages/domain/src/who/manifest.ts), motor LMS oficial (`restricted tail` + ajuste de `0,7 cm` deitado/em pé sem alterar o valor salvo), bloqueio estrito quando o sexo WHO não está preenchido e `51/51` testes unitários + E2E Desktop/Mobile aprovados.
- **Ajustes Pós-MVP — Filtro Dinâmico WHO, CRM Opcional e Validade de Convites (`0014` e `0015`) ✅ Concluída (`babycare-dev` e `babycare-prod`):**
  - **Migração `0014`:** [`202612080014_optional_doctor_crm.sql`](../supabase/migrations/202612080014_optional_doctor_crm.sql) — torna CRM/UF opcionais no cadastro de médicos e adiciona janela dinâmica `0–60 meses` (padrão `0` até `idade atual + 1 mês`) nos 3 gráficos oficiais WHO 2006.
  - **Migração `0015`:** [`202612080015_invitation_validity_30d_indefinite.sql`](../supabase/migrations/202612080015_invitation_validity_30d_indefinite.sql) — adiciona opções de validade de `30 dias` e `Indefinido` (`expires_at IS NULL`) nos convites da família.
- **Módulo de Vacinação v2 + Menu `Saúde` em Destaque (`0016`) ✅ Concluída (`babycare-dev` e `babycare-prod`):**
  - **Menu `Saúde`:** promovido à barra inferior Mobile (`Início · Diário · + Registrar · Saúde · Mais`) e barra lateral Desktop (`Início · Diário · Saúde · Relatórios · Mais`), reunindo `Vacinas`, `Crescimento`, `Consultas` e `Médicos`; `Relatórios` destacado em 1 toque dentro de `Mais` no Mobile.
  - **Migração `0016`:** [`202612080016_vaccination_module_v2.sql`](../supabase/migrations/202612080016_vaccination_module_v2.sql) (100% aditiva; `babies.preferred_vaccine_schedule`, campos estruturados em `baby_vaccines`, `baby_vaccine_attachments` e `vaccination_reminder_preferences` com RLS forçada em 24 tabelas privadas, auditoria e Realtime).
  - **Motor Oficial PNI 2026 & SBIm 2026/2027:** catálogo normalizado com 28 imunobiológicos distinguindo valências e calendários independentes/versionados em `packages/domain/src/vaccines/`, cálculo automático por data de nascimento, alertas preventivos não bloqueantes de duplicidade e intervalo mínimo, e garantia de nunca marcar vacina prevista como aplicada sem confirmação explícita.
  - **Experiência Completa:** painel resumo clicável, formulário guiado com doses históricas anteriores à conta, **Carteirinha Digital** (agrupada por vacina e cronológica, atalho em `Mais → Bebês`, seção separada `NÃO APLICADAS`, exportação local PDF 1.4 e impressão A4 sem links públicos) e **Lembretes de vacinação** configuráveis por responsável e criança.
- **Evolução de Relatórios, Filtros, Gráficos e Médias Diárias ✅ Concluída (`babycare-dev` e `babycare-prod`):**
  - **Destaque de `Relatórios`:** promovido no menu `Mais` (Mobile) para um cartão principal próprio fora e acima de `Mais e Configurações` (mantido na barra lateral de 1º nível no Desktop).
  - **Filtros globais sincronizados:** data inicial/final inclusivas com validação no fuso da família, atalhos (`Hoje`, `Últimos 7 dias`, `Últimos 30 dias`, `Mês atual`, `Mês anterior`, `Personalizado`), seletor de criança, multisseleção `Todas` + 7 macrocategorias, agrupamento (`Dia | Semana | Mês`), comparativo com período anterior equivalente e consulta paginada no Supabase (RLS).
  - **Motor analítico puro (`packages/domain/src/reports/`):** rateio de sono atravessando meia-noite por dia civil, separação estrita de unidades (`ml`, `g`, `oz`, `porções`, `h/min`, `°C`, contagens), médias diárias sobre dias-calendário sem transformar dias sem registro em fralda seca ou zero confirmado.
  - **Gráficos corrigidos, análises e exportação:** gráficos SVG responsivos (`ResizeObserver`) com eixo Y/unidade, eixo X legível, linha de média, legenda, tooltip interativo com clique para histórico, gráfico separado de temperatura em `°C`, detalhamento de fraldas/alimentação/sono/banho/medicação/atividades/saúde, comparativo de períodos, histórico ordenável e exportação local **CSV** e **PDF** (LGPD).
- **Edição Completa de Registros Existentes e Histórico de Revisões (`0017`) ✅ Concluída (`babycare-dev` e `babycare-prod`):**
  - **Migração `0017`:** [`202612080017_record_editing_and_revisions.sql`](../supabase/migrations/202612080017_record_editing_and_revisions.sql) (100% aditiva; coluna `updated_by` em Saúde, trigger de imutabilidade de autoria/criação/escopo `protect_immutable_record_fields`, endurecimento de RLS nas 5 tabelas satélite, tabela imutável `baby_event_revisions` com RLS forçada em 25 tabelas privadas, auditoria enriquecida e RPC atômica `update_baby_event` com lock otimista `40001`).
  - **Rotina (7 categorias):** edição in-loco no `QuickEventSheet` preservando identidade/autor original, exibição de `Registrado por`, `Editado por` e `Histórico de alterações` (`antes → depois`) na timeline e modal de detalhe, gerenciamento de fotos privadas na edição, edição direta em `Relatórios → Histórico` e sincronização em tempo real de Dashboard, timeline e gráficos.
  - **Saúde (`Consultas`, `Crescimento` e `Vacinas`):** edição in-loco com confirmação antes de descartar alterações não salvas, lock otimista, recálculo automático das curvas oficiais OMS 2006 (`WhoGrowthCharts`) e alinhamento completo em Vacinas (Calendário, Carteirinha Digital e Histórico aplicado).
  - **Qualidade e Segurança:** `pnpm verify` (`18` arquivos / `74` testes unitários e estáticos), suíte ao vivo de isolamento RLS/permissões/imutabilidade/concorrência (`rls_live_isolation.test.ts` em `babycare-dev`) e E2E Desktop/Mobile validados.
- **Crescimento — Painel “Detalhes da medição” e Variações (Deltas) ✅ Concluída (`babycare-dev`, aguardando publicação):**
  - **Domínio puro (`packages/domain/src/growth/deltas.ts`):** ordenação cronológica determinística por data/hora real da medição, isolamento estrito por `baby_id`, comparação individual de peso, altura/comprimento e perímetro cefálico contra a última medição anterior válida de cada indicador, sem inventar zeros, sem interpolar e sem auto-comparação (`12` novos testes unitários).
  - **Painel abaixo do gráfico WHO (`WhoGrowthCharts.tsx`):** seleção por toque/clique/teclado com destaque visual, cabeçalho completo (data, idade na medição, origem consulta vs. medição avulsa, profissional e autor), cards descritivos de evolução com valor atual, valor anterior + data individual, diferença absoluta com sinal/unidade e indicador neutro de aumento/redução/sem alteração, claramente separado do bloco **Referência OMS (WHO)** (escore-z/percentil) e sem juízo clínico.
- **Vacinas — Correção de Botões, Tela Limpa, Cadastro Progressivo com Foco e PDF A4 Paisagem ✅ Concluída (`babycare-dev`, aguardando publicação):**
  - **Causa raiz corrigida:** formulários de vacina e painel de lembretes passaram a abrir em modal/sheet dedicado (`z-50` acima da barra inferior `z-40`), com erro de validação inline no modal e fechamento automático de painéis conflitantes — eliminando cliques sem ação visível em desktop e mobile.
  - **Tela principal enxuta e abertura sob demanda:** visão inicial (`overview`) exibe apenas criança ativa, ação principal `Registrar vacina`, resumo compacto clicável, lista compacta de pendentes/próximas, aplicações recentes e botões `Carteirinha de vacinação` e `Calendário vacinal`, que abrem seus painéis dedicados com `Voltar para Vacinas` e identificação explícita da fonte oficial (`PNI 2026` / `SBIm 2026/2027`).
  - **Cadastro progressivo com foco inteligente:** mostra inicialmente apenas `Vacina aplicada`, `Dose` e `Data da aplicação`, com demais campos opcionais recolhidos em `Mais informações`; abertura geral foca `Vacina aplicada` e abertura por card pendente pré-seleciona a vacina, preenche dose apenas quando inequívoca e foca o próximo campo necessário.
  - **Exportar PDF A4 paisagem (`842 × 595`):** PDF local e impressão A4 paisagem com cabeçalho BabyCare, cards de resumo reais, tabelas estruturadas com cabeçalho repetido em páginas extras, separação estrita entre aplicadas e `NÃO APLICADAS`, legenda e rodapé legal obrigatório.
- **Próximas evoluções opcionais (não iniciadas):**
  - Checklist de rotina e modo offline completo com fila persistente.
  - Resumo assistido por IA (somente informativo, sem aconselhamento clínico).
  - App nativo Android/iOS (Expo) com push nativo e publicação nas lojas.


