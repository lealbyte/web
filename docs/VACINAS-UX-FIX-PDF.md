# BabyCare — Vacinas: correção funcional e melhoria de UX

## Objetivo
Corrigir botões que não respondem, simplificar a tela, tornar o cadastro progressivo, abrir carteirinha/calendário sob demanda, melhorar foco e pré-preenchimento e gerar PDF profissional em A4 paisagem.

## 1. Diagnóstico dos botões
Reproduzir todas as ações em desktop e mobile. Inspecionar handlers, estado, rotas, overlays/z-index, elementos que interceptam clique, validação, loading/disabled e erros de console/rede. Corrigir a causa raiz, não apenas redesenhar. Cada ação deve apresentar feedback de sucesso/erro; em falha, preservar o que foi digitado.

## 2. Tela principal de Vacinas
Manter visual limpo e hierarquia clara. Mostrar:
- Cabeçalho “Vacinas” e criança ativa.
- Resumo compacto de próximas/pendentes e aplicações recentes.
- Ação principal “Registrar vacina”.
- Lista compacta de vacinas pendentes/próximas.
- Botões secundários “Carteirinha de vacinação” e “Calendário vacinal”.

Carteirinha e calendário não devem ficar expandidos na tela principal. Cada botão abre uma tela, painel ou modal próprio, com ação clara de voltar/fechar.

## 3. Cadastro progressivo
Ao clicar em “Registrar vacina”, exibir inicialmente somente os campos obrigatórios:
- Vacina aplicada (lista pesquisável baseada no catálogo aprovado).
- Dose, quando aplicável.
- Data da aplicação.

Os demais campos ficam recolhidos em uma seção “Mais informações”, por exemplo fabricante, lote, validade, local, profissional, próxima dose/data, observações e foto/anexo. Reutilizar os campos já existentes, sem descartar dados e sem criar obrigatoriedade artificial.

## 4. Foco e pré-preenchimento
- Abertura pelo botão geral: foco automático no primeiro campo “Vacina aplicada”.
- Abertura pelo card de vacina pendente/não aplicada: pré-selecionar a vacina daquele card.
- Pré-preencher dose somente quando a correspondência for inequívoca.
- Depois do pré-preenchimento, focar o primeiro campo ainda necessário sem apagar a vacina selecionada.
- Garantir foco e teclado adequados em dispositivos móveis.

## 5. Carteirinha e calendário
A carteirinha abre apenas pelo seu botão e mostra aplicações, doses, datas e outros dados efetivamente registrados.
O calendário abre apenas pelo seu botão e identifica claramente fonte e versão/data. Não assumir que o calendário SBIm 2021/2022 enviado anteriormente é vigente. Se não houver fonte atual aprovada/configurada, sinalizar a pendência; não inventar recomendações.

## 6. PDF
Adicionar “Exportar PDF” na carteirinha. Preferir A4 paisagem. Layout:
- Cabeçalho BabyCare, nome e data de nascimento da criança, data de emissão.
- Cards de resumo com números reais disponíveis.
- Histórico organizado por vacina, dose, data e status.
- Aplicadas e pendentes claramente separadas.
- Fabricante, lote, unidade e profissional somente quando registrados.
- Legenda, margens, paginação e cabeçalho repetido em páginas adicionais.
- Rodapé: documento reproduz os registros do BabyCare e não substitui carteira oficial nem orientação profissional.
- Verificar cortes, acentos, tabelas extensas e impressão. Omitir ou marcar “Não informado”; nunca inventar.

## 7. Design e acessibilidade
Manter BabyCare Colorido Premium, com cores vivas usadas com moderação, superfícies limpas, contraste, tipografia legível, botões com área de toque adequada, foco por teclado e estados loading/sucesso/erro/vazio/desabilitado. Manter menu inferior de cinco ícones.

## Critérios de aceite
1. Todos os botões funcionam em desktop e mobile.
2. Causa raiz dos cliques sem ação identificada e corrigida.
3. Tela principal não exibe carteirinha e calendário abertos.
4. Carteirinha e calendário abrem apenas sob demanda.
5. Cadastro mostra inicialmente apenas campos obrigatórios.
6. “Mais informações” inicia recolhido e expande/recolhe.
7. Botão geral foca “Vacina aplicada”.
8. Card pendente pré-seleciona vacina e foca o próximo campo necessário.
9. Salvar atualiza resumo, carteirinha e calendário sem duplicar aplicações.
10. PDF A4 paisagem é legível, paginado e sem cortes.
11. Fonte do calendário identificada; nenhum dado ou recomendação inventado.
12. Permissões e isolamento por família/criança preservados.

## Plano
Fase 1 diagnóstico; fase 2 tela e navegação; fase 3 formulário progressivo/foco; fase 4 PDF; fase 5 testes e QA. Não apagar registros, alterar calendário de referência ou fazer deploy sem autorização.
