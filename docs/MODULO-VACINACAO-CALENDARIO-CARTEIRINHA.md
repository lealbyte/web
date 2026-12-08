# BabyCare — Módulo de Vacinação, Calendário Vacinal e Carteirinha Digital

**Versão:** 1.0  
**Design:** Colorido Premium  
**Escopo:** evolução do projeto existente; não recriar o app.

## 1. Objetivo

Reestruturar o controle de vacinas para que a família consiga:
- Consultar o calendário vacinal adequado à criança e à fonte selecionada.
- Visualizar vacinas previstas por idade e doses.
- Identificar visualmente vacinas pendentes, próximas do período recomendado, em atraso ou registradas como aplicadas.
- Registrar uma aplicação escolhendo opções pré-cadastradas, evitando digitação livre.
- Manter uma Carteirinha de Vacinação digital com histórico, comprovantes e dados da aplicação.
- Consultar a origem e a versão do calendário utilizado.

## 2. Referências e versões dos calendários

O módulo deve suportar calendários independentes, sem misturar recomendações:
1. **PNI / Ministério da Saúde — Calendário Nacional de Vacinação do Brasil** (padrão inicial para calendário público).
2. **SBIm — Sociedade Brasileira de Imunizações** (calendário privado/complementar).
3. Futuramente, calendários especiais por condição clínica, prematuridade ou orientação médica, somente com fonte validada.

Fontes oficiais consultadas para orientar esta especificação:
- Ministério da Saúde — Calendário Nacional de Vacinação: https://www.gov.br/saude/pt-br/vacinacao/calendario
- Ministério da Saúde — Calendário Nacional de Vacinação da Criança 2026: https://www.gov.br/saude/pt-br/vacinacao/arquivos/calendario-nacional-de-vacinacao-crianca/view
- Ministério da Saúde — Calendário Técnico Nacional de Vacinação: https://www.gov.br/saude/pt-br/composicao/svsa/pni/calendario-tecnico
- Ministério da Saúde — Instrução Normativa do Calendário Nacional 2026: https://www.gov.br/saude/pt-br/vacinacao/publicacoes/instrucao-normativa-que-instrui-o-calendario-nacional-de-vacinacao-2026.pdf/view
- SBIm — Calendários de vacinação: https://www.sbim.org.br/calendario-de-vacinacao

**Importante sobre as imagens anexadas:** duas imagens mostram um calendário SBIm 2021/2022. Usar somente como referência visual/estrutural histórica, nunca como regra atual de doses. A fonte atual SBIm deve ser obtida no portal oficial e versionada. A foto do receituário/lista de vacinas é um exemplo de formulário e de itens marcados, não comprova que as vacinas foram aplicadas. Não importar marcações manuscritas como aplicações confirmadas.

## 3. Seleção do calendário por família/criança

Criar configuração no perfil da criança ou em Preferências de vacinação:
- Calendário principal: PNI Brasil ou SBIm.
- Permitir visualizar o calendário alternativo em separado.
- Exibir claramente o selo/nome da fonte em todas as telas: “PNI — Ministério da Saúde” ou “SBIm”.
- Não somar automaticamente doses de calendários diferentes.
- Não recomendar que a família escolha um calendário sem orientação: explicar que o PNI representa o calendário público e SBIm apresenta recomendações da sociedade científica, incluindo vacinas disponíveis em serviços privados.
- Registrar versão, ano, data de publicação, data de atualização e URL da fonte para cada conjunto de regras.
- Quando uma nova versão oficial for publicada, disponibilizar atualização controlada, com histórico e confirmação; nunca alterar silenciosamente a interpretação de registros antigos.

O sistema deve manter uma camada de dados estruturada para calendário, separada do código da interface. Não codificar idades/doses fixas diretamente em componentes.

## 4. Tela inicial — Visão geral de vacinação

