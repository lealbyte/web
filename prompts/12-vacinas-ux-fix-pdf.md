# PROMPT ANTIGRAVITY 12 — BABYCARE: VACINAS, UX, BOTÕES E PDF

Leia `AGENTS.md`, PRD, arquitetura, Design System, segurança/LGPD e `docs/VACINAS-UX-FIX-PDF.md`.

A área de Vacinas tem botões que recebem clique mas não executam ação e a tela está visualmente poluída.

1. Reproduza todos os botões em desktop e mobile. Inspecione handlers, estado, rotas, overlays/z-index, elementos que interceptam clique, validações e erros. Identifique e corrija a causa raiz; não apenas redesenhe. Dê feedback de sucesso/erro e preserve os dados em falhas.
2. Simplifique a tela principal: criança ativa, resumo compacto, botão “Registrar vacina”, lista compacta de pendentes/próximas e botões “Carteirinha de vacinação” e “Calendário vacinal”.
3. Carteirinha e calendário devem abrir em telas/painéis próprios somente após clique. Não deixar ambos expandidos na tela principal.
4. No cadastro, mostrar inicialmente apenas vacina aplicada (lista pesquisável), dose quando aplicável e data da aplicação. Deixar fabricante, lote, validade, local, profissional, próxima dose, observações e anexos em “Mais informações”, recolhido por padrão. Reutilizar campos existentes sem criar obrigatoriedade artificial.
5. Ao abrir pelo botão geral, focar o campo “Vacina aplicada”. Ao abrir pelo card de vacina pendente, pré-selecionar a vacina correspondente e focar o primeiro campo ainda necessário. Pré-preencher dose apenas quando inequívoca. Garantir foco/teclado no mobile.
6. Na carteirinha, incluir “Exportar PDF” profissional, preferencialmente A4 paisagem, com cabeçalho BabyCare, identificação da criança, resumo em cards, histórico por vacina/dose/data/status, legenda, paginação e rodapé informando que o PDF reproduz registros do app e não substitui documento oficial/orientação profissional. Não inventar dados.
7. Identificar fonte e versão do calendário. Não assumir que o calendário SBIm 2021/2022 enviado anteriormente é vigente. Se não houver fonte atual aprovada, sinalizar a pendência.
8. Manter Design System BabyCare Colorido Premium, acessibilidade, menu inferior de cinco ícones, permissões e isolamento por família.

Primeiro apresente diagnóstico da causa raiz e plano. Depois implemente incrementalmente, sem apagar dados. Teste cliques, navegação, accordion, foco, pré-preenchimento, salvamento e PDF em desktop/mobile. Execute lint, typecheck, testes e build. Não faça deploy nem altere calendário de referência sem autorização.
