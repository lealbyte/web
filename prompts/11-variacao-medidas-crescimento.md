# PROMPT ANTIGRAVITY 11 — BABYCARE: VARIAÇÃO ENTRE MEDIDAS DE CRESCIMENTO

Leia `AGENTS.md`, PRD, arquitetura, Design System e `docs/DETALHE-VARIACAO-CRESCIMENTO.md`.

Na tela Crescimento, quando o usuário selecionar uma marcação/ponto do gráfico, exiba imediatamente abaixo dele um painel “Detalhes da medição”.

O painel deve mostrar a medição selecionada e, para os três indicadores — peso, altura/comprimento e perímetro cefálico — mostrar:
- valor atual e unidade;
- valor da medição anterior usada na comparação;
- data dessa medição anterior;
- diferença absoluta entre as duas, com sinal (+/-) e unidade;
- indicação visual discreta de aumento, redução ou sem alteração.

Compare cada indicador com o registro anterior mais recente que tenha valor válido para aquele indicador. As datas anteriores podem ser diferentes entre peso, altura e perímetro cefálico; mostrar a data individualmente. Fórmula: valor atual menos valor anterior.

Se não existir medição anterior, mostrar “Primeira medição registrada — ainda não há comparação”. Se um indicador não tiver valor na medição selecionada, mostrar “Não informado nesta medição”. Nunca tratar ausência como zero ou estimar/interpolar dados.

Ao selecionar outro ponto, atualizar o painel imediatamente. Ordenar pela data/hora da medição, não pela criação do registro. Não cruzar dados entre crianças.

Se uma medição antiga for editada ou excluída, recalcular os deltas das medições posteriores afetadas e atualizar o gráfico. Manter a referência WHO/OMS por sexo e idade já prevista no projeto, mas separar claramente o delta descritivo da posição nas curvas WHO. Não emitir diagnóstico nem dizer que uma variação é saudável/preocupante apenas pelo delta.

Siga o documento de especificação para critérios de aceite e testes. Preserve o Design System BabyCare Colorido Premium e a responsividade mobile-first. Primeiro inspecione o componente e modelo de crescimento existentes; apresente o plano técnico e depois implemente sem apagar dados. Execute lint, typecheck, testes e build.
