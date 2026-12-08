# BabyCare — Médicos, nascimento e curvas de crescimento WHO por sexo

## 1. Cadastro de médicos
Criar módulo Médicos com cadastro, edição, visualização e arquivamento.
Campos: nome completo (obrigatório), CRM (obrigatório), UF do CRM (obrigatório), telefone, e-mail, especialidade, clínica/local e observações (opcionais). Validar combinação CRM + UF. Não criar login para médicos nesta etapa.
Nas consultas/agendamentos, permitir selecionar médico cadastrado ou cadastrar novo sem perder os dados do formulário. Médico arquivado permanece no histórico, mas não deve ser opção padrão em novos agendamentos.

Modelo sugerido `doctors`: id, family_id, full_name, crm_number, crm_state, phone, email, specialty, clinic_name, notes, is_active, created_at, updated_at, created_by. Adicionar `doctor_id` opcional à entidade existente de consultas/agendamentos, sem duplicar tabelas já existentes.

## 2. Medidas de crescimento
Cada medição pode ser:
- Vinculada a uma consulta da criança, usando a data da consulta como padrão.
- Avulsa, informando somente a data da medição.

Campos: data obrigatória, hora opcional, peso (kg), comprimento/altura (cm), perímetro cefálico (cm), consulta opcional, médico opcional, observações, autor e timestamps. Permitir medidas parciais, desde que pelo menos uma medida esteja preenchida. Campo vazio nunca deve virar zero.

Registrar também o tipo de medida de comprimento/altura: comprimento deitado ou altura em pé. Manter unidades explícitas e precisão adequada.

## 3. Padrão WHO/OMS — curvas específicas para meninas e meninos

### Regra obrigatória de seleção por sexo
- O perfil da criança deve possuir um campo explícito de sexo de referência para as curvas WHO, com opções “Menina” e “Menino”, preenchido pelo responsável.
- A aplicação deve selecionar automaticamente, a partir desse campo, o conjunto oficial WHO correspondente: tabelas, parâmetros LMS, curvas e cálculo de z-score/percentil de meninas ou de meninos.
- **Nunca utilizar uma curva unissex, misturar os conjuntos, escolher o sexo por inferência do nome/foto ou usar a tabela de um sexo como fallback para o outro.**
- Se o sexo de referência não estiver informado, não desenhar curvas nem calcular percentis. Exibir mensagem: “Informe o sexo de referência para apresentar as curvas WHO corretamente.”
- Se houver necessidade de representar outra situação clínica ou identidade de gênero, não alterar silenciosamente a referência matemática. Manter o campo de referência do padrão separado e documentar que a escolha deve ser orientada pelo profissional de saúde.

### Indicadores e dados correspondentes
Implementar três gráficos separados, e cada um deve carregar a série WHO específica para o sexo selecionado:

1. **Peso por idade (kg)** — Weight-for-age, meninas ou meninos.
2. **Comprimento/estatura por idade (cm)** — Length/height-for-age, meninas ou meninos.
3. **Perímetro cefálico por idade (cm)** — Head circumference-for-age, meninas ou meninos.

Usar os padrões WHO Child Growth Standards de 0 a 60 meses completos. Não usar os padrões WHO 5–19 anos nem extrapolar após 60 meses.

### Fonte dos dados e cálculo
- Utilizar tabelas oficiais WHO e parâmetros LMS (L, M, S) correspondentes a cada indicador, sexo e idade.
- Não digitalizar gráficos de imagem, não estimar coordenadas visualmente, não usar tabelas de terceiros sem validação e não inventar curvas.
- O cálculo deve usar o conjunto correto de parâmetros para a combinação: sexo de referência + indicador + idade.
- Implementar o cálculo de z-score conforme a metodologia LMS oficial e converter para percentil de forma estatisticamente correta.
- Validar resultados de teste contra exemplos/valores publicados ou ferramentas/tabelas oficiais WHO. Registrar versão, arquivo-fonte, data de obtenção e checksum dos dados de referência.
- Curvas de referência: z-score -3, -2, -1, 0, +1, +2, +3 quando os dados oficiais permitirem; no mínimo -2, 0 e +2.
- A legenda deve identificar explicitamente “Referência WHO — meninas” ou “Referência WHO — meninos”, além do indicador, faixa etária e versão do padrão.
- Se não houver tabela oficial validada para sexo/indicador/idade, não substituir por outra. Exibir estado de indisponibilidade e explicar a dependência.

Fontes oficiais:
- WHO Child Growth Standards: https://www.who.int/tools/child-growth-standards
- Peso por idade: https://www.who.int/tools/child-growth-standards/standards/weight-for-age
- Comprimento/altura por idade: https://www.who.int/tools/child-growth-standards/standards/length-height-for-age
- Perímetro cefálico por idade: https://www.who.int/tools/child-growth-standards/standards/head-circumference-for-age

