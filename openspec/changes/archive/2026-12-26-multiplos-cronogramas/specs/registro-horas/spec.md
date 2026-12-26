# Spec Delta

## MODIFIED Requirements

### Requirement: Registro automático por bloco de foco
O sistema SHALL criar automaticamente um registro local para cada bloco de foco executado, contendo o cronograma de origem (`cronogramaId` e nome no momento do registro), `sessionId` comum à sessão, `blockIndex`, disciplina e seu nome, subtópico e nome quando houver, a data local de início da sessão, início e fim do bloco, tempo de foco líquido em segundos e status.

#### Scenario: Registrar sessão concluída com vários blocos
- **WHEN** uma sessão com três blocos de foco chega ao fim do último bloco
- **THEN** são criados três registros com status `concluida`, o mesmo `sessionId`, índices de bloco distintos e o cronograma de origem, cada um com a disciplina, o subtópico quando houver e o tempo líquido do seu bloco

#### Scenario: Identificar sessão e ordem dos blocos
- **WHEN** uma sessão gera registros de mais de um bloco
- **THEN** todos os registros compartilham o mesmo `sessionId` e possuem `blockIndex` distintos na ordem executada

#### Scenario: Registrar interrupção durante bloco de foco
- **WHEN** o usuário encerra manualmente uma sessão durante um bloco de foco
- **THEN** os blocos concluídos permanecem com status `concluida`, o bloco em curso gera um registro `interrompida` com o foco parcial (inclusive zero) e os blocos não iniciados não geram registros, todos no cronograma de origem

#### Scenario: Registro pertence ao cronograma de origem
- **WHEN** uma sessão finalizada é registrada
- **THEN** os registros são atribuídos ao cronograma em que a sessão foi iniciada e não aparecem nos dados de outros cronogramas

### Requirement: Unicidade de registro por bloco
Cada bloco executado MUST possuir exatamente um registro no cronograma de origem, identificado de forma única por `sessionId` e `blockIndex`, sem duplicação em atualizações da tela, finalização, recarga ou recuperação de sessão ativa.

#### Scenario: Registrar uma única vez por bloco
- **WHEN** a sessão é finalizada, a tela é atualizada repetidamente ou o app é recarregado após a recuperação
- **THEN** cada bloco executado possui exatamente um registro no cronograma de origem, sem duplicação para o mesmo `sessionId` e `blockIndex`

#### Scenario: Recuperar sessão ativa com blocos concluídos
- **WHEN** o app é recarregado com uma sessão ativa salva no meio de um bloco de foco
- **THEN** os blocos concluídos anteriormente continuam com seus registros `concluida` e o bloco em curso gera um único registro `interrompida` com o foco parcial salvo, no cronograma de origem

### Requirement: Horas líquidas por disciplina
O sistema SHALL calcular e exibir, no cronograma selecionado, o total acumulado de horas líquidas de cada disciplina desse cronograma somando o foco líquido de todas as sessões e blocos registrados do cronograma vinculadas a ela, incluindo subtópicos diferentes e sessões interrompidas.

#### Scenario: Somar sessões da disciplina
- **WHEN** uma disciplina possui sessões concluídas e interrompidas em datas diferentes
- **THEN** o total por disciplina é a soma do foco líquido de todas elas

#### Scenario: Somar sessões e blocos da disciplina
- **WHEN** uma disciplina possui vários registros de blocos, em datas diferentes, concluídos ou interrompidos
- **THEN** o total por disciplina é a soma do foco líquido de todos eles

#### Scenario: Separar totais em sessão com várias disciplinas
- **WHEN** uma sessão gera registros de blocos das disciplinas A e B
- **THEN** o total de A soma apenas os blocos de A e o total de B soma apenas os blocos de B

#### Scenario: Incluir subtópicos no total da disciplina
- **WHEN** sessões da mesma disciplina foram vinculadas a subtópicos diferentes ou sem subtópico
- **THEN** todas compõem o total acumulado da disciplina

#### Scenario: Disciplina sem registros
- **WHEN** uma disciplina cadastrada ainda não possui registros de blocos
- **THEN** o total de horas líquidas dela é exibido como zero

#### Scenario: Disciplina sem sessões
- **WHEN** uma disciplina cadastrada ainda não possui sessões registradas
- **THEN** o total de horas líquidas dela é exibido como zero

