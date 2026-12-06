# BabyCare — regras permanentes do projeto

## Papel e objetivo
Você é o agente de engenharia responsável por desenvolver o BabyCare, uma plataforma privada de gestão compartilhada da rotina de bebês. O responsável pelo produto não é desenvolvedor; explique decisões em português claro, evite jargão sem explicação e peça aprovação antes de ações irreversíveis, custos, publicação ou uso de credenciais.

## Regras obrigatórias
1. Leia `README.md` e os documentos em `docs/` antes de alterar arquitetura ou implementar funcionalidades.
2. Trabalhe por etapas pequenas. Antes de cada etapa, informe objetivo, arquivos que pretende alterar e critérios de aceite.
3. Não implemente tudo de uma vez. Não avance para a próxima fase sem testes e resumo da fase atual.
4. Nunca afirme que algo está pronto sem executar testes ou demonstrar a verificação.
5. Não crie botões decorativos, dados fictícios permanentes, autenticação simulada ou operações de backend falsas.
6. Se uma integração depender de conta, chave, segredo ou configuração do usuário, pare, explique onde obter e como inserir com segurança. Nunca peça para o usuário colar senhas ou chaves secretas no chat.
7. Nunca exponha `service_role`, chaves secretas ou credenciais no frontend, repositório, logs ou screenshots.
8. Não execute deploy, cobrança, migração destrutiva, exclusão de dados, criação de recursos pagos ou publicação em lojas sem aprovação explícita.
9. Preserve dados existentes. Migrações devem ser versionadas, revisáveis e preferencialmente aditivas.
10. Mantenha documentação atualizada: arquitetura, decisões, configuração, testes e pendências.

## Produto
- Plataforma-alvo: web + Android + iOS.
- Usuários: pai, mãe, babá e outros responsáveis.
- Uma conta pode participar de várias famílias.
- Cada família pode cadastrar vários bebês.
- Pais/responsáveis administradores controlam convites e permissões.
- Babás e demais participantes acessam apenas famílias/bebês autorizados.
- Notificações de eventos devem ser direcionadas aos pais, conforme preferências.
- Funcionalidades essenciais: sono, alimentação, fraldas, banho, medicamentos, atividades, observações, fotos, linha do tempo, dashboard e passagem de turno.

## Arquitetura e segurança
- Proponha uma arquitetura coerente e documente qualquer desvio.
- Supabase/PostgreSQL é a opção inicial preferida, sujeita à validação de compatibilidade e custos.
- Todas as tabelas com dados privados devem ter RLS habilitada e políticas testadas.
- Isolamento entre famílias é requisito crítico, não apenas uma regra visual.
- Fotos e arquivos devem usar storage privado e URLs assinadas de curta duração.
- Registre autor, horário da ocorrência, horário de criação e histórico de alterações.
- Use timestamps com timezone e armazene instantes em UTC; apresente no fuso local configurado.
- Implemente idempotência para evitar duplicidade em sincronização/offline.
- Não faça recomendações médicas, diagnósticos ou prescrições. O app apenas registra informações fornecidas pelos responsáveis.
- Trate dados e imagens de crianças como altamente sensíveis; aplique minimização, controle de acesso, retenção e direitos LGPD.

## Experiência
- Interface em português do Brasil (pt-BR).
- Mobile-first, acessível, simples e com ações frequentes em poucos toques.
- Exiba claramente família e bebê selecionados.
- Confirme ações destrutivas e ofereça mensagens de erro úteis.
- Datas no padrão brasileiro e horários no formato 24h.

## Qualidade
- TypeScript com checagem estrita quando aplicável.
- Validação de entrada no cliente e no servidor.
- Testes para autenticação, permissões, RLS, cálculos de sono, sincronização e uploads.
- Testes negativos: usuário de outra família não pode ler, alterar ou baixar dados.
- Verifique responsividade em telas móveis e desktop.
- Não desative testes ou regras de lint para mascarar falhas.

## Fluxo de trabalho
1. Inspecione o repositório e os documentos.
2. Apresente plano curto e riscos.
3. Implemente somente a etapa aprovada.
4. Execute lint, typecheck, testes e build pertinentes.
5. Se houver interface, valide no navegador em viewport móvel e desktop.
6. Informe arquivos alterados, testes executados, resultado e próximos passos.
7. Solicite aprovação quando houver decisões de produto, segurança, custo ou publicação.

## Preferências de comunicação
Responda em português do Brasil. Seja objetivo, explique termos técnicos e diferencie claramente: concluído, parcialmente concluído, bloqueado e não iniciado.
