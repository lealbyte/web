# BabyCare — Edição de registros existentes

## Objetivo
Permitir alterar qualquer registro já inserido sem exigir exclusão e novo cadastro.

## Experiência
- Disponibilizar **Editar registro** no detalhe e no menu de ações da timeline/listas.
- Abrir o mesmo formulário de criação, preenchido com os dados atuais.
- Permitir editar data/hora, tipo, campos específicos, quantidades/unidades, observações e anexos aplicáveis.
- Ações: **Salvar alterações** e **Cancelar**.
- Confirmar descarte se sair com alterações não salvas.
- Em erro, preservar o conteúdo digitado.
- Após salvar, atualizar timeline, dashboard, indicadores, relatórios, médias e gráficos.

## Escopo
Cobrir todos os eventos existentes: sono, alimentação, fraldas, banho/higiene, medicação, atividades/passeios, saúde/observações e demais tipos já implementados. Atualizar registros principais e tabelas de detalhe na mesma operação lógica, evitando dados parciais.

## Permissões
Preservar a matriz atual. Como regra-base, responsáveis administradores podem editar registros da família; cuidadores editam os próprios registros, salvo permissão adicional concedida pela família. Validar autorização no backend, não apenas na interface. Manter RLS e isolamento entre famílias. Não ampliar permissões silenciosamente.

## Auditoria
Preservar autor original e `created_at`. Registrar `updated_at`, usuário editor, data/hora e campos alterados (antes/depois ou versão). Na interface, mostrar “Registrado por” e, quando aplicável, “Editado por”. Nunca substituir o autor original pelo editor.

## Validações
Reaplicar as validações do cadastro. Tratar sono que atravessa meia-noite, unidades e quantidades, timezone da família e conflitos de edição concorrente. Se o registro tiver sido alterado por outra pessoa desde a abertura do formulário, avisar e impedir sobrescrita silenciosa. Não permitir trocar criança/família por edição comum.

## Exclusão
Manter excluir como ação separada, com confirmação e auditoria, preferencialmente soft delete conforme arquitetura. Exclusão não deve ser o caminho para corrigir um registro.

## Critérios de aceite
1. Formulário abre preenchido com os valores atuais.
2. Usuário autorizado salva alterações sem excluir/recriar.
3. Cancelar não altera o registro.
4. Timeline, dashboard, relatórios e gráficos refletem as mudanças.
5. Autor original permanece preservado e editor identificado.
6. Auditoria registra quem, quando e o que mudou.
7. Usuário sem permissão não edita nem por chamada direta.
8. RLS impede acesso entre famílias.
9. Falhas/conflitos não perdem os dados digitados.
10. Testes cobrem todas as categorias e campos específicos.

## Plano
Inspecionar modelo, formulários, relações, permissões e auditoria; apresentar plano; implementar edição reutilizando formulários; persistir detalhes atomicamente; atualizar caches/consultas; testar categorias, segurança, concorrência e relatórios; executar lint, typecheck, testes e build.
