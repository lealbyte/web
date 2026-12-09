# BabyCare — Detalhamento da evolução entre medidas de crescimento

## Objetivo
Na tela Crescimento, quando o usuário selecionar um ponto/marcação do gráfico, exibir logo abaixo do gráfico um painel com os detalhes daquela medição e a variação em relação à medição anterior para os três indicadores: peso, altura/comprimento e perímetro cefálico.

## Interação
- Cada ponto do gráfico deve ser selecionável por toque/clique e acessível por teclado.
- Destacar visualmente o ponto selecionado.
- Logo abaixo do gráfico, mostrar o painel “Detalhes da medição”.
- O painel deve refletir a data/ponto selecionado; ao selecionar outro ponto, atualizar o painel sem recarregar a tela.
- Se houver gráficos separados por indicador, a seleção de uma data deve buscar as três medidas registradas naquela mesma consulta/data, sem assumir que todas foram medidas se algum valor estiver ausente.
- Se o usuário selecionar um ponto de uma série específica, indicar claramente qual ponto foi selecionado e apresentar as três variações quando houver dados comparáveis.

## Conteúdo do painel
Cabeçalho:
- Data da medição selecionada.
- Idade da criança na data da medição (calculada a partir da data de nascimento e data da medição).
- Origem/contexto da medição, se registrado (ex.: consulta médica ou medição avulsa).
- Profissional/consulta vinculada, se houver.

Para cada um dos três indicadores, apresentar:
1. Medida atual e unidade.
2. Medida anterior usada na comparação e sua data.
3. Diferença absoluta entre atual e anterior.
4. Indicador visual de aumento, redução ou sem alteração.

Exemplos de apresentação:
- Peso: 7,80 kg | anterior: 7,50 kg em 10/11 | variação: +0,30 kg.
- Altura: 68,0 cm | anterior: 67,0 cm em 10/11 | variação: +1,0 cm.
- Perímetro cefálico: 43,5 cm | anterior: 43,0 cm em 10/11 | variação: +0,5 cm.

Os números acima são apenas exemplos de interface, não valores reais nem referência clínica.

## Regras de cálculo
- Comparar cada indicador com o registro anterior mais recente que contenha valor válido para aquele mesmo indicador, anterior cronologicamente à medição selecionada.
- Não exigir que os três indicadores tenham sido medidos na mesma consulta anterior. A data da medição anterior pode variar por indicador e deve ser exibida individualmente.
- Diferença = valor selecionado - valor anterior.
- Manter precisão decimal armazenada; formatar a exibição conforme unidade e precisão adequada, sem arredondamento prematuro.
- Peso: apresentar em kg (ou unidade original convertida de forma consistente, se o sistema suportar gramas).
- Altura/comprimento e perímetro cefálico: apresentar em cm.
- Aumento é diferença positiva; redução é negativa; igualdade é sem alteração.
- Não converter diferença em percentual por padrão. Se futuramente for adicionado percentual, mostrar também o valor absoluto.
- Não comparar medições de crianças diferentes.
- Ordenar por data/hora real da medição, não pela data de criação do registro.
- Se duas medidas ocorrerem no mesmo dia, usar data/hora para determinar a ordem; se não houver horário, usar critério estável e documentado e não comparar o registro consigo mesmo.
- Não interpolar nem estimar valores ausentes.

## Ausência de dados e casos especiais
- Sem medição anterior válida: mostrar “Primeira medição registrada — ainda não há comparação”.
- Indicador não preenchido na medição selecionada: mostrar “Não informado nesta medição”.
- Sem valor anterior para um indicador, mesmo que exista anterior para os outros: mostrar “Sem medição anterior para comparar” apenas naquele indicador.
- Se a diferença for negativa, mostrar redução com sinal negativo; não tratar automaticamente como problema.
- Se houver correção/edição de uma medição antiga, recalcular as diferenças das medições seguintes afetadas e atualizar o gráfico/painel.
- Se a medição for excluída conforme permissões, recalcular a comparação da próxima medição.
- Evitar linguagem de diagnóstico ou classificação clínica com base apenas na diferença.

## WHO / curvas de crescimento
- Manter as curvas de referência da OMS/WHO já especificadas no projeto, considerando sexo e idade conforme o cadastro da criança.
- O painel de variação entre duas medidas é uma informação descritiva e distinta da posição da criança nas curvas WHO.
- Não inferir que aumento/redução é saudável ou preocupante apenas pelo delta.
- Se a tela já apresentar escore-z/percentil, mantê-lo separado e claramente identificado como referência WHO.

## Critérios de aceite
1. Selecionar qualquer ponto mostra o detalhe imediatamente abaixo do gráfico.
2. O painel exibe peso, altura/comprimento e perímetro cefálico, quando registrados.
3. Cada indicador compara com seu próprio registro anterior válido.
4. Mostra valor atual, valor anterior, data anterior e diferença com sinal/unidade.
5. Ausência de histórico ou dado ausente é tratada sem inventar zero.
6. Seleção de outro ponto atualiza os detalhes corretamente.
7. Editar ou excluir medida recalcula os deltas afetados.
8. O cálculo usa a data da medição e a mesma criança.
9. Visualização responsiva, acessível e alinhada ao Design System BabyCare Colorido Premium.
10. Não apresenta diagnóstico ou juízo clínico com base apenas na variação.

## Testes mínimos
- Primeira medição de cada indicador.
- Três indicadores com registros anteriores em datas diferentes.
- Um dos indicadores ausente na medição atual.
- Registro anterior ausente para somente um indicador.
- Aumento, redução e igualdade.
- Duas medições no mesmo dia.
- Edição de medição antiga e recálculo das posteriores.
- Crianças diferentes sem cruzamento de dados.
