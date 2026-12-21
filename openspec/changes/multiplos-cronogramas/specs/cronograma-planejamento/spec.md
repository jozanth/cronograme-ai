# Spec Delta

## ADDED Requirements

### Requirement: Escopo do planejamento por cronograma

O planejamento SHALL pertencer ao cronograma selecionado: disciplinas, subtópicos, entradas da grade e metas MUST ser independentes entre cronogramas, e editar ou remover um item MUST afetar somente o cronograma ao qual ele pertence.

#### Scenario: Disciplinas independentes entre cronogramas
- **WHEN** dois cronogramas possuem disciplinas com o mesmo nome e o usuário edita ou remove uma delas
- **THEN** a disciplina do outro cronograma permanece inalterada

#### Scenario: Grade independente entre cronogramas
- **WHEN** dois cronogramas possuem entradas no mesmo dia e horário
- **THEN** cada planejamento exibe apenas as entradas do próprio cronograma

#### Scenario: Metas independentes entre cronogramas
- **WHEN** disciplinas de mesmo nome em cronogramas diferentes possuem metas
- **THEN** o progresso de cada meta considera apenas as sessões do cronograma dela

#### Scenario: Rejeitar vínculo com outro cronograma
- **WHEN** o usuário tenta salvar uma entrada da grade com uma disciplina que não pertence ao cronograma selecionado
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

## MODIFIED Requirements

### Requirement: Cadastro e edição de disciplinas
O sistema SHALL permitir criar e editar disciplinas no cronograma selecionado, com nome obrigatório, não vazio e único dentro desse cronograma. Tentativas de salvar com nome vazio ou já existente no mesmo cronograma MUST ser rejeitadas com mensagem em pt-BR.

#### Scenario: Criar disciplina válida
- **WHEN** o usuário informa um nome único dentro do cronograma selecionado e não vazio e confirma
- **THEN** o sistema cria a disciplina no cronograma selecionado e a disponibiliza para a grade, as metas e o timer desse cronograma

#### Scenario: Rejeitar nome vazio
- **WHEN** o usuário tenta salvar uma disciplina com nome vazio
- **THEN** o sistema não cria a disciplina e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar nome duplicado
- **WHEN** o usuário tenta salvar uma disciplina com nome já cadastrado no mesmo cronograma
- **THEN** o sistema não cria nem altera a disciplina e exibe mensagem de erro em pt-BR

#### Scenario: Editar nome da disciplina
- **WHEN** o usuário altera o nome de uma disciplina existente para outro nome válido no mesmo cronograma
- **THEN** o novo nome passa a ser exibido na lista de disciplinas, na grade, nas metas e no timer do cronograma selecionado

#### Scenario: Permitir mesmo nome em cronogramas diferentes
- **WHEN** o usuário cria, em um cronograma, uma disciplina com nome já usado em outro cronograma
- **THEN** o sistema aceita e cria a disciplina, pois a unicidade de nome é restrita ao cronograma

### Requirement: Validação de horários da grade
O sistema MUST rejeitar entradas de grade cujo horário de fim não seja posterior ao horário de início ou que se sobreponham a outra entrada do mesmo dia da semana no cronograma selecionado, exibindo mensagem em pt-BR.

#### Scenario: Rejeitar fim anterior ou igual ao início
- **WHEN** o usuário informa um horário de fim igual ou anterior ao horário de início
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar sobreposição no mesmo dia
- **WHEN** o usuário tenta salvar uma entrada cujo intervalo de horário se sobrepõe a outra entrada do mesmo dia da semana no mesmo cronograma
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

#### Scenario: Permitir horários adjacentes
- **WHEN** uma entrada começa exatamente no horário em que outra do mesmo dia termina
- **THEN** o sistema aceita e salva a entrada

#### Scenario: Permitir mesmo horário em cronogramas diferentes
- **WHEN** dois cronogramas possuem entradas no mesmo dia e horário
- **THEN** o sistema aceita e salva ambas, pois as grades semanais são independentes