Criar uma tela “Vacinas” com:
- Resumo de situação: Aplicadas, Próximas, Pendentes e Em atraso/fora da janela recomendada.
- Próxima vacina prevista, com nome, dose e janela de idade/data.
- Lista agrupada por fase de vida/idade (ao nascer, 2 meses, 3 meses, 4 meses etc., conforme calendário vigente).
- Filtro por status, vacina, período e calendário.
- Ação principal “Registrar aplicação”.
- Ação “Ver carteirinha”.
- Ação “Ver calendário completo”.

### Status e cores
Manter acessibilidade; não depender apenas da cor:
- **Aplicada:** ícone de check + texto “Aplicada”.
- **Próxima:** ícone de calendário + texto “Próxima”.
- **No período recomendado:** destaque visual “No período”.
- **Pendente:** texto “Pendente”.
- **Em atraso / janela encerrada:** texto explicativo “Data recomendada passou — conferir atualização do esquema”; não afirmar automaticamente que a dose foi perdida.
- **Revisão necessária:** aplicação lançada com dados insuficientes, conflito de intervalo ou necessidade de avaliação profissional.
- **Não prevista neste calendário:** não exibir como pendência.

Não chamar uma dose de “atrasada” se o motor não tiver informação suficiente para determinar janela mínima/máxima. Não concluir que uma dose é inválida apenas por ter sido aplicada fora da data ideal. Esquemas de recuperação devem seguir instruções oficiais e, em caso de dúvida, avaliação profissional.

## 5. Calendário vacinal por idade

Exibir uma linha do tempo/calendário com:
- Idade recomendada (idade inicial e, quando aplicável, janela mínima/máxima).
- Nome da vacina.
- Número/ordem da dose (dose única, 1ª, 2ª, reforço, anual etc.).
- Doenças prevenidas, conforme fonte oficial.
- Situação individual da criança.
- Data prevista calculada a partir da data de nascimento, quando aplicável.
- Data real da aplicação, se registrada.
- Fonte e versão.

A idade da criança deve ser calculada automaticamente pela data de nascimento. O motor deve respeitar janelas e intervalos oficiais, não apenas somar meses de forma simplificada quando a regra for em dias, semanas ou tiver limite etário.

Quando o calendário oficial trouxer regras de idade mínima/máxima, intervalos entre doses, esquemas alternativos ou condições especiais, armazenar essas regras explicitamente. Não inventar regras de catch-up. Se a criança iniciar o acompanhamento com doses anteriores ou com histórico incompleto, mostrar “Histórico incompleto — revisar carteira” e permitir inserir doses anteriores.

### Importante
A lista e as doses do PNI e da SBIm podem divergir, mudar por atualização, faixa etária, disponibilidade, condição clínica ou estratégia pública. A interface deve identificar a fonte escolhida. Não apresentar o calendário SBIm 2021/2022 anexado como vigente.

## 6. Registrar aplicação — formulário guiado e sem digitação desnecessária

Ao clicar “Registrar aplicação”, abrir formulário com seletores e campos estruturados.

### Campos e controles
1. **Criança:** pré-selecionada quando o usuário já estiver no perfil da criança.
2. **Vacina:** select pesquisável com catálogo normalizado, incluindo nome usual, nome técnico e abreviações.
3. **Dose:** opções derivadas do esquema da vacina e do histórico da criança (dose única, 1ª dose, 2ª dose, 3ª dose, reforço, anual, dose adicional/outro). Não oferecer uma dose como válida se o catálogo não a prevê; permitir “Outra / revisar” com justificativa.
4. **Data da aplicação:** date picker, padrão hoje, editável para registrar dose anterior.
5. **Hora:** opcional.
6. **Fabricante/laboratório:** select com opções cadastradas + “Outro”.
7. **Lote:** texto opcional.
8. **Local da aplicação:** select (UBS, clínica privada, hospital, campanha, outro) + nome do estabelecimento opcional.
9. **Profissional:** selecionar médico/profissional cadastrado ou informar nome/registro opcional, conforme permissões.
10. **Via de administração e local anatômico:** opções compatíveis com a vacina selecionada, se os dados oficiais estiverem disponíveis; caso contrário, campo opcional sem inferência.
11. **Observações:** opcional.
12. **Reação/evento adverso observado:** campo opcional de anotação factual; não sugerir diagnóstico.
13. **Comprovante:** anexar foto da carteirinha, etiqueta, declaração ou documento, em armazenamento privado.