### Regras metodológicas
- Calcular a idade exata na data de cada medição usando data de nascimento e data da medição; respeitar a granularidade suportada pelas tabelas oficiais.
- Para comprimento/altura, seguir a metodologia WHO para comprimento deitado versus altura em pé e a correção indicada na transição de técnica. Guardar qual técnica foi usada em cada medição.
- Não misturar medidas de peso, altura/comprimento e perímetro cefálico no mesmo eixo ou escala.
- Mostrar pontos reais medidos; não apresentar pontos interpolados como se fossem medições.
- Não ligar lacunas longas de modo que sugira acompanhamento contínuo inexistente.
- Prematuridade: registrar se aplicável e idade gestacional em semanas + dias. Não aplicar idade corrigida automaticamente sem regra clínica aprovada. Se futuramente implementada, mostrar idade cronológica e corrigida separadamente, com método e período claramente documentados.

### Visualização
- Três gráficos separados por abas/cartões: peso, comprimento/altura e perímetro cefálico.
- Mostrar pontos reais sobre curvas WHO do sexo selecionado.
- Tooltip: data, idade na medição, valor, unidade, escore-z/percentil (se calculável), consulta/médico associado e autor.
- Histórico cronológico abaixo dos gráficos.
- Filtros 0–24 meses e 0–60 meses, respeitando a disponibilidade das referências.
- Incluir legenda, unidades, sexo de referência, faixa etária e versão da fonte.
- Aviso permanente: “As curvas são referências populacionais. A avaliação do crescimento deve ser feita por profissional de saúde, considerando a evolução e o contexto clínico.”

### Segurança clínica
Os gráficos são ferramentas de acompanhamento, não diagnóstico. Não classificar a criança como saudável/doente, não diagnosticar e não emitir recomendações médicas automáticas. Valores fora de faixa plausível devem solicitar conferência do dado, sem alarmismo ou diagnóstico.

## 4. Dados do nascimento no perfil da criança
Adicionar seção “Dados do nascimento”, mantendo a data de nascimento atual:
- Hora do nascimento (HH:mm).
- Apgar no 1º minuto (inteiro 0–10).
- Apgar no 5º minuto (inteiro 0–10).
- Perímetro cefálico ao nascer (cm).
- Peso ao nascer (armazenar em gramas; apresentar g ou kg).
- Comprimento ao nascer (cm).
- Via de parto: vaginal espontâneo; vaginal instrumental por fórceps; vaginal instrumental por vácuo-extrator; cesárea; outro; não informado.
- Data da alta hospitalar.
- Peso na alta (armazenar em gramas).

Campos opcionais. Validar Apgar 0–10, medidas positivas e data de alta não anterior ao nascimento. Não obrigar o usuário a inventar dados ausentes. Considerar tabela `baby_birth_details` ou campos na entidade existente, escolhendo a opção mais segura e sem duplicar atributos.

## 5. Segurança, privacidade e permissões
Aplicar isolamento por família/tenant e RLS nas tabelas novas/alteradas. Reutilizar papéis e permissões atuais; não ampliar acesso de babás/cuidadoras a dados de saúde sem regra explícita. Preservar autoria, timestamps e auditoria. Proteger telefone/e-mail dos médicos. Não enviar dados de saúde a analytics externos sem aprovação.

## 6. Critérios de aceite
1. Cadastrar/editar/arquivar médico com CRM e UF.
2. Selecionar médico em consulta/agendamento.
3. Registrar medidas vinculadas a consulta ou avulsas com data.
4. Exibir os três gráficos de crescimento.
5. Com sexo de referência “Menina”, carregar exclusivamente as tabelas WHO de meninas para os três indicadores.
6. Com sexo de referência “Menino”, carregar exclusivamente as tabelas WHO de meninos para os três indicadores.
7. Sem sexo de referência, bloquear curvas e percentis e solicitar preenchimento.
8. Z-score/percentil calculado com dados oficiais LMS correspondentes a sexo + indicador + idade.
9. Dados de nascimento cadastráveis e editáveis com validações.
10. Migração preserva dados existentes e RLS impede acesso entre famílias.
11. Nenhum diagnóstico ou recomendação clínica automática.

## 7. Fases
Fase 1: inspecionar projeto, schema e telas; apresentar plano e aguardar aprovação.
Fase 2: médicos, vínculo com consultas e dados do nascimento.
Fase 3: medidas avulsas/vinculadas e histórico.
Fase 4: importar e validar datasets WHO específicos de meninas e meninos; implementar cálculo LMS e gráficos.
Fase 5: testes mobile/desktop, segurança, regressão e build.

Imagens anexadas pelo usuário são referência visual apenas. Os valores e curvas devem vir dos datasets oficiais WHO.
