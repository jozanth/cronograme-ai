# Spec Delta

## Purpose

Registrar automaticamente cada bloco de foco estudado e calcular as horas líquidas por disciplina e gerais do dia, considerando apenas o tempo efetivamente cumprido em blocos de foco, além de exibir o histórico de blocos e o progresso das metas conforme o escopo de cada meta.

## ADDED Requirements

### Requirement: Registro automático por bloco de foco
O sistema SHALL criar automaticamente um registro local para cada bloco de foco executado. Cada registro MUST conter `sessionId` comum à sessão, `blockIndex`, disciplina e seu nome no momento do registro, subtópico e nome quando houver, a data local de início da sessão, início e fim do bloco, tempo de foco líquido em segundos e status.

#### Scenario: Registrar sessão concluída com vários blocos
- **WHEN** uma sessão com três blocos de foco chega ao fim do último bloco
- **THEN** são criados três registros com status `concluida`, o mesmo `sessionId`, índices de bloco distintos, cada um com a disciplina, o subtópico quando houver e o tempo líquido do seu bloco

#### Scenario: Identificar sessão e ordem dos blocos
- **WHEN** uma sessão gera registros de mais de um bloco
- **THEN** todos os registros compartilham o mesmo `sessionId` e possuem `blockIndex` distintos na ordem executada

### Requirement: Status dos registros por bloco
Blocos de foco concluídos MUST ter status `concluida`. O bloco de foco em curso interrompido manualmente ou por recuperação MUST ter status `interrompida` com o foco parcial decorrido, inclusive zero segundos. Intervalos e blocos não iniciados MUST NOT gerar registros, e blocos já concluídos MUST permanecer `concluida` após uma interrupção.

#### Scenario: Registrar interrupção durante bloco de foco
- **WHEN** o usuário encerra manualmente a sessão durante um bloco de foco
- **THEN** os blocos já concluídos permanecem registrados como `concluida`, o bloco em curso gera um registro `interrompida` com o foco parcial acumulado e os blocos ainda não iniciados não geram registros

#### Scenario: Registrar interrupção durante intervalo
- **WHEN** o usuário encerra manualmente a sessão durante um intervalo
- **THEN** os blocos já concluídos permanecem registrados como `concluida` e nenhum registro adicional é criado para o intervalo

#### Scenario: Interromper sem foco decorrido
- **WHEN** o usuário encerra a sessão durante o primeiro bloco de foco antes de completar qualquer segundo de foco
- **THEN** é criado um registro `interrompida` com tempo líquido igual a zero para esse bloco

### Requirement: Unicidade de registro por bloco
Cada bloco executado MUST possuir exatamente um registro, identificado de forma única por `sessionId` e `blockIndex`, sem duplicação em atualizações da tela, finalização, recarga ou recuperação de sessão ativa.

#### Scenario: Registrar uma única vez por bloco
- **WHEN** a sessão é finalizada, a tela é atualizada repetidamente ou o app é recarregado após a recuperação
- **THEN** cada bloco executado possui exatamente um registro, sem duplicação para o mesmo `sessionId` e `blockIndex`

#### Scenario: Recuperar sessão ativa com blocos concluídos
- **WHEN** o app é recarregado com uma sessão ativa salva no meio de um bloco de foco
- **THEN** os blocos concluídos anteriormente continuam com seus registros `concluida` e o bloco em curso gera um único registro `interrompida` com o foco parcial salvo

### Requirement: Cálculo do tempo líquido
O tempo líquido de cada registro SHALL ser a soma dos períodos efetivamente decorridos no respectivo bloco de foco. O tempo líquido de uma sessão SHALL ser a soma dos tempos líquidos dos seus registros de blocos de foco, excluindo intervalos, períodos congelados pela pausa de emergência e qualquer tempo fora da sessão.

#### Scenario: Intervalos não contam
- **WHEN** uma sessão registra blocos de foco e intervalos completos
- **THEN** o tempo líquido inclui apenas a duração dos blocos de foco e nenhum segundo dos intervalos

