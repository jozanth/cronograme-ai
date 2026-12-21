# Proposal

## Why

O app hoje planeja um único objetivo de estudo: disciplinas, grade, metas e sessões formam um planejamento só. Quem estuda para objetivos diferentes (curso, concurso, faculdade) não consegue separar disciplinas, metas e registros por objetivo nem enxergar o esforço dedicado a cada um, e acaba misturando tudo em uma grade única.

## What Changes

- Adicionar um **painel de visão geral** como tela inicial do app, com a lista de cronogramas existentes e a opção de criar novos.
- **Criar cronograma** com nome obrigatório e único; ao criar, o usuário entra nas configurações do novo cronograma (planejamento vazio).
- **Selecionar cronograma** existente no painel para torná-lo o contexto ativo de Planejamento, Estudar e Registros.
- Transformar o planejamento atual em um **contêiner por cronograma**: cada cronograma tem suas próprias disciplinas/subtópicos, grade semanal, metas, presets de timer e sessões registradas, com as mesmas regras já definidas no projeto aplicadas dentro do escopo dele.
- Exibir no painel o **resumo por cronograma** (horas líquidas de hoje, total acumulado e metas) e o **total geral do dia somando todos os cronogramas**.
- Manter a navegação entre painel e cronograma selecionado (Planejamento, Estudar, Registros), com retorno ao painel a qualquer momento.
- **Vincular a sessão ativa ao cronograma de origem** e impedir a troca de cronograma enquanto houver sessão ativa, com mensagem em pt-BR.
- **Migrar** os dados locais existentes de planejamento único para um cronograma inicial, preservando disciplinas, grade, metas e registros.

## Capabilities

### New Capabilities

- `painel-cronogramas`: painel inicial de visão geral com lista, criação e seleção de cronogramas, resumo por cronograma e total consolidado do dia.

### Modified Capabilities

- `cronograma-planejamento`: disciplinas, subtópicos, grade e metas passam a pertencer ao cronograma selecionado; unicidade de nomes e sobreposição de horários são validadas dentro de cada cronograma.
- `timer-sessao`: disciplina e subtópico disponíveis para a sessão vêm do cronograma selecionado; a sessão fica vinculada ao cronograma de origem e a troca de cronograma é bloqueada enquanto ela estiver ativa.
- `registro-horas`: registros, totais por disciplina, total do dia e histórico passam a considerar apenas o cronograma selecionado; o total consolidado do dia passa a ser exibido no painel.
- `execucao-local-docker`: a persistência local no navegador passa a abranger múltiplos cronogramas e todos os dados de cada um.

## Impact

- Altera o modelo de dados local (`AppState` → lista de cronogramas), com migração de `schemaVersion` e preservação dos dados existentes.
- Afeta o store central, os seletores de agregação, as telas de Planejamento, Estudar e Registros, e adiciona a tela de Painel.
- Depende do change `cronograma` já implementado e arquivado: as capabilities modificadas só existem nas specs principais depois do arquivamento dele.
- Não altera Docker, tema claro/escuro, ausência de backend nem o funcionamento offline.

## Fora de escopo

- Renomear, excluir, duplicar ou arquivar cronogramas.
- Gráficos, relatórios ou comparações entre cronogramas além do resumo do painel.
- Contas, sincronização, exportação/importação e serviços externos (mantém o escopo atual).
- Alterar as regras internas de planejamento, timer e registro: elas permanecem as já definidas e passam a ser aplicadas por cronograma.