### Comportamento inteligente
- Ao escolher a vacina, sugerir doses esperadas com base no calendário ativo e no histórico.
- Se a pessoa abrir a partir de uma dose pendente específica, preencher vacina e dose automaticamente.
- Mostrar a data recomendada e a janela, sem impedir registro retroativo.
- Se houver possível conflito de intervalo/idade, alertar e solicitar confirmação ou revisão, sem bloquear o registro histórico.
- Após salvar, atualizar a carteirinha, o calendário e os indicadores.
- Evitar duplicidade: avisar se já existir registro muito semelhante (mesma criança, vacina, dose e data), permitindo revisar.
- Não assumir que a vacina foi aplicada apenas porque foi prescrita, indicada ou marcada em uma lista.

### Catálogo de vacinas
Manter catálogo estruturado com:
- Nome de exibição.
- Nome técnico/antígeno ou combinação.
- Abreviações/sinônimos para busca.
- Tipo (monovalente, combinada etc., se aplicável).
- Doenças prevenidas (texto da fonte).
- Apresentações/valências (ex.: pneumocócica 10/13/15/20, meningocócica C/ACWY/B), sem tratá-las como intercambiáveis.
- Fontes e calendários em que aparece.
- Situação ativa/inativa.
- Metadados da versão de origem.

A seleção deve permitir distinguir vacinas com nomes semelhantes e diferentes composições/valências. Não substituir automaticamente uma apresentação por outra.

## 7. Carteirinha de vacinação digital

Criar opção permanente “Carteirinha de vacinação” no perfil da criança e na área Vacinas.

A carteirinha deve conter:
- Identificação da criança (nome e data de nascimento).
- Calendário de referência selecionado e versão.
- Vacinas agrupadas por doença/vacina e ordem cronológica.
- Doses aplicadas com data, fabricante, lote, local, profissional e comprovante, quando informados.
- Doses futuras/pendentes em seção distinta, claramente identificadas como não aplicadas.
- Indicador visual de doses sem comprovante.
- Histórico de alterações/auditoria.

Ações:
- Visualizar no celular.
- Anexar foto/documento.
- Exportar/imprimir PDF legível.
- Compartilhar somente por ação explícita do responsável, com arquivo sem link público permanente.
- Permitir correção de dados conforme permissões, mantendo trilha de auditoria.

Não confundir “dose prevista”, “dose agendada”, “receita/prescrição” e “dose aplicada”. São estados diferentes.

## 8. Cadastro de vacinas anteriores e importação manual

Permitir registrar doses que ocorreram antes da criação da conta:
- Data real da aplicação.
- Vacina e dose selecionadas.
- Origem do dado: carteirinha física, documento, relato do responsável ou outro.
- Anexo opcional da comprovação.
- Status de verificação: informado pela família / comprovante anexado / conferido por profissional (somente se houver confirmação real).

Se o usuário anexar imagem de carteirinha ou receituário, não interpretar marcações como aplicação confirmada automaticamente. Oferecer revisão humana para confirmar vacina, dose e data antes de gravar no histórico.

## 9. Dados, arquitetura e segurança

Inspecionar o schema atual e reutilizar entidades existentes. Modelo conceitual sugerido:
- `vaccine_catalog`
- `vaccination_schedules`
- `vaccination_schedule_versions`
- `vaccine_dose_rules`
- `baby_vaccination_records`
- `vaccination_attachments`
- `vaccination_reminders` ou integração com notificações existente