#### Scenario: Pausa de emergência não conta
- **WHEN** o timer permanece congelado pela pausa de emergência durante um bloco de foco
- **THEN** o período congelado não é somado ao tempo líquido do bloco nem da sessão

#### Scenario: Foco parcial na interrupção
- **WHEN** o usuário interrompe a sessão durante um bloco de foco já iniciado
- **THEN** os segundos de foco decorridos até a interrupção são somados ao tempo líquido do registro interrompido e da sessão

#### Scenario: Interrupção sem foco decorrido
- **WHEN** o usuário interrompe a sessão antes de completar qualquer segundo de foco
- **THEN** o registro é criado com tempo líquido igual a zero

### Requirement: Atribuição da sessão ao dia
Todos os registros de blocos de uma sessão SHALL ser atribuídos ao dia calendário local em que a sessão foi iniciada, mesmo que a sessão atravesse a meia-noite, e essa data SHALL ser usada nos totais gerais do dia.

#### Scenario: Sessão que atravessa a meia-noite
- **WHEN** uma sessão começa às 23:50 e termina às 00:10 do dia seguinte
- **THEN** todos os registros de blocos dela são atribuídos ao dia local de início e não ao dia seguinte

#### Scenario: Uso do dia calendário local
- **WHEN** o sistema registra ou agrupa registros por dia
- **THEN** utiliza a data do calendário local do dispositivo, não a data UTC

### Requirement: Horas líquidas por disciplina
O sistema SHALL calcular e exibir o total acumulado de horas líquidas de cada disciplina somando o foco líquido de todos os registros vinculados a ela, incluindo todos os subtópicos e sessões interrompidas. Em uma sessão com várias disciplinas, cada registro MUST contribuir apenas para o total da sua própria disciplina.

#### Scenario: Somar sessões e blocos da disciplina
- **WHEN** uma disciplina possui vários registros de blocos, em datas diferentes, concluídos ou interrompidos
- **THEN** o total por disciplina é a soma do foco líquido de todos eles

#### Scenario: Separar totais em sessão com várias disciplinas
- **WHEN** uma sessão gera registros de blocos das disciplinas A e B
- **THEN** o total de A soma apenas os blocos de A e o total de B soma apenas os blocos de B

#### Scenario: Incluir subtópicos no total da disciplina
- **WHEN** registros da mesma disciplina foram vinculados a subtópicos diferentes ou sem subtópico
- **THEN** todos compõem o total acumulado da disciplina

#### Scenario: Disciplina sem registros
- **WHEN** uma disciplina cadastrada ainda não possui registros de blocos
- **THEN** o total de horas líquidas dela é exibido como zero

#### Scenario: Preservar total de disciplina removida
- **WHEN** uma disciplina com registros é removida do planejamento
- **THEN** o total histórico dela continua exibido com o nome registrado e permanece somando nos totais gerais dos dias

### Requirement: Horas líquidas gerais do dia
O sistema SHALL calcular e exibir as horas líquidas gerais de cada dia como a soma do foco líquido de todos os registros atribuídos àquele dia calendário local, abrangendo todas as disciplinas e registros concluídos ou interrompidos, sem contar intervalos.

#### Scenario: Somar disciplinas estudadas no dia
- **WHEN** no mesmo dia há registros de blocos de duas ou mais disciplinas
- **THEN** o total geral do dia é a soma das horas líquidas de todos esses registros naquele dia

#### Scenario: Separar totais por dia
- **WHEN** existem registros em dias diferentes
- **THEN** o total geral de cada dia considera apenas os registros atribuídos àquele dia

#### Scenario: Incluir registros interrompidos no dia
- **WHEN** um bloco interrompido é registrado em um dia
- **THEN** o foco líquido parcial dele é somado ao total geral daquele dia

#### Scenario: Dia sem estudo
- **WHEN** um dia não possui nenhum registro
- **THEN** o total geral desse dia é exibido como zero

