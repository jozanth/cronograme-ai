# Spec Delta

## Purpose

Registrar automaticamente as sessões estudadas e calcular as horas líquidas por disciplina e gerais do dia, considerando apenas o tempo efetivamente cumprido em blocos de foco e exibindo o progresso das metas.

## ADDED Requirements

### Requirement: Registro automático de sessões
Ao final de cada sessão, concluída ou interrompida, o sistema SHALL criar automaticamente um registro local contendo disciplina, subtópico quando houver, data e hora de início, data e hora de fim, tempo de foco líquido em segundos e status.

#### Scenario: Registrar sessão concluída
- **WHEN** a sessão chega ao fim do último bloco de foco
- **THEN** um registro é criado com status concluída, a disciplina, o subtópico quando houver e o foco líquido somado dos blocos de foco

#### Scenario: Registrar sessão interrompida
- **WHEN** o usuário encerra manualmente uma sessão ativa
- **THEN** um registro é criado com status interrompida e o foco líquido acumulado até o encerramento

#### Scenario: Registrar uma única vez por sessão
- **WHEN** uma sessão é finalizada
- **THEN** o sistema cria exatamente um registro para ela, sem duplicar registros em novas atualizações da tela

### Requirement: Cálculo do tempo líquido da sessão
O tempo líquido de uma sessão SHALL ser a soma dos períodos efetivamente decorridos em blocos de foco, excluindo intervalos, períodos congelados pela pausa de emergência e qualquer tempo fora da sessão.

#### Scenario: Intervalos não contam
- **WHEN** uma sessão registra blocos de foco e intervalos completos
- **THEN** o tempo líquido inclui apenas a duração dos blocos de foco

#### Scenario: Pausa de emergência não conta
- **WHEN** o timer permanece congelado pela pausa de emergência durante a sessão
- **THEN** o período congelado não é somado ao tempo líquido da sessão

#### Scenario: Foco parcial na interrupção
- **WHEN** o usuário interrompe a sessão durante um bloco de foco já iniciado
- **THEN** os segundos de foco decorridos até a interrupção são somados ao tempo líquido

#### Scenario: Interrupção sem foco decorrido
- **WHEN** o usuário interrompe a sessão antes de completar qualquer segundo de foco
- **THEN** o registro é criado com tempo líquido igual a zero

### Requirement: Atribuição da sessão ao dia
Cada sessão SHALL ser atribuída ao dia calendário local em que foi iniciada, mesmo que atravesse a meia-noite, e essa data SHALL ser usada nos totais gerais do dia.

#### Scenario: Sessão que atravessa a meia-noite
- **WHEN** uma sessão começa às 23:50 e termina às 00:10 do dia seguinte
- **THEN** todo o foco líquido dela é atribuído ao dia local de início

#### Scenario: Uso do dia calendário local
- **WHEN** o sistema registra ou agrupa uma sessão por dia
- **THEN** utiliza a data do calendário local do dispositivo, não a data UTC

### Requirement: Horas líquidas por disciplina
O sistema SHALL calcular e exibir o total acumulado de horas líquidas de cada disciplina somando o foco líquido de todas as sessões registradas vinculadas a ela, incluindo subtópicos diferentes e sessões interrompidas.

#### Scenario: Somar sessões da disciplina
- **WHEN** uma disciplina possui sessões concluídas e interrompidas em datas diferentes
- **THEN** o total por disciplina é a soma do foco líquido de todas elas

#### Scenario: Incluir subtópicos no total da disciplina
- **WHEN** sessões da mesma disciplina foram vinculadas a subtópicos diferentes
- **THEN** todas compõem o total acumulado da disciplina

#### Scenario: Disciplina sem sessões
- **WHEN** uma disciplina cadastrada ainda não possui sessões registradas
- **THEN** o total de horas líquidas dela é exibido como zero

#### Scenario: Preservar total de disciplina removida
- **WHEN** uma disciplina com sessões registradas é removida do planejamento
- **THEN** o total histórico dela continua exibido com o nome registrado e permanece somando nos totais gerais dos dias

### Requirement: Horas líquidas gerais do dia
O sistema SHALL calcular e exibir as horas líquidas gerais de cada dia como a soma do foco líquido de todos os registros atribuídos àquele dia calendário local, abrangendo todas as disciplinas e sessões concluídas ou interrompidas.

#### Scenario: Somar disciplinas estudadas no dia
- **WHEN** no mesmo dia há sessões registradas de duas ou mais disciplinas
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

### Requirement: Histórico de sessões
O sistema SHALL exibir o histórico de sessões registradas em ordem do mais recente para o mais antigo, com disciplina, subtópico quando houver, data e hora, tempo líquido e status.

#### Scenario: Exibir nova sessão no histórico
- **WHEN** uma sessão é finalizada
- **THEN** o novo registro aparece no topo do histórico sem necessidade de recarregar a página

#### Scenario: Conteúdo de cada registro
- **WHEN** um registro do histórico é exibido
- **THEN** ele mostra disciplina, subtópico quando houver, data e hora, tempo líquido e status concluída ou interrompida

### Requirement: Progresso das metas
Para cada meta com carga horária, o sistema SHALL exibir o progresso como o total líquido acumulado de todas as sessões da disciplina em relação à carga alvo, sem reset periódico, e SHALL indicar quando a meta for atingida. Para metas com prazo, SHALL exibir a data e indicar quando o prazo estiver vencido.

#### Scenario: Exibir progresso parcial
- **WHEN** a meta de uma disciplina é de 10 horas e o total líquido acumulado dela é de 2 horas
- **THEN** o sistema exibe que 2 horas foram estudadas de 10 horas

#### Scenario: Indicar meta atingida
- **WHEN** o total líquido acumulado da disciplina alcança ou supera a carga horária alvo
- **THEN** a meta é indicada como atingida

#### Scenario: Indicar prazo vencido
- **WHEN** a data atual é posterior ao prazo da meta e a carga horária alvo não foi atingida
- **THEN** a meta é indicada como com prazo vencido

#### Scenario: Meta apenas com prazo
- **WHEN** a meta da disciplina possui prazo e não possui carga horária alvo
- **THEN** o sistema exibe o prazo e seu estado de vencimento sem exibir progresso de carga horária

### Requirement: Atualização imediata dos totais
Após cada sessão finalizada, os totais por disciplina, os totais gerais do dia, o histórico e o progresso das metas SHALL refletir o novo registro imediatamente.

#### Scenario: Atualizar totais ao encerrar
- **WHEN** uma sessão é concluída ou interrompida
- **THEN** os totais e o progresso das metas são atualizados sem exigir recarregar a página

#### Scenario: Atualizar total do dia após interrupção
- **WHEN** uma sessão é interrompida e registrada
- **THEN** o total geral do dia da sessão e o total da disciplina já incluem o foco parcial registrado
