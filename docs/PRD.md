# BabyCare — Product Requirements Document

## 1. Visão
Aplicativo privado para registrar e compartilhar a rotina de um ou mais bebês entre pais, babás e responsáveis autorizados. O histórico deve ser centralizado, cronológico, rastreável e acessível em diferentes dispositivos.

## 2. Objetivos
- Reduzir comunicação fragmentada por mensagens e anotações.
- Permitir registro rápido das atividades.
- Dar aos pais visibilidade da rotina.
- Manter histórico confiável de quem registrou e quando.
- Suportar várias famílias, participantes e bebês com isolamento rigoroso.

## 3. Personas e permissões
- Pai/mãe administrador: administra família, participantes, bebês, permissões e registros.
- Babá: registra e consulta informações autorizadas; permissões de edição configuráveis.
- Outro responsável: permissões configuráveis, podendo ser somente leitura.

Uma conta individual pode participar de várias famílias. O acesso termina quando a associação é revogada, sem apagar o histórico de autoria.

## 4. Funcionalidades do MVP
### Conta e família
- Cadastro/login por e-mail.
- Login Google OAuth.
- Recuperação de senha.
- Criar família e convidar participantes.
- Aceitar/revogar convites.
- Papéis e permissões configuráveis.

### Bebês
- Vários bebês por família.
- Nome, apelido, nascimento, foto e observações opcionais.
- Alternar bebê ativo.
- Arquivar sem apagar histórico.

### Eventos
Todos os eventos incluem: bebê, família, tipo, autor, occurred_at, created_at, updated_at, observação opcional, status e trilha de auditoria.

Tipos iniciais:
- Sono: início, fim, duração calculada, soneca/noturno, local opcional.
- Alimentação: tipo, quantidade/unidade quando aplicável, aceitação, amamentação por lado e duração.
- Fralda: xixi, cocô, ambos ou troca sem ocorrência; características opcionais.
- Banho.
- Medicamento: nome, dose conforme orientação recebida, unidade, horário previsto/administrado e responsável. Sem recomendação médica.
- Atividade/passeio.
- Saúde/observação: temperatura ou sintomas informados, sem diagnóstico.

### Fotos
- Foto do perfil do bebê e fotos anexadas a eventos.
- Storage privado, acesso autorizado e URLs assinadas temporárias.

### Dashboard e timeline
- Resumo do dia: sono, última alimentação, última fralda e atividades recentes.
- Ações rápidas.
- Linha do tempo cronológica com autor, horário, categoria e foto.
- Filtros por data e categoria.

### Compartilhamento
- Atualização em tempo real entre dispositivos.
- Notificações de eventos para pais, configuráveis por categoria.
- Resumo diário.
- Exibir claramente família e bebê selecionados.

## 5. Funcionalidades posteriores
- Passagem de turno da babá.
- Checklist de rotina.
- Modo offline com fila, idempotência e resolução de conflitos.
- Relatórios diário/semanal/mensal.
- Agenda de consultas.
- Vacinação.
- Peso e altura.
- Exportação PDF.
- Resumo diário assistido por IA, somente a partir de registros e sem aconselhamento clínico.

## 6. Regras de negócio
- Não permitir dois sonos em andamento para o mesmo bebê.
- Não permitir duração negativa.
- Duração de sono é calculada a partir do início e fim; períodos incompletos não entram no total concluído.
- Permitir eventos atravessando meia-noite.
- Guardar instantes em UTC e exibir no fuso local.
- Guardar separadamente horário de ocorrência e horário de criação/sincronização.
- Alterações relevantes devem gerar audit log.
- Exclusão deve ser lógica e sujeita à política de retenção.
- Notificações são destinadas aos pais conforme preferências.
- Não misturar quantidades/unidades incompatíveis em relatórios de alimentação.

## 7. Critérios de aceite essenciais
1. Pai cria família e bebê.
2. Pai convida babá; babá aceita com conta própria.
3. Babá registra sono, alimentação e fralda.
4. Pai vê o evento em outro dispositivo sem recarregar manualmente.
5. Duração do sono está correta, inclusive cruzando meia-noite.
6. Upload de foto é privado.
7. Usuário de outra família não consegue consultar nem alterar registros.
8. Revogar acesso impede novas consultas e operações.
9. Autor e histórico de alteração são preservados.
10. Testes automatizados cobrem permissões e isolamento.
