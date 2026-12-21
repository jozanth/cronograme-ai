# Spec Delta

## MODIFIED Requirements

### Requirement: Registro automático de sessões
Ao final de cada sessão, concluída ou interrompida, o sistema SHALL criar automaticamente um registro local contendo o cronograma de origem, disciplina, subtópico quando houver, data e hora de início, data e hora de fim, tempo de foco líquido em segundos e status.

#### Scenario: Registrar sessão concluída
- **WHEN** a sessão chega ao fim do último bloco de foco
- **THEN** um registro é criado com status concluída, o cronograma de origem, a disciplina, o subtópico quando houver e o foco líquido somado dos blocos de foco

#### Scenario: Registrar sessão interrompida
- **WHEN** o usuário encerra manualmente uma sessão ativa
- **THEN** um registro é criado com status interrompida, o cronograma de origem e o foco líquido acumulado até o encerramento

#### Scenario: Registrar uma única vez por sessão
- **WHEN** uma sessão é finalizada
- **THEN** o sistema cria exatamente um registro para ela, sem duplicar registros em novas atualizações da tela

#### Scenario: Registro pertence ao cronograma de origem
- **WHEN** uma sessão finalizada é registrada
- **THEN** o registro é atribuído ao cronograma em que a sessão foi iniciada e não aparece nos dados de outros cronogramas

### Requirement: Horas líquidas por disciplina
O sistema SHALL calcular e exibir, no cronograma selecionado, o total acumulado de horas líquidas de cada disciplina desse cronograma somando o foco líquido de todas as sessões registradas do cronograma vinculadas a ela, incluindo subtópicos diferentes e sessões interrompidas.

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

### Requirement: Histórico de sessões
O sistema SHALL exibir, no cronograma selecionado, o histórico das sessões registradas nele em ordem do mais recente para o mais antigo, com disciplina, subtópico quando houver, data e hora, tempo líquido e status.

#### Scenario: Exibir nova sessão no histórico
- **WHEN** uma sessão é finalizada
- **THEN** o novo registro aparece no topo do histórico do cronograma da sessão sem necessidade de recarregar a página

#### Scenario: Conteúdo de cada registro
- **WHEN** um registro do histórico é exibido
- **THEN** ele mostra disciplina, subtópico quando houver, data e hora, tempo líquido e status concluída ou interrompida

#### Scenario: Isolar histórico por cronograma
- **WHEN** existem sessões registradas em cronogramas diferentes
- **THEN** o histórico do cronograma selecionado exibe apenas as sessões desse cronograma