Cada regra do calendário deve armazenar fonte, versão, vigência, faixa etária, dose, intervalos e condições. Cada registro aplicado deve armazenar a fonte/origem da informação e o autor.

Requisitos:
- Todas as tabelas isoladas por família/tenant e protegidas por RLS.
- Fotos e comprovantes em storage privado com URLs assinadas e expiração.
- Respeitar permissões de pais, babás e cuidadores; acesso a dados de saúde conforme configuração de papéis já existente.
- Não expor carteirinha publicamente.
- Auditoria de criação/edição/exclusão.
- Datas armazenadas com timezone consistente e exibidas no fuso local da família.
- Não enviar dados de vacinação a analytics externos sem aprovação.

## 10. Notificações

Permitir que responsáveis habilitem lembretes:
- Antes da janela recomendada.
- Quando entrar no período recomendado.
- Quando uma dose estiver pendente ou a janela recomendada tiver passado.
- Resumo periódico das próximas vacinas.

Notificações configuráveis por responsável e por criança. Não enviar lembretes clínicos alarmistas. Não enviar lembretes a babás por padrão, salvo autorização explícita.

## 11. Regras de segurança clínica e qualidade

- O app organiza o histórico e compara com um calendário publicado; não substitui avaliação do pediatra ou serviço de vacinação.
- Não diagnosticar nem prescrever.
- Não recomendar produto/marca ou substituição de valência.
- Não considerar doses automaticamente válidas/inválidas fora da janela; apresentar revisão.
- Regras de catch-up, prematuridade, imunossupressão, alergias, condições especiais e contraindicações devem ser encaminhadas a profissional e baseadas em diretriz oficial específica.
- Sempre mostrar a data/versão da referência.
- Em divergência entre fontes, mostrar qual calendário está selecionado e não mesclar recomendações.

## 12. Critérios de aceite

1. A criança vê o calendário calculado a partir da data de nascimento.
2. PNI e SBIm aparecem como calendários separados, com fonte/versão visível.
3. O calendário 2021/2022 anexado não é tratado como atual.
4. A tela destaca doses aplicadas, próximas, pendentes e que exigem revisão.
5. Ao registrar aplicação, vacina e dose são selecionáveis por catálogo; digitação livre não é necessária para os campos principais.
6. A dose sugerida considera o histórico e a regra de calendário, mas pode ser revisada.
7. É possível registrar doses anteriores e anexar comprovantes.
8. Prescrição ou recomendação não é marcada automaticamente como aplicação.
9. A carteirinha exibe histórico e pendências de forma distinta e pode ser exportada.
10. Possíveis conflitos de idade/intervalo geram aviso de revisão, sem apagar ou bloquear o histórico.
11. RLS impede acesso entre famílias e anexos são privados.
12. Testes cobrem múltiplas crianças, calendários diferentes, doses retroativas, duplicidade, dose sem comprovante, regras de idade e atualizações de calendário.

## 13. Plano de implementação

**Fase 1 — Auditoria e desenho**
- Inspecionar telas, schema, notificações e anexos existentes.
- Apresentar plano, modelo de dados, regras de calendário e fontes/versionamento.
- Aguardar aprovação antes de alterar o projeto.

**Fase 2 — Catálogo e calendário**
- Estruturar catálogo de vacinas.
- Importar o calendário PNI vigente de fonte oficial.
- Importar SBIm vigente em conjunto separado, se os dados e condições de uso permitirem.
- Validar cada regra e versionar.

**Fase 3 — Registro de aplicação**
- Formulário guiado com selects e histórico.
- Upload privado de comprovantes.
- Cadastro de doses anteriores.

**Fase 4 — Carteirinha e painel**
- Carteirinha digital.
- Destaque de pendências e próximas doses.
- Exportação PDF.

**Fase 5 — Notificações e QA**
- Lembretes configuráveis.
- Testes de segurança, RLS, datas, regras e acessibilidade.
- Testes mobile/desktop, lint, typecheck, testes e build.
- Relatório final com pendências e validação das fontes.
