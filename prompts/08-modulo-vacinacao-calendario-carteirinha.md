# PROMPT ANTIGRAVITY 08 — BABYCARE: CALENDÁRIO VACINAL, REGISTRO GUIADO E CARTEIRINHA DIGITAL

Leia `AGENTS.md`, PRD, arquitetura, segurança/LGPD, Design System e `docs/MODULO-VACINACAO-CALENDARIO-CARTEIRINHA.md`.

Evolua o BabyCare existente. Não recrie o projeto e não remova funcionalidades.

## Objetivo
Melhorar completamente o controle de vacinas, acrescentando:
1. Calendário vacinal calculado pela idade/data de nascimento da criança.
2. Destaque das doses ainda não aplicadas, próximas e em atraso/fora da janela recomendada, com critérios transparentes.
3. Formulário de aplicação com catálogo e opções selecionáveis, evitando digitação livre.
4. Carteirinha de vacinação digital com histórico, comprovantes e doses pendentes.

## Fontes e calendários
Implementar calendários independentes:
- PNI / Ministério da Saúde — calendário nacional vigente.
- SBIm — calendário vigente da Sociedade Brasileira de Imunizações.

Fontes oficiais para consulta e atualização:
- PNI: https://www.gov.br/saude/pt-br/vacinacao/calendario
- Calendário infantil PNI 2026: https://www.gov.br/saude/pt-br/vacinacao/arquivos/calendario-nacional-de-vacinacao-crianca/view
- Calendário técnico PNI: https://www.gov.br/saude/pt-br/composicao/svsa/pni/calendario-tecnico
- Instrução Normativa PNI 2026: https://www.gov.br/saude/pt-br/vacinacao/publicacoes/instrucao-normativa-que-instrui-o-calendario-nacional-de-vacinacao-2026.pdf/view
- SBIm: https://www.sbim.org.br/calendario-de-vacinacao

As imagens anexadas incluem calendário SBIm 2021/2022 e um receituário/lista de vacinas. Use o calendário antigo apenas como referência visual histórica, não como fonte vigente de regras. A lista manuscrita é exemplo de formulário; marcações ou prescrições não comprovam aplicação. Não transformar esses itens em vacinas aplicadas automaticamente.

PNI e SBIm devem ficar separados e identificados em toda a interface. Não mesclar doses nem regras. Versionar fonte, data de publicação, vigência, data de atualização e URL. Não alterar versões anteriores silenciosamente.

## Tela Vacinas
Criar dashboard com:
- resumo de aplicadas, próximas, pendentes e em atraso/fora da janela recomendada;
- próxima dose prevista;
- calendário por idade/fase;
- filtros por status, vacina, período e fonte;
- botão “Registrar aplicação”;
- botão “Carteirinha de vacinação”;
- botão “Calendário completo”.

Calcular idade a partir da data de nascimento. Destacar as doses não aplicadas de acordo com o calendário ativo e a idade da criança. Exibir status com ícone e texto, não apenas cor. Só marcar “em atraso” quando a regra da fonte permitir essa conclusão. Não afirmar que uma dose foi perdida ou inválida sem base normativa.

## Registro de aplicação — sem precisar digitar os nomes
Criar formulário guiado com:
- criança pré-selecionada;
- vacina em select pesquisável, com nome usual, técnico e sinônimos;
- dose em select contextualizado pelo esquema e histórico (dose única, 1ª, 2ª, 3ª, reforço, anual, adicional/outro);
- data da aplicação (padrão hoje, editável para histórico);
- hora opcional;
- fabricante/laboratório em select + “Outro”;
- lote opcional;
- local (UBS, clínica privada, hospital, campanha, outro);
- profissional/médico opcional;
- via/local anatômico apenas quando compatível e validado;
- observações e reação observada opcionais;
- upload privado de comprovante.

Ao selecionar uma dose pendente, abrir o formulário já preenchido com vacina e dose. Sugerir a próxima dose conforme o histórico, sem impedir registro retroativo. Alertar possível conflito de intervalo/idade e pedir revisão, sem apagar ou bloquear o registro. Detectar possível duplicidade. Não confundir prescrição, agendamento e aplicação realizada.

O catálogo deve distinguir vacinas com diferentes composições/valências, como pneumocócicas 10/13/15/20 e meningocócicas C/ACWY/B. Nunca tratar apresentações diferentes como intercambiáveis nem substituir automaticamente.

## Carteirinha digital
Criar opção “Carteirinha de vacinação” no perfil da criança e na área Vacinas. Mostrar:
- dados da criança;
- fonte/calendário e versão selecionados;
- vacinas e doses aplicadas em ordem cronológica;
- data, fabricante, lote, local, profissional e comprovante, quando informados;
- doses futuras/pendentes em área separada, identificadas como NÃO APLICADAS;
- histórico de alterações.

Permitir visualizar no celular, anexar foto/documento, exportar/imprimir PDF e compartilhar somente por ação explícita do responsável, sem link público permanente.

## Doses anteriores e anexos
Permitir registrar doses anteriores à criação da conta, com data real, vacina, dose, origem do dado (carteirinha física, documento, relato familiar etc.) e comprovante opcional. Se houver imagem de carteirinha/receituário, não interpretar marcações automaticamente como aplicação. Exigir confirmação do responsável antes de gravar como dose aplicada. Identificar se é relato familiar, comprovante anexado ou confirmação profissional.

## Regras de segurança clínica
- Não diagnosticar, prescrever, recomendar marca ou substituir valência.
- Não concluir automaticamente que dose fora da data ideal é inválida.
- Regras de recuperação, prematuridade, condições especiais, contraindicações e intervalos devem vir de fonte oficial validada e/ou avaliação profissional.
- Em dúvida, status “Revisão necessária”.
- Sempre exibir fonte, versão e aviso de que o calendário não substitui orientação do pediatra/serviço de vacinação.
- Lembretes devem ser configuráveis pelos responsáveis; não notificar babá por padrão.

## Dados e segurança
Inspecionar schema atual e reutilizar entidades existentes. Propor modelo de catálogo, versões de calendário, regras de doses, registros de aplicação, anexos e lembretes. RLS por família em todas as tabelas. Storage privado para comprovantes, URLs assinadas e auditáveis. Respeitar papéis e permissões atuais, especialmente para dados de saúde.

## Processo obrigatório
1. Inspecione o projeto e identifique telas, tabelas, notificações e anexos existentes.
2. Apresente plano, modelo de dados, fontes e estratégia de versionamento; aguarde aprovação antes de implementar.
3. Após aprovação, implemente em fases: catálogo/calendário; registro; carteirinha; lembretes.
4. Valide regras do PNI e SBIm separadamente com fontes vigentes. Não preencher calendário com dados inventados nem usar o calendário 2021/2022 como atual.
5. Execute lint, typecheck, testes, build e testes RLS.
6. Informe o que foi realmente implementado, quais regras/fonte foram validadas e quais dependências permanecem.

Manter o Design System BabyCare Colorido Premium e a experiência mobile-first.
