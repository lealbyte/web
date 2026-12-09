# PROMPT ANTIGRAVITY 10 — BABYCARE: EDIÇÃO DE REGISTROS

Leia `AGENTS.md`, PRD, arquitetura, segurança/LGPD e `docs/EDICAO-DE-REGISTROS.md`.

Hoje, após inserir um registro, o usuário não consegue alterá-lo e precisa excluir e cadastrar novamente. Corrija esse fluxo: deve ser possível editar registros existentes.

1. Adicione “Editar registro” no detalhe e no menu da timeline/listas.
2. Reutilize o formulário de criação, preenchendo-o com os dados atuais.
3. Permita alterar data/hora, tipo, campos específicos, quantidades/unidades, observações e anexos aplicáveis.
4. Ofereça Salvar alterações e Cancelar; confirme descarte de alterações não salvas.
5. Em falha, preserve o que foi digitado.
6. Cubra todos os tipos existentes: sono, alimentação, fraldas, banho/higiene, medicação, atividades/passeios e saúde/observações.
7. Atualize timeline, dashboard, indicadores, relatórios, médias e gráficos após salvar.
8. Preserve autor original e created_at. Registre editor, updated_at e campos alterados; apresente “Registrado por” e “Editado por”.
9. Preserve permissões existentes, valide autorização no backend e mantenha RLS por família. Não amplie permissões silenciosamente.
10. Proteja contra edição concorrente: se o registro mudou desde que o formulário abriu, avise e evite sobrescrita silenciosa.
11. Reaplique validações do cadastro. Salve evento e detalhes relacionados de forma atômica.
12. Mantenha exclusão separada, confirmada e auditável; não use exclusão para corrigir cadastro.

Primeiro inspecione a arquitetura e apresente tabelas, componentes, políticas e serviços afetados. Implemente incrementalmente, sem apagar dados. Teste cada categoria, permissões, auditoria, falhas, concorrência e atualização dos relatórios. Execute lint, typecheck, testes e build. Não faça deploy nem ações destrutivas sem autorização.
