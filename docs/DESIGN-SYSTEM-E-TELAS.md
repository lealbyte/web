# BabyCare — Design System e Especificação de Telas

Versão: 1.0
Idioma: pt-BR
Direção: Colorido Premium
Navegação: barra inferior fixa com 5 itens
Público: pais, mães, babás e responsáveis autorizados

## 1. Princípios visuais
- Alegre, acolhedor e premium; evitar aparência hospitalar ou excessivamente infantilizada.
- Fundo branco/off-white, superfícies claras, cores vivas reservadas para ações, categorias e estados.
- Cards com cantos arredondados (16–24 px), sombras discretas, espaçamento generoso.
- Ícones consistentes, arredondados, reconhecíveis e acompanhados por rótulos.
- Tipografia legível; hierarquia clara; botões grandes para uso rápido por adultos ocupados.
- Não usar apenas cor para comunicar status: combinar cor, ícone e texto.
- Acessibilidade: contraste adequado, áreas de toque de pelo menos 44x44 pt, labels para leitores de tela, foco visível.

## 2. Paleta
- Roxo principal: #7C3AED — marca, ações primárias e navegação ativa.
- Coral: #FB7185 — carinho, eventos de alimentação e alertas não críticos.
- Amarelo: #FACC15 — destaques e atividades.
- Azul: #38BDF8 — sono/água e informações.
- Verde: #34D399 — concluído/sucesso.
- Lilás: #A78BFA — sono e elementos secundários.
- Fundo: #FFFDFC ou #F8FAFC.
- Texto principal: #172554.
- Texto secundário: #64748B.
- Bordas: #E2E8F0.

Uso semântico:
- Sono: lilás/roxo + ícone lua/cama.
- Alimentação: coral + mamadeira/maçã.
- Fralda: azul + fralda.
- Banho: azul-turquesa + banheira.
- Medicamento: rosa/roxo + cápsula; não usar vermelho como se fosse alerta clínico.
- Atividade: amarelo/laranja + brinquedo/estrela.
- Saúde/observação: azul + coração/termômetro.
- Sucesso/sincronizado: verde + check.
- Erro: vermelho acessível + ícone e mensagem textual.

## 3. Tipografia, componentes e ícones
- Tipografia recomendada: Inter ou equivalente altamente legível.
- Títulos: 24–28 px; subtítulos: 18–20 px; corpo: 14–16 px; metadados: 12–13 px.
- Botão primário: roxo, texto branco, altura mínima 48 px.
- Cards: raio 20 px; borda sutil; sombra muito leve.
- Inputs: altura mínima 48 px, label persistente, estado de erro textual.
- Ícones: Lucide ou biblioteca consistente, com traço arredondado; usar nomes e rótulos, não emoji como ícone de produção.
- Fotos: recorte circular no avatar; thumbnails 4:3 nos eventos; abrir galeria segura.

## 4. Navegação global — cinco itens
Barra inferior fixa em telas principais:
1. Início — ícone House; dashboard e ações rápidas.
2. Diário — ícone BookOpen/CalendarDays; linha do tempo.
3. Registrar — botão central destacado com Plus; abre seletor de atividade.
4. Relatórios — ícone ChartNoAxesCombined; indicadores.
5. Mais — ícone Ellipsis; família, agenda, vacinas, crescimento, configurações e ajuda.

O item central Registrar deve ser visualmente destacado, mas não pode cobrir conteúdo. Em telas de formulário, esconder a barra ou manter navegação de retorno conforme padrão mobile. Família/bebê ativo deve ficar visível no cabeçalho.

## 5. Inventário de telas e especificação

### 01 — Boas-vindas / Login
Objetivo: permitir entrar ou criar conta.
Elementos: marca BabyCare, ilustração leve, frase “A rotina do seu bebê, sempre com você”, botão “Continuar com Google”, botão “Entrar com e-mail”, “Criar conta”.
Estados: carregando, erro de autenticação, sem conexão.
Ações: Google OAuth, e-mail/senha, recuperação de senha, termos e privacidade.
Critério: não simular login; integrar Auth real.

### 02 — Criar conta / Perfil
Campos: nome, e-mail, senha, confirmação, aceite de termos; foto opcional.
Validações claras; senha segura; verificação de e-mail conforme política.
Não pedir data de nascimento ou dados sensíveis do responsável sem necessidade.

