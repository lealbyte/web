# PROMPT PARA ANTIGRAVITY — IMPLEMENTAR DESIGN SYSTEM E TELAS BABYCARE

Leia `AGENTS.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY-LGPD.md` e `docs/DESIGN-SYSTEM-E-TELAS.md`.

Objetivo: implementar a experiência visual BabyCare na direção **Colorido Premium**, com **barra inferior de cinco itens**, mantendo acessibilidade, consistência e responsividade.

## Referências visuais
Use as imagens em `references/` como inspiração visual de layout, hierarquia, paleta, ícones e composição. Não copie erros ou textos deformados que eventualmente apareçam em imagens geradas. Os documentos de especificação são a fonte de verdade para textos, regras e comportamento.

## Antes de codificar
1. Inspecione o workspace e identifique a stack realmente configurada.
2. Apresente plano de implementação, componentes reutilizáveis e arquivos que serão criados.
3. Aponte divergências entre stack existente e proposta; não substitua tecnologias sem explicar e pedir aprovação.
4. Não conecte serviços pagos nem faça deploy.
5. Não utilize imagens reais de crianças. Use ilustrações, placeholders ou imagens fictícias adequadas.

## Implementação visual
1. Criar tokens de cor, tipografia, espaçamento, raio, sombra e estados.
2. Criar componentes compartilhados: AppShell, BottomNavigation, BabySwitcher, FamilyHeader, ActivityQuickAction, SummaryCard, EventTimelineItem, FormField, PhotoUploader, EmptyState, LoadingState, ErrorState e SyncStatus.
3. Implementar navegação inferior com cinco itens: Início, Diário, Registrar (ação central), Relatórios e Mais.
4. Implementar as telas descritas no documento, organizando a entrega em etapas.
5. Garantir que todas as ações e botões tenham comportamento real quando o backend estiver conectado; se ainda não estiver, deixar claramente identificada a dependência e não simular persistência.
6. Manter labels e acessibilidade; ícones devem ter texto associado.
7. Criar variantes mobile, tablet e desktop.
8. Não usar apenas cor para diferenciar categorias ou estados.
9. Formulários devem validar dados e apresentar mensagens claras.
10. Não implementar funcionalidades médicas de diagnóstico, recomendação ou prescrição.

## Ordem de implementação sugerida
Fase A: Design tokens, tipografia, componentes, navegação e shell responsivo.
Fase B: Login, criar conta, família, convites, seleção e cadastro de bebê.
Fase C: Dashboard e seletor de atividade.
Fase D: Sono, alimentação e fralda.
Fase E: Banho, medicamento, atividade e observação.
Fase F: Diário, detalhe do evento e fotos.
Fase G: Relatórios, Família/Permissões e Mais.
Fase H: Agenda, vacinas, crescimento, galeria, passagem de turno e configurações.

O MVP deve priorizar A–F e os fluxos essenciais. Funcionalidades posteriores devem aparecer como “planejadas” ou não aparecer, nunca como botões sem ação.

## Testes e validação
- Executar lint, typecheck, testes e build.
- Validar navegador em viewport mobile e desktop.
- Verificar barra inferior, formulários, estados vazios e erros.
- Testar teclado, foco e contraste.
- Testar autorização no backend quando conectado.
- Não afirmar que sincronização, push, upload ou login funcionam antes de integrar e testar serviços reais.

Ao final de cada fase, informe arquivos alterados, telas implementadas, testes executados, limitações e decisões pendentes. Aguarde aprovação antes da próxima fase.
