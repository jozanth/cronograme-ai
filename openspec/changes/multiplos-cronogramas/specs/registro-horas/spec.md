# Spec Delta

## MODIFIED Requirements

### Requirement: Registro automático por bloco de foco
O sistema SHALL criar automaticamente um registro local para cada bloco de foco executado, contendo o cronograma de origem (`cronogramaId` e nome no momento do registro), `sessionId` comum à sessão, `blockIndex`, disciplina e seu nome, subtópico e nome quando houver, a data local de início da sessão, início e fim do bloco, tempo de foco líquido em segundos e status.

#### Scenario: Registrar sessão concluída com vários blocos
- **WHEN** uma sessão com três blocos de foco chega ao fim do último bloco
- **THEN** são criados três registros com status `concluida`, o mesmo `sessionId`, índices de bloco distintos e o cronograma de origem, cada um com a disciplina, o subtópico quando houver e o tempo líquido do seu bloco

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

#### Scenario: Incluir subtópicos no total da disciplina
- **WHEN** sessões da mesma disciplina foram vinculadas a subtópicos diferentes ou sem subtópico
- **THEN** todas compõem o total acumulado da disciplina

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