### 03 — Criar família / Participantes
Criar nome opcional da família; listar membros; convidar por e-mail/link seguro.
Mostrar papel e permissões de cada membro.
Convite com expiração, uso único e revogação.
Não revelar dados da família antes da aceitação e autorização.

### 04 — Selecionar família e bebê
Lista de famílias às quais o usuário pertence e cartões dos bebês autorizados.
Mostrar foto, nome e idade derivada da data de nascimento.
Ação “Adicionar bebê” somente para quem tem permissão.
Suportar múltiplas famílias e múltiplos bebês.

### 05 — Cadastro / Edição do bebê
Campos: nome (obrigatório), apelido, data de nascimento (obrigatório), foto opcional, sexo opcional e observações opcionais.
Dados de saúde são opcionais e restritos; minimizar coleta.
Permitir arquivar cadastro sem apagar histórico.

### 06 — Início / Dashboard
Cabeçalho: bebê selecionado, foto, nome, idade, seletor de bebê e notificações.
Card “Agora”: sono em andamento ou última atividade.
Ações rápidas: Sono, Alimentação, Fralda, Banho, Atividade, Medicamento/Observação.
Resumo de hoje: duração de sono concluído, refeições, trocas e atividades.
Últimos eventos com horário e autor.
Exibir status de sincronização e estado offline.
Não mostrar estatísticas enganosas quando não houver registros.

### 07 — Registrar atividade (seletor)
Grade de cards coloridos com ícones e rótulos: Sono, Alimentação, Fralda, Banho, Medicamento, Atividade, Saúde/Observação.
Um toque abre o formulário correspondente.
Filtrar opções conforme permissões do usuário.

### 08 — Sono
Modo iniciar: botão “Começar sono”; registrar instante atual no servidor/cliente confiável, com estado “em andamento”.
Modo finalizar: botão “Registrar despertar”; calcular duração a partir dos instantes.
Modo manual: data, hora de início e fim, tipo (soneca/noturno), local opcional e observação.
Mostrar duração em h/min.
Permitir atravessar meia-noite; não permitir duração negativa; impedir dois sonos abertos simultâneos por bebê.
Permitir correção conforme permissão e manter auditoria.
Não incluir períodos abertos em totais de sono concluído.

### 09 — Alimentação
Tipos: leite materno, mamadeira/fórmula, papinha/refeição, frutas, água, outro.
Campos adaptativos: quantidade e unidade quando aplicável; aceitação (boa/parcial/recusou); observação; foto opcional.
Para amamentação: lado esquerdo/direito/ambos e duração por lado.
Não obrigar quantidade quando não aplicável; não somar unidades incompatíveis.
Horário automático e editável por quem tem permissão.

### 10 — Fralda
Opções grandes: xixi, cocô, xixi+cocô, troca sem ocorrência.
Data/hora automática, editável; observação opcional; classificação das fezes opcional e não diagnóstica; foto opcional.
Salvar e retornar ao dashboard/diário.

### 11 — Banho
Data/hora, observação e foto opcional. Ação rápida e formulário curto.

### 12 — Medicamento
Nome, dose e unidade conforme orientação fornecida pelos responsáveis, horário previsto, horário administrado, responsável e observação.
Exibir confirmação explícita antes de marcar como administrado.
Não recomendar medicamentos, doses ou tratamentos.
Manter histórico de quem registrou e quando.

### 13 — Atividade / Passeio
Categorias configuráveis: brincadeira, leitura, passeio, atividade ao ar livre, visita, outro.
Descrição, início/fim opcional, observação e fotos.
Não exigir preenchimento excessivo.

### 14 — Saúde / Observações
Registro informativo: temperatura e unidade, sintomas observados, humor, comportamento e observação.
Aviso: aplicativo não realiza diagnóstico nem substitui orientação profissional.
Dados de saúde com acesso restrito conforme permissões.

### 15 — Diário / Linha do tempo
Lista cronológica por dia, com ícone/categoria, hora, descrição, foto, autor e status.
Filtros por categoria e período; navegação por calendário.
Editar conforme permissão; exclusão lógica e auditada.
Eventos offline devem indicar “aguardando sincronização”.

### 16 — Detalhe do evento
Mostrar todos os campos, anexos, autor, horário de ocorrência, criado em e histórico de edição disponível ao administrador.
Ações de editar/excluir apenas quando autorizadas.