#### Scenario: Preservar total de disciplina removida
- **WHEN** uma disciplina com sessões registradas é removida do planejamento
- **THEN** o total histórico dela continua exibido com o nome registrado e permanece somando nos totais do dia do cronograma ao qual pertencia

#### Scenario: Separar disciplinas de mesmo nome em cronogramas diferentes
- **WHEN** disciplinas com o mesmo nome existem em dois cronogramas e cada uma possui sessões registradas
- **THEN** o total exibido em cada cronograma considera apenas as sessões da sua própria disciplina

### Requirement: Horas líquidas gerais do dia
O sistema SHALL calcular e exibir, no cronograma selecionado, as horas líquidas gerais de cada dia como a soma do foco líquido de todos os registros desse cronograma atribuídos àquele dia calendário local, abrangendo todas as suas disciplinas e sessões concluídas ou interrompidas.

#### Scenario: Somar disciplinas estudadas no dia
- **WHEN** no mesmo dia há sessões registradas de duas ou mais disciplinas do cronograma selecionado
- **THEN** o total geral do dia é a soma das horas líquidas de todas elas naquele dia

#### Scenario: Separar totais por dia
- **WHEN** existem sessões em dias diferentes
- **THEN** o total geral de cada dia considera apenas as sessões atribuídas àquele dia

#### Scenario: Incluir registros interrompidos no dia
- **WHEN** um bloco interrompido é registrado em um dia
- **THEN** o foco líquido parcial dele é somado ao total geral daquele dia

#### Scenario: Incluir sessões interrompidas no dia
- **WHEN** uma sessão interrompida é registrada em um dia
- **THEN** o foco líquido parcial dela é somado ao total geral daquele dia

#### Scenario: Dia sem estudo
- **WHEN** um dia não possui nenhuma sessão registrada
- **THEN** o total geral desse dia é exibido como zero

#### Scenario: Não incluir sessões de outros cronogramas
- **WHEN** o cronograma selecionado e outro cronograma possuem sessões no mesmo dia
- **THEN** o total geral do dia exibido no cronograma selecionado soma apenas as sessões dele, e o total consolidado de todos os cronogramas é exibido no painel

### Requirement: Progresso das metas por escopo
Para cada meta com carga horária do cronograma selecionado, o sistema SHALL exibir o progresso como a soma do foco líquido acumulado dos registros desse cronograma dentro do escopo da meta, sem reset periódico e sem considerar sessões de outros cronogramas. Metas de disciplina inteira consideram todos os registros da disciplina no cronograma; metas de subtópicos consideram apenas os registros do cronograma cujo subtópico pertence ao escopo.

#### Scenario: Progresso de meta de disciplina inteira
- **WHEN** uma meta de disciplina inteira do cronograma tem alvo de 10 horas e a disciplina possui 2 horas em registros do cronograma com subtópicos diferentes e sem subtópico
- **THEN** o sistema exibe que 2 horas foram estudadas de 10 horas

#### Scenario: Progresso de meta de subtópicos
- **WHEN** uma meta do cronograma tem escopo dos subtópicos S1 e S2 e a disciplina possui registros do cronograma em S1, S2 e S3
- **THEN** o progresso soma apenas os tempos líquidos dos registros de S1 e S2, ignorando S3

#### Scenario: Registro sem subtópico em meta de subtópicos
- **WHEN** uma meta tem escopo de subtópicos e existem registros da disciplina sem subtópico
- **THEN** esses registros não são somados ao progresso da meta de subtópicos

#### Scenario: Metas da mesma disciplina com progressos independentes
- **WHEN** uma disciplina possui uma meta de disciplina inteira e uma meta de um subtópico no mesmo cronograma
- **THEN** cada meta calcula seu progresso apenas com os registros do seu escopo, podendo uma estar atingida e a outra não

#### Scenario: Isolar progresso das metas entre cronogramas
- **WHEN** disciplinas de mesmo nome em cronogramas diferentes possuem metas e cada cronograma tem sessões próprias
- **THEN** o progresso da meta de cada cronograma considera apenas os registros do cronograma dela

### Requirement: Histórico de blocos registrados
O sistema SHALL exibir, no cronograma selecionado, o histórico dos blocos registrados nele em ordem do mais recente para o mais antigo, com disciplina, subtópico quando houver, data e hora, tempo líquido e status. Cada bloco de foco executado SHALL aparecer como um registro individual, inclusive quando vários blocos pertencem à mesma sessão.

