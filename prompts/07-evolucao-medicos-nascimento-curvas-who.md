# PROMPT ANTIGRAVITY — BABYCARE: MÉDICOS, NASCIMENTO E CURVAS WHO POR MENINO/MENINA

Leia `AGENTS.md`, PRD, arquitetura, segurança/LGPD, Design System e `docs/ATUALIZACAO-CRESCIMENTO-NASCIMENTO-MEDICOS.md`.

Evolua o BabyCare existente sem recriar o projeto nem quebrar dados.

## Escopo
1. Cadastro de médicos: nome, CRM, UF, telefone e e-mail; especialidade, clínica e observações opcionais. Permitir editar/arquivar.
2. Vínculo opcional do médico com consulta/agendamento; selecionar cadastro existente ou criar novo sem perder o formulário.
3. Medidas de crescimento vinculadas a consulta ou avulsas com data. Campos: peso, comprimento/altura e perímetro cefálico. Aceitar registro parcial com ao menos uma medida.
4. Três gráficos WHO: peso por idade, comprimento/estatura por idade e perímetro cefálico por idade.
5. Dados de nascimento: hora, Apgar 1 e 5 minutos, perímetro cefálico, peso, comprimento, via de parto (vaginal espontâneo, fórceps, vácuo-extrator, cesárea, outro, não informado), data da alta e peso na alta.

## REQUISITO CRÍTICO — WHO DIFERENCIADO PARA MENINAS E MENINOS
No perfil da criança, exigir um campo explícito “Sexo de referência para curvas WHO”, com opções “Menina” e “Menino”, preenchido pelo responsável.

A aplicação deve:
- Se “Menina”: utilizar exclusivamente os datasets, tabelas LMS, curvas e parâmetros oficiais WHO para meninas em peso/idade, comprimento-estatura/idade e perímetro cefálico/idade.
- Se “Menino”: utilizar exclusivamente os datasets, tabelas LMS, curvas e parâmetros oficiais WHO para meninos nos mesmos três indicadores.
- Selecionar os parâmetros corretos por sexo + indicador + idade da medição.
- Não misturar dados de meninas e meninos; não usar curva unissex; não inferir sexo por nome, foto ou qualquer outro dado.
- Se o campo não estiver preenchido, não mostrar curvas nem percentis. Exibir: “Informe o sexo de referência para apresentar as curvas WHO corretamente.”
- Não usar a referência de um sexo como fallback para o outro.
- Identificar na legenda “Referência WHO — meninas” ou “Referência WHO — meninos”.

## Dados WHO e cálculos
Usar WHO Child Growth Standards oficiais para 0–60 meses:
- Weight-for-age: https://www.who.int/tools/child-growth-standards/standards/weight-for-age
- Length/height-for-age: https://www.who.int/tools/child-growth-standards/standards/length-height-for-age
- Head circumference-for-age: https://www.who.int/tools/child-growth-standards/standards/head-circumference-for-age

Importar e versionar os datasets oficiais de meninas e meninos. Implementar z-score/percentil usando parâmetros LMS oficiais correspondentes à combinação sexo + indicador + idade. Validar contra valores/tabelas oficiais e registrar versão, fonte, data de obtenção e checksum. Não extrair valores de imagens, não digitalizar gráficos, não estimar curvas e não usar fontes não oficiais sem validação.

Mostrar curvas z-score -3, -2, -1, 0, +1, +2, +3 quando suportadas pelos dados oficiais. Não extrapolar após 60 meses nem usar referência WHO 5–19 anos.

Para comprimento/altura, seguir a metodologia WHO sobre comprimento deitado e altura em pé, registrar a técnica em cada medição e aplicar a correção metodológica oficial quando cabível. Não aplicar correção de idade por prematuridade sem regra clínica aprovada.

Se os datasets oficiais de um sexo/indicador não estiverem disponíveis e validados, não improvisar nem usar o conjunto do outro sexo: informar a dependência e manter o gráfico indisponível até validação.

Os gráficos são ferramentas de acompanhamento, não diagnóstico. Exibir aviso de que a avaliação deve ser feita por profissional de saúde. Não gerar diagnóstico, prognóstico ou recomendação médica automática.

## Dados do nascimento
Adicionar ao cadastro da criança: hora do nascimento; Apgar 1 minuto (0–10); Apgar 5 minutos (0–10); perímetro cefálico ao nascer (cm); peso ao nascer (armazenar em gramas); comprimento ao nascer (cm); via de parto (vaginal espontâneo, vaginal instrumental por fórceps, vaginal instrumental por vácuo-extrator, cesárea, outro, não informado); data da alta hospitalar; peso na alta (armazenar em gramas). Manter a data de nascimento atual. Campos opcionais e validados; alta não pode ser anterior ao nascimento.

## Segurança e processo
- Inspecionar e reutilizar schema/entidades existentes; propor migrações incrementais.
- Aplicar RLS e isolamento por família; preservar auditoria.
- Respeitar permissões de pais, babás e cuidadores; não ampliar acesso a dados de saúde sem regra explícita.
- Manter Design System Colorido Premium.
- Não fazer deploy, mudanças destrutivas ou contratar serviços sem aprovação.

Primeiro inspecione o projeto e apresente plano, tabelas, telas, migrações e riscos. Aguarde aprovação antes de codificar. Após aprovação, implemente em fases, execute lint/typecheck/testes/build e informe o que foi realmente concluído.