### 17 — Relatórios
Abas: Hoje, Semana, Mês.
Indicadores: sono total concluído, número de sonecas, duração média, refeições, volume por unidade compatível, trocas e atividades.
Gráficos simples, legíveis e com descrição textual.
Não oferecer interpretação clínica ou comparação com padrões médicos.

### 18 — Família e permissões
Lista de membros, papel, status do convite e último acesso quando apropriado.
Convidar, reenviar, revogar e alterar permissões.
Papéis base: administrador/responsável, babá, outro responsável.
Permissões granulares de visualizar, registrar, editar e administrar.
A revogação deve invalidar acesso futuro e não apagar autoria histórica.

### 19 — Mais / Central de funcionalidades
Menu em cards ou lista: Medicamentos, Consultas, Vacinas, Crescimento, Fotos e momentos, Rotina/checklist, Passagem de turno, Configurações, Ajuda.
Mostrar apenas funcionalidades liberadas na fase atual; não criar destinos vazios.

### 20 — Agenda / Consultas
Calendário e lista; título, data/hora, local e observação.
Notificações configuráveis. Não integrar calendário externo sem consentimento.

### 21 — Vacinas
Registro manual: vacina, data, dose e observação; anexar comprovante opcional.
Não recomendar calendário ou dose sem fonte clínica configurada e validação apropriada.

### 22 — Crescimento
Peso, altura/comprimento, data, unidade e observação.
Gráficos históricos sem diagnóstico. Não classificar desenvolvimento sem fonte e validação profissional.

### 23 — Galeria
Fotos agrupadas por bebê e data/evento.
Storage privado; acesso autorizado; URLs assinadas temporárias.
Não indexar imagens publicamente nem usar fotos reais em ambiente de teste.

### 24 — Passagem de turno
Resumo do período: eventos, última alimentação, sono, fralda, atividades, medicamentos registrados e observações.
Babá revisa e envia; pais recebem notificação.
Deixar claro que o resumo é compilado de registros, não substitui conferência humana.

### 25 — Notificações
Preferências por categoria para pais; resumo diário configurável; lista de notificações e estado lida/não lida.
Evitar notificação excessiva; não enviar conteúdo sensível em tela bloqueada por padrão.

### 26 — Configurações / Perfil
Dados da conta, família ativa, preferências, fuso horário, notificações, privacidade, exportação/exclusão, termos, ajuda e sair.
Ações de exclusão exigem confirmação e explicação.

### 27 — Estados globais
Projetar estados de carregamento, vazio, erro, sem internet, sincronização pendente, sessão expirada, acesso negado e sucesso.
Cada estado deve explicar o que aconteceu e como continuar.

## 6. Layout responsivo
- Mobile: barra inferior fixa com cinco itens; conteúdo com padding lateral 16–20 px.
- Tablet: adaptar cards em duas colunas quando fizer sentido.
- Desktop: conteúdo centralizado com largura máxima adequada; barra inferior pode virar navegação lateral compacta somente se a experiência ficar melhor, mantendo os cinco destinos e a ação Registrar em destaque.
- Não simplesmente esticar a interface mobile no desktop.

## 7. Regras de interação
- Data/hora automática por padrão; permitir ajuste autorizado.
- Sempre mostrar quem registrou.
- Botões com estados loading/disabled e feedback de sucesso/erro.
- Prevenir envio duplicado por toque repetido.
- Não perder formulário ao alternar de app sem aviso.
- Confirmação para ações destrutivas.
- Formulários curtos e progressivos.

## 8. Segurança e privacidade visual
- Nunca exibir dados de uma família antes da autorização.
- Fotos privadas.
- Não colocar nome completo, saúde ou detalhes sensíveis em push por padrão.
- RLS no banco e políticas equivalentes no Storage.
- Interface não substitui autorização no backend.
- Não utilizar fotos reais de crianças em screenshots de demonstração; usar ilustrações ou dados fictícios.

## 9. Critérios de aceite de UX
- Babá registra sono, alimentação e fralda em poucos passos.
- Pai identifica imediatamente bebê e família ativos.
- A ação “Registrar” é sempre fácil de localizar.
- Cada categoria é identificável por ícone, cor e texto.
- Texto e controles são legíveis em celular.
- Navegação inferior permanece consistente.
- Estados vazios e erros são compreensíveis.
- A interface funciona em mobile, tablet e desktop.