### Requirement: Histórico de blocos registrados
O sistema SHALL exibir o histórico de registros em ordem do mais recente para o mais antigo, com disciplina, subtópico quando houver, data e hora, tempo líquido e status. Cada bloco de foco executado SHALL aparecer como um registro individual, inclusive quando vários blocos pertencem à mesma sessão.

#### Scenario: Exibir novo registro no histórico
- **WHEN** um bloco de foco é concluído ou interrompido
- **THEN** o novo registro aparece no topo do histórico sem necessidade de recarregar a página

#### Scenario: Conteúdo de cada registro
- **WHEN** um registro do histórico é exibido
- **THEN** ele mostra disciplina, subtópico quando houver, data e hora, tempo líquido e status concluída ou interrompida

#### Scenario: Vários blocos da mesma sessão no histórico
- **WHEN** uma sessão gera registros de blocos de disciplinas diferentes
- **THEN** cada bloco é exibido individualmente com a sua disciplina, subtópico, horário e tempo líquido

### Requirement: Progresso das metas por escopo
Para cada meta com carga horária, o sistema SHALL exibir o progresso como a soma do foco líquido acumulado dos registros dentro do escopo da meta, sem reset periódico. Metas de disciplina inteira consideram todos os registros da disciplina; metas de subtópicos consideram apenas os registros cujo subtópico pertence ao escopo.

#### Scenario: Progresso de meta de disciplina inteira
- **WHEN** uma meta de disciplina inteira tem alvo de 10 horas e a disciplina possui 2 horas em registros com subtópicos diferentes e sem subtópico
- **THEN** o sistema exibe que 2 horas foram estudadas de 10 horas

#### Scenario: Progresso de meta de subtópicos
- **WHEN** uma meta tem escopo dos subtópicos S1 e S2 e a disciplina possui registros em S1, S2 e S3
- **THEN** o progresso soma apenas os tempos líquidos dos registros de S1 e S2, ignorando S3

#### Scenario: Registro sem subtópico em meta de subtópicos
- **WHEN** uma meta tem escopo de subtópicos e existem registros da disciplina sem subtópico
- **THEN** esses registros não são somados ao progresso da meta de subtópicos

#### Scenario: Metas da mesma disciplina com progressos independentes
- **WHEN** uma disciplina possui uma meta de disciplina inteira e uma meta de um subtópico
- **THEN** cada meta calcula seu progresso apenas com os registros do seu escopo, podendo uma estar atingida e a outra não

### Requirement: Estado e prazo das metas
O sistema SHALL indicar quando uma meta for atingida e exibir o prazo quando houver, indicando quando estiver vencido. Metas diferentes da mesma disciplina MUST ter progresso e estado calculados de forma independente.

#### Scenario: Indicar meta atingida
- **WHEN** o total líquido acumulado dentro do escopo da meta alcança ou supera a carga horária alvo
- **THEN** a meta é indicada como atingida

#### Scenario: Indicar prazo vencido
- **WHEN** a data atual é posterior ao prazo da meta e a carga horária alvo não foi atingida
- **THEN** a meta é indicada como com prazo vencido

#### Scenario: Meta apenas com prazo
- **WHEN** a meta possui prazo e não possui carga horária alvo
- **THEN** o sistema exibe o prazo e seu estado de vencimento sem exibir progresso de carga horária

### Requirement: Atualização imediata dos totais
Após cada bloco de foco ser concluído ou interrompido, os totais por disciplina, os totais gerais do dia, o histórico e o progresso das metas SHALL refletir o novo registro imediatamente.

#### Scenario: Atualizar totais ao encerrar bloco
- **WHEN** um bloco de foco é concluído ou a sessão é interrompida
- **THEN** os totais e o progresso das metas são atualizados sem exigir recarregar a página

#### Scenario: Atualizar total do dia após interrupção
- **WHEN** uma sessão é interrompida e o bloco parcial é registrado
- **THEN** o total geral do dia da sessão, o total da disciplina e o progresso das metas do escopo já incluem o foco parcial registrado
