# BabyCare — Evolução dos Relatórios, Filtros e Gráficos

## Objetivo
Corrigir os gráficos atuais (dados, agregações, escalas, eixos, dimensões e responsividade) e ampliar consultas com filtros e médias por dia. Evoluir o projeto existente, preservando dados.

## Sete macrocategorias
Mapear os tipos já existentes, sem duplicar eventos:
1. Sono.
2. Alimentação (peito, leite materno, mamadeira/fórmula, sólidos/frutas, água e outros).
3. Fraldas (xixi, cocô, xixi+cocô, fralda seca/sem ocorrência explicitamente registrada).
4. Banho e higiene.
5. Medicação.
6. Atividades e passeios.
7. Saúde e observações (temperatura e demais registros existentes).
Crescimento, vacinação e consultas podem ter relatórios próprios; não forçar essas entidades nas sete categorias. Reutilizar IDs/tipos existentes e documentar o mapeamento.

## Filtros globais
Adicionar:
- Data inicial e data final com date picker; ambos os dias inclusos.
- Atalhos: hoje, últimos 7 dias, últimos 30 dias, mês atual, mês anterior e personalizado.
- Criança, quando houver mais de uma.
- Multisseleção de categorias: “Todas” + as sete macrocategorias.
- Agrupamento: dia, semana ou mês.
- Comparação com período anterior de mesma duração.

Comportamento: “Todas” seleciona as sete; marcar categoria individual desmarca “Todas”; marcar “Todas” limpa seleções individuais. Permitir qualquer combinação. Todos os cards, tabelas e gráficos devem respeitar os mesmos filtros. Mostrar filtros ativos e permitir limpar. Validar início <= fim. Usar fuso horário da família, sem deslocar eventos por UTC. Sessões de sono que cruzam meia-noite precisam de regra consistente e documentada.

## Correção obrigatória dos gráficos
Antes de alterar o visual, reproduzir e diagnosticar a causa raiz:
- consulta e escopo da criança/família;
- filtros aplicados antes da agregação;
- timestamps e timezone;
- valores numéricos versus strings;
- datas ordenadas no eixo X;
- domínio, unidade e escala do eixo Y;
- container sem largura/altura ou medição prematura;
- responsividade, overflow, clipping, labels, tooltip e legenda;
- atualização das séries após mudança de filtro.

Requisitos visuais: largura responsiva e altura mínima; eixo X legível; eixo Y numérico com unidade; título e subtítulo com período; legenda clara; tooltip com data, tipo, valor e unidade; estados de loading/erro/sem dados; cores consistentes com BabyCare Colorido Premium, acessíveis e acompanhadas por texto/ícone. Não misturar unidades incompatíveis no mesmo eixo, não tratar null como zero e não inventar pontos para preencher lacunas. Valores dos gráficos devem conferir com tabelas e cards.

## Médias diárias
Criar seção “Médias por dia”, com total do período, média diária, unidade, detalhamento por tipo e mini tendência.
Para contagens e volumes comparáveis: média diária = total do intervalo / número de dias-calendário selecionados, incluindo dias sem registro. Mostrar total e quantidade de dias. Um dia sem registro não significa ausência confirmada do evento.
Durações devem ser separadas de contagens. Quantidades só podem ser somadas quando tiverem a mesma unidade e significado. Não somar ml, minutos, quantidade de eventos e temperatura.

### Fraldas
Exibir total e média diária para:
- Cocô.
- Xixi.
- Xixi + cocô.
- Fralda seca/sem ocorrência explicitamente registrada.
Exemplo de teste em 7 dias: cocô 2/dia, xixi 4/dia, fralda seca 1/dia. Se xixi+cocô for um evento combinado, contar uma troca no total e não duplicar em xixi e cocô. Só contar fralda seca quando houver registro explícito; dia sem evento não é fralda seca.

### Alimentação
Detalhar:
- Mamadeira/fórmula: ml total e média ml/dia.
- Leite materno em mamadeira: ml total e média ml/dia.
- Peito: número de sessões e duração total/média, quando informadas.
- Frutas/sólidos: número de refeições; quantidades apenas com unidade comparável.
- Água: ml total e média ml/dia.
- Outros: contagem e dados disponíveis.
Exemplo de teste: 4.900 ml em 7 dias = 700 ml/dia. Só apresentar se os volumes estiverem registrados. Não somar ml com minutos de amamentação ou porções de sólidos.

### Sono
Duração total, média de horas/dia, número de sessões, duração média/sessão e separação cochilos/sono noturno quando disponível. Para métricas diárias, definir rateio de sessões que atravessam meia-noite, preservando a sessão original.

### Banho e higiene
Total e média diária por tipo de evento existente.

### Medicação
Número de administrações por medicamento e por dia; dose/unidade somente se registrada. Não sugerir dose ou tratamento.

### Atividades e passeios
Total e média diária por tipo; duração quando disponível.

### Saúde e observações
Quantidade por tipo; temperatura em gráfico separado com unidade °C. Não emitir diagnóstico nem classificação clínica automática.

## Relatórios e consultas mais ricas
Oferecer modos:
1. Resumo geral.
2. Por macrocategoria.
3. Evolução diária.
4. Distribuição por tipo.
5. Histórico detalhado (data/hora, tipo, valor, observação, autor).
6. Comparativo entre períodos equivalentes.
7. Exportação CSV e PDF, se suportada.
Permitir clicar em cards/barras/pontos para abrir os registros correspondentes; trocar métrica; agrupar dia/semana/mês; ordenar tabelas.

## Critérios de aceite
1. Período inicial/final inclusivo e validado.
2. “Todas” e multisseleção das sete categorias funcionando.
3. Todos os componentes sincronizados aos filtros.
4. Eixos, datas, unidades, legendas e tooltips legíveis em mobile/desktop.
5. Gráfico, cards e tabela apresentam totais consistentes.
6. Unidades incompatíveis nunca são somadas ou plotadas no mesmo eixo.
7. Fraldas detalha cocô, xixi, combinado e fralda seca sem dupla contagem.
8. Alimentação mostra médias por tipo/unidade; 700 ml/dia somente se sustentado pelos registros.
9. Dias sem registro entram no denominador, mas não viram eventos “sem ocorrência”.
10. Dados ausentes não são transformados em zero.
11. Múltiplas crianças e isolamento por família respeitados.
12. Exemplos de 7 dias são fixtures de teste, nunca dados reais.

## Implementação
Fase 1: reproduzir defeito e apresentar diagnóstico da causa raiz, telas, componentes e consultas. Aguardar aprovação.
Fase 2: filtros de período, criança e multisseleção.
Fase 3: correção de agregações, escalas, dimensões e responsividade.
Fase 4: médias por macrocategoria e detalhamento por tipo.
Fase 5: comparação, histórico, exportação e QA.
Executar lint, typecheck, testes e build. Preservar dados e não fazer deploy sem autorização.
