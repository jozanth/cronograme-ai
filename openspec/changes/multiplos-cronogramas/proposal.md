# Proposal

## Why

O app hoje planeja um único objetivo de estudo: disciplinas, grade, metas e sessões formam um planejamento só. Quem estuda para objetivos diferentes (curso, concurso, faculdade) não consegue separar disciplinas, metas e registros por objetivo nem enxergar o esforço dedicado a cada um, e acaba misturando tudo em uma grade única.

## What Changes

- Adicionar um **painel de visão geral** como tela inicial do app, com a lista de cronogramas existentes e a opção de criar novos.
- **Criar cronograma** com nome obrigatório e único; ao criar, o usuário entra nas configurações do novo cronograma (planejamento vazio).
- **Selecionar cronograma** existente no painel para torná-lo o contexto ativo de Planejamento, Estudar e Registros.
- **Gerenciar cronogramas** no painel: renomear (nome obrigatório e único entre os cronogramas), favoritar e excluir com confirmação explícita de que a ação é permanente, removendo todos os dados do cronograma.
- **Organizar o painel** com filtro Todos/Favoritos e ordenação por data de criação (mais recentes ou mais antigos) e por nome (A–Z ou Z–A), mantendo os cronogramas favoritos sempre à frente.
- **Excluir registros de estudo** no histórico do cronograma selecionado, individualmente ou em lote por seleção múltipla, com confirmação explícita e recálculo imediato de totais e metas.
- Transformar o planejamento atual em um **contêiner por cronograma**: cada cronograma tem suas próprias disciplinas/subtópicos, grade semanal, metas, presets de timer e sessões registradas, com as mesmas regras já definidas no projeto aplicadas dentro do escopo dele.
- Exibir no painel o **resumo por cronograma** (horas líquidas de hoje, total acumulado e metas) e o **total geral do dia somando todos os cronogramas**.
- Manter a navegação entre painel e cronograma selecionado (Planejamento, Estudar, Registros), com retorno ao painel a qualquer momento.
- **Vincular a sessão ativa ao cronograma de origem** e impedir a troca de cronograma, a criação, a renomeação e a exclusão enquanto houver sessão ativa, com mensagem em pt-BR.
- **Migrar** os dados locais existentes de planejamento único para um cronograma inicial, preservando disciplinas, grade, metas e registros.

## Capabilities

### New Capabilities

- `painel-cronogramas`: painel inicial de visão geral com lista, criação, seleção, renomeação, favoritos, exclusão com confirmação, ordenação/filtros, resumo por cronograma e total consolidado do dia.

### Modified Capabilities

- `cronograma-planejamento`: disciplinas, subtópicos, grade e metas passam a pertencer ao cronograma selecionado; unicidade de nomes e sobreposição de horários são validadas dentro de cada cronograma.
- `timer-sessao`: disciplina e subtópico disponíveis para a sessão vêm do cronograma selecionado; a sessão fica vinculada ao cronograma de origem e a troca de cronograma é bloqueada enquanto ela estiver ativa.
- `registro-horas`: registros, totais por disciplina, total do dia e histórico passam a considerar apenas o cronograma selecionado e podem ser excluídos individualmente ou em lote; o total consolidado do dia passa a ser exibido no painel.
- `execucao-local-docker`: a persistência local no navegador passa a abranger múltiplos cronogramas, seus dados, favoritos, edições e exclusões de cronogramas e registros.

## Impact

- Altera o modelo de dados local (`AppState` → lista de cronogramas, com `favorite` em `Cronograma`), com migração de `schemaVersion` e preservação dos dados existentes.
- Afeta o store central, os seletores de agregação, as telas de Painel, Planejamento, Estudar e Registros, com ações de renomear, favoritar, excluir cronogramas e excluir registros individualmente ou em lote.
- Depende do change `cronograma` já implementado e arquivado: as capabilities modificadas só existem nas specs principais depois do arquivamento dele.
- Não altera Docker, tema claro/escuro, ausência de backend nem o funcionamento offline.

## Fora de escopo

- Duplicar ou arquivar cronogramas e desfazer ou recuperar cronogramas e registros excluídos.
- Histórico de auditoria ou lixeira das alterações e exclusões.
- Gráficos, relatórios ou comparações entre cronogramas além do resumo do painel.
- Contas, sincronização, exportação/importação e serviços externos (mantém o escopo atual).
- Alterar o cálculo de totais/progresso de metas e as regras internas de planejamento, timer e registro: eles permanecem como definidos e passam a ser aplicados por cronograma.