#### Scenario: Exibir novo registro no histórico
- **WHEN** um bloco de foco é concluído ou interrompido
- **THEN** o novo registro aparece no topo do histórico sem necessidade de recarregar a página

#### Scenario: Exibir nova sessão no histórico
- **WHEN** uma sessão é finalizada
- **THEN** os novos registros de blocos aparecem no topo do histórico do cronograma da sessão sem necessidade de recarregar a página

#### Scenario: Conteúdo de cada registro
- **WHEN** um registro do histórico é exibido
- **THEN** ele mostra disciplina, subtópico quando houver, data e hora, tempo líquido e status concluída ou interrompida

#### Scenario: Vários blocos da mesma sessão no histórico
- **WHEN** uma sessão gera registros de blocos de disciplinas diferentes no mesmo cronograma
- **THEN** cada bloco é exibido individualmente com a sua disciplina, subtópico, horário e tempo líquido

#### Scenario: Isolar histórico por cronograma
- **WHEN** existem sessões registradas em cronogramas diferentes
- **THEN** o histórico do cronograma selecionado exibe apenas as sessões desse cronograma

## ADDED Requirements

### Requirement: Exclusão individual e em lote de registros

O sistema SHALL permitir selecionar um ou mais registros do histórico do cronograma selecionado e excluí-los após confirmação explícita em um `<dialog>`. A exclusão MUST remover somente os registros selecionados, preservar os demais blocos e recalcular imediatamente totais, progresso das metas e total consolidado do painel, persistindo a alteração.

#### Scenario: Selecionar registro para exclusão
- **WHEN** o usuário marca o controle de seleção de um registro na tabela ou no card do histórico
- **THEN** o registro fica selecionado e a ação de excluir selecionados é habilitada com a contagem de registros selecionados

#### Scenario: Selecionar todos os registros
- **WHEN** o usuário aciona a seleção de todos os registros do histórico
- **THEN** todos os registros do cronograma selecionado ficam selecionados e o controle de seleção total reflete o estado parcial quando apenas parte deles está marcada

#### Scenario: Excluir um único registro
- **WHEN** o usuário seleciona um registro, aciona a exclusão e confirma no diálogo
- **THEN** somente esse registro é removido, os demais blocos da mesma sessão são preservados e os totais, o progresso das metas e o total consolidado são atualizados imediatamente

#### Scenario: Excluir vários registros de uma vez
- **WHEN** o usuário seleciona dois ou mais registros, aciona a exclusão e confirma no diálogo
- **THEN** todos os registros selecionados são removidos na mesma operação, os não selecionados permanecem e os totais e o progresso das metas são recalculados imediatamente

#### Scenario: Confirmação da exclusão de registros
- **WHEN** o usuário aciona a exclusão dos registros selecionados
- **THEN** um diálogo de confirmação informa a quantidade e o tempo total dos registros que serão excluídos permanentemente, que os totais e o progresso das metas serão recalculados e que a ação não pode ser desfeita, com botões Cancelar e Excluir e foco inicial em Cancelar

#### Scenario: Cancelar exclusão de registros
- **WHEN** o usuário cancela, pressiona Esc ou fecha o diálogo de confirmação
- **THEN** nenhum registro é removido e a seleção é mantida

#### Scenario: Sucesso da exclusão de registros
- **WHEN** a exclusão dos registros selecionados é concluída
- **THEN** o sistema exibe um modal de sucesso contextual com a quantidade de registros excluídos, limpa a seleção e posiciona o foco inicial no botão Entendi

#### Scenario: Excluir todos os registros do histórico
- **WHEN** todos os registros do cronograma selecionado são excluídos
- **THEN** o histórico exibe o estado vazio de nenhum bloco registrado e os totais ficam zerados

#### Scenario: Limpar seleção ao trocar de cronograma
- **WHEN** o usuário troca o cronograma selecionado ou sai da tela de Registros
- **THEN** a seleção de registros é limpa e nenhum registro de outro cronograma é afetado

#### Scenario: Preservar exclusão de registros após recarregar
- **WHEN** o usuário exclui registros e recarrega a página no mesmo navegador
- **THEN** os registros excluídos não retornam e os totais e o progresso das metas permanecem recalculados
