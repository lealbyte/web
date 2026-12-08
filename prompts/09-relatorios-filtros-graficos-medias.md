# PROMPT ANTIGRAVITY 09 — BABYCARE: RELATÓRIOS, FILTROS E GRÁFICOS

Leia `AGENTS.md`, PRD, arquitetura, segurança/LGPD, Design System e `docs/RELATORIOS-FILTROS-GRAFICOS-MEDIAS.md`.

Evolua o projeto existente. Não recrie o app nem apague dados.

Os gráficos atuais não exibem corretamente as informações. Primeiro reproduza o defeito e investigue consultas, escopo criança/família, filtros, agregações, timezone, valores numéricos, datas, escalas, dimensões do container, responsividade e atualização das séries. Apresente a causa raiz e plano antes de mudanças estruturais; aguarde aprovação.

Implemente filtro de data inicial/final (inclusivo), atalhos de período, seletor de criança, agrupamento dia/semana/mês e comparação com período anterior de mesma duração.

Dentro do filtro de categorias, oferecer “Todas” e multisseleção das sete macrocategorias: Sono, Alimentação, Fraldas, Banho e higiene, Medicação, Atividades e passeios, Saúde e observações. “Todas” seleciona as sete; selecionar uma categoria desmarca “Todas”; permitir qualquer combinação. Sincronizar todos os cards, tabelas e gráficos.

Corrigir os gráficos para mostrar datas ordenadas, eixos e unidades corretos, legendas, tooltips, títulos/período e estados loading/erro/vazio. Ajustar dimensões e responsividade mobile/desktop. Não misturar unidades incompatíveis, não tratar null como zero, não inventar dados e conferir totais dos gráficos contra tabelas/cards.

Criar relatórios de médias diárias por macrocategoria e detalhamento:
- Fraldas: cocô, xixi, xixi+cocô e fralda seca explicitamente registrada. Mostrar total e média/dia. Evitar dupla contagem de evento combinado. Dia sem registro não significa fralda seca.
- Alimentação: mamadeira/fórmula em ml total e média ml/dia; leite materno em mamadeira; peito em sessões/duração; sólidos/frutas em refeições; água em ml; outros. Nunca somar unidades diferentes. Exemplo de teste: 4.900 ml em 7 dias = 700 ml/dia, apenas se os dados reais sustentarem.
- Sono: duração total, média de horas/dia, sessões e duração média/sessão; separar cochilos/noite se disponível.
- Banho/higiene: total e média diária por tipo.
- Medicação: administrações por medicamento/dia, sem sugerir dose/tratamento.
- Atividades/passeios: total e média diária por tipo e duração quando houver.
- Saúde/observações: contagem por tipo e temperatura em gráfico separado em °C, sem diagnóstico.

Regra de média diária para contagens/volumes: total dividido pelo número de dias-calendário selecionados, incluindo dias sem registro. Mostrar total e número de dias. Distinguir ausência de registro de ausência confirmada do evento. Durações e quantidades devem permanecer em métricas separadas.

Oferecer modos Resumo, Por categoria, Evolução diária, Distribuição por tipo, Histórico detalhado, Comparativo e exportação CSV/PDF se suportada. Permitir abrir registros a partir de cards/pontos/barras.

Manter Design System BabyCare Colorido Premium, mobile-first e RLS por família. Testar filtros, período inclusivo, timezone, meia-noite, múltiplas crianças, unidades, eventos combinados, dias sem registros e responsividade. Os exemplos de 7 dias são dados sintéticos de teste, nunca dados reais. Executar lint, typecheck, testes e build e relatar o que foi efetivamente corrigido.
