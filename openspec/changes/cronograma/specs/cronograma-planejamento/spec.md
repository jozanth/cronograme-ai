# Spec Delta

## Purpose

Permitir que o usuário organize seus estudos em disciplinas (com ou sem subtópicos), monte uma grade semanal personalizável e defina metas de carga horária e/ou prazo por disciplina, com edição e remoção locais.

## ADDED Requirements

### Requirement: Cadastro e edição de disciplinas
O sistema SHALL permitir criar e editar disciplinas com nome obrigatório, não vazio e único. Tentativas de salvar com nome vazio ou já existente MUST ser rejeitadas com mensagem em pt-BR.

#### Scenario: Criar disciplina válida
- **WHEN** o usuário informa um nome único e não vazio e confirma
- **THEN** o sistema cria a disciplina e a disponibiliza para a grade, as metas e o timer

#### Scenario: Rejeitar nome vazio
- **WHEN** o usuário tenta salvar uma disciplina com nome vazio
- **THEN** o sistema não cria a disciplina e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar nome duplicado
- **WHEN** o usuário tenta salvar uma disciplina com nome já cadastrado
- **THEN** o sistema não cria nem altera a disciplina e exibe mensagem de erro em pt-BR

#### Scenario: Editar nome da disciplina
- **WHEN** o usuário altera o nome de uma disciplina existente para outro nome válido
- **THEN** o novo nome passa a ser exibido na lista de disciplinas, na grade, nas metas e no timer

### Requirement: Remoção de disciplina
O sistema SHALL permitir remover uma disciplina cadastrada. Ao remover, a disciplina, seus subtópicos, suas entradas na grade, sua meta e seu preset MUST ser excluídos; os registros de sessões já gravados MUST ser preservados.

#### Scenario: Remover disciplina
- **WHEN** o usuário confirma a remoção de uma disciplina
- **THEN** a disciplina, seus subtópicos, suas entradas na grade, sua meta e seu preset deixam de existir e de ser oferecidos

#### Scenario: Preservar registros históricos
- **WHEN** uma disciplina que possui sessões registradas é removida
- **THEN** os registros históricos permanecem disponíveis com o nome que a disciplina tinha no momento do registro

### Requirement: Subtópicos opcionais por disciplina
Para cada disciplina, o sistema SHALL permitir optar entre manter apenas a disciplina ou habilitar subtópicos, podendo cadastrar, editar e remover subtópicos. Quando habilitados, os subtópicos MUST ter nomes não vazios e únicos dentro da disciplina.

#### Scenario: Manter apenas a disciplina
- **WHEN** o usuário mantém uma disciplina sem subtópicos
- **THEN** ela aparece diretamente nas escolhas de timer, grade e metas, sem exigir subtópico

#### Scenario: Habilitar subtópicos
- **WHEN** o usuário habilita subtópicos em uma disciplina e adiciona nomes válidos
- **THEN** os subtópicos ficam disponíveis para escolha no timer, na grade e nas metas da disciplina

#### Scenario: Rejeitar subtópico inválido
- **WHEN** o usuário tenta salvar um subtópico com nome vazio ou igual ao de outro subtópico da mesma disciplina
- **THEN** o sistema não cria nem altera o subtópico e exibe mensagem de erro em pt-BR

#### Scenario: Remover subtópico
- **WHEN** o usuário remove um subtópico de uma disciplina
- **THEN** ele deixa de ser oferecido no timer, na grade e nas metas, e os registros anteriores permanecem preservados

### Requirement: Entradas da grade semanal
O sistema SHALL permitir adicionar, editar e remover entradas na grade semanal, cada uma associando um dia da semana, horário de início, horário de fim e uma disciplina. Quando a disciplina tiver subtópicos, a entrada SHALL associar também um subtópico dela.

#### Scenario: Adicionar entrada na grade
- **WHEN** o usuário escolhe dia da semana, horário de início, horário de fim e disciplina (e subtópico, se houver) e salva
- **THEN** a entrada passa a ser exibida na grade semanal

#### Scenario: Exigir subtópico na grade
- **WHEN** o usuário tenta salvar uma entrada para uma disciplina que possui subtópicos sem escolher um deles
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

#### Scenario: Editar e remover entrada da grade
- **WHEN** o usuário edita ou remove uma entrada da grade
- **THEN** a grade semanal passa a refletir a alteração

### Requirement: Validação de horários da grade
O sistema MUST rejeitar entradas de grade cujo horário de fim não seja posterior ao horário de início ou que se sobreponham a outra entrada do mesmo dia da semana, exibindo mensagem em pt-BR.

#### Scenario: Rejeitar fim anterior ou igual ao início
- **WHEN** o usuário informa um horário de fim igual ou anterior ao horário de início
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar sobreposição no mesmo dia
- **WHEN** o usuário tenta salvar uma entrada cujo intervalo de horário se sobrepõe a outra entrada do mesmo dia da semana
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

#### Scenario: Permitir horários adjacentes
- **WHEN** uma entrada começa exatamente no horário em que outra do mesmo dia termina
- **THEN** o sistema aceita e salva a entrada

### Requirement: Metas por disciplina
O sistema SHALL permitir definir uma meta por disciplina informando carga horária alvo em horas e/ou prazo (data). Ao menos um dos campos MUST ser informado, e carga horária menor ou igual a zero MUST ser rejeitada com mensagem em pt-BR.

#### Scenario: Criar meta com carga horária
- **WHEN** o usuário informa carga horária maior que zero (com ou sem prazo) e confirma
- **THEN** a meta é salva para a disciplina e exibida no planejamento

#### Scenario: Criar meta apenas com prazo
- **WHEN** o usuário deixa a carga horária em branco e informa uma data de prazo válida
- **THEN** a meta é salva para a disciplina somente com o prazo

#### Scenario: Rejeitar meta sem campos ou com valores inválidos
- **WHEN** o usuário tenta salvar uma meta sem carga horária e sem prazo, com carga horária menor ou igual a zero ou com data inválida
- **THEN** o sistema não salva a meta e exibe mensagem de erro em pt-BR

#### Scenario: Editar ou remover meta
- **WHEN** o usuário altera os dados da meta da disciplina ou a remove
- **THEN** o planejamento passa a refletir os novos dados ou a ausência de meta daquela disciplina
