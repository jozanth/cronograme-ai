# cronograma-planejamento Specification

## Purpose

Permitir que o usuário organize seus estudos em disciplinas (com ou sem subtópicos), monte uma grade semanal personalizável e defina metas de carga horária e/ou prazo por disciplina inteira ou por subtópicos, com edição, remoção em cascata e confirmação com modal de sucesso em todas as remoções.

## Requirements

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

### Requirement: Remoção de disciplina
O sistema SHALL permitir remover uma disciplina cadastrada. Após a confirmação, a disciplina, seus subtópicos, suas entradas na grade, todas as suas metas e seu preset MUST ser excluídos; os registros de sessões já gravados MUST ser preservados.

#### Scenario: Remover disciplina
- **WHEN** o usuário confirma a remoção de uma disciplina
- **THEN** a disciplina, seus subtópicos, suas entradas na grade, todas as suas metas e seu preset deixam de existir e de ser oferecidos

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

### Requirement: Remoção de subtópico e atualização das metas
Remover um subtópico MUST retirá-lo das escolhas de timer e grade e do escopo das metas da disciplina, preservando os registros históricos. Metas de subtópicos que ficarem sem nenhum subtópico MUST ser removidas, enquanto metas de disciplina inteira MUST permanecer.

#### Scenario: Remover subtópico
- **WHEN** o usuário confirma a remoção de um subtópico de uma disciplina
- **THEN** ele deixa de ser oferecido no timer, na grade e nas metas, e os registros anteriores permanecem preservados

#### Scenario: Retirar subtópico removido do escopo das metas
- **WHEN** um subtópico é removido e existem metas daquela disciplina com escopo que inclui esse subtópico
- **THEN** o subtópico é retirado do escopo dessas metas, metas que ainda possuem outros subtópicos permanecem com os restantes e metas de subtópicos que ficaram sem nenhum são removidas

#### Scenario: Preservar metas de disciplina inteira ao remover subtópico
- **WHEN** um subtópico é removido e existe uma meta de disciplina inteira na mesma disciplina
- **THEN** a meta de disciplina inteira permanece inalterada

### Requirement: Entradas da grade semanal
O sistema SHALL permitir adicionar, editar e remover entradas na grade semanal, cada uma associando um dia da semana, horário de início, horário de fim e uma disciplina. Quando a disciplina tiver subtópicos, a entrada SHALL associar também um subtópico dela.

#### Scenario: Adicionar entrada na grade
- **WHEN** o usuário escolhe dia da semana, horário de início, horário de fim e disciplina (e subtópico, se houver) e salva
- **THEN** a entrada passa a ser exibida na grade semanal

#### Scenario: Exigir subtópico na grade
- **WHEN** o usuário tenta salvar uma entrada para uma disciplina que possui subtópicos sem escolher um deles
- **THEN** o sistema não salva a entrada e exibe mensagem de erro em pt-BR

#### Scenario: Editar e remover entrada da grade
- **WHEN** o usuário edita ou confirma a remoção de uma entrada da grade
- **THEN** a grade semanal passa a refletir a alteração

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

### Requirement: Múltiplas metas por disciplina
O sistema SHALL permitir criar e manter várias metas para uma mesma disciplina, cada uma com seu próprio identificador. Editar ou remover uma meta MUST NOT alterar as demais metas da disciplina.

#### Scenario: Criar várias metas para a mesma disciplina
- **WHEN** o usuário cria uma meta de disciplina inteira e outra meta de subtópicos para a mesma disciplina
- **THEN** as duas metas coexistem no planejamento, cada uma com seu escopo e seus próprios dados

#### Scenario: Editar ou remover meta
- **WHEN** o usuário altera os dados ou o escopo de uma meta ou confirma a remoção dela
- **THEN** o planejamento passa a refletir os novos dados ou a ausência daquela meta, mantendo as demais metas da disciplina intactas

### Requirement: Escopo das metas
Cada meta MUST ser vinculada a uma disciplina existente e ter escopo de disciplina inteira (padrão) ou de um ou mais subtópicos existentes dela. No escopo de subtópicos, ao menos um subtópico MUST ser informado e todos MUST pertencer à disciplina.

#### Scenario: Criar meta com escopo de subtópicos
- **WHEN** o usuário seleciona uma disciplina com subtópicos, escolhe o escopo de subtópicos, marca um ou mais subtópicos dela, preenche carga horária e/ou prazo e confirma
- **THEN** a meta é salva com o escopo dos subtópicos escolhidos e exibida no planejamento

#### Scenario: Rejeitar escopo de subtópicos inválido
- **WHEN** o usuário escolhe o escopo de subtópicos sem marcar nenhum subtópico ou com subtópico que não pertence à disciplina
- **THEN** o sistema não salva a meta e exibe mensagem de erro em pt-BR

### Requirement: Dados e validação das metas
Cada meta MUST informar carga horária alvo maior que zero e/ou prazo em data válida, exigindo ao menos um dos dois campos. Tentativas de salvar com dados inválidos MUST ser rejeitadas com mensagem em pt-BR.

#### Scenario: Criar meta de disciplina inteira com carga horária
- **WHEN** o usuário escolhe uma disciplina, mantém o escopo de disciplina inteira, informa carga horária maior que zero (com ou sem prazo) e confirma
- **THEN** a meta é salva para a disciplina inteira e exibida no planejamento

#### Scenario: Criar meta apenas com prazo
- **WHEN** o usuário deixa a carga horária em branco e informa uma data de prazo válida
- **THEN** a meta é salva para a disciplina somente com o prazo

#### Scenario: Rejeitar meta sem campos ou com valores inválidos
- **WHEN** o usuário tenta salvar uma meta sem carga horária e sem prazo, com carga horária menor ou igual a zero ou com data inválida
- **THEN** o sistema não salva a meta e exibe mensagem de erro em pt-BR

### Requirement: Apresentação das metas
O planejamento SHALL exibir cada meta em um card com a disciplina, o escopo ("Disciplina inteira" ou os nomes dos subtópicos escolhidos), a carga horária alvo quando houver, o prazo quando houver, o progresso quando houver carga horária e o estado da meta em pt-BR.

#### Scenario: Exibir escopo da meta
- **WHEN** uma meta de disciplina inteira e uma meta de subtópicos estão cadastradas
- **THEN** o card da primeira indica "Disciplina inteira" e o da segunda lista os nomes dos subtópicos do escopo

#### Scenario: Exibir múltiplos cards da mesma disciplina
- **WHEN** uma disciplina possui várias metas cadastradas
- **THEN** cada meta é exibida em seu próprio card com ações individuais de editar e remover

### Requirement: Confirmação antes de remover
Toda remoção de disciplina, subtópico, entrada da grade ou meta SHALL abrir primeiro um modal de confirmação baseado em `<dialog>` acessível, com a identificação do item, o resumo das consequências e as ações "Cancelar" e "Remover", antes de qualquer alteração. Cancelar, fechar pelo botão ou pressionar Esc MUST fechar o modal sem remover o item e retornar o foco ao acionador.

#### Scenario: Cancelar remoção
- **WHEN** o usuário aciona a remoção de um item e escolhe "Cancelar" (ou fecha o modal/Esc)
- **THEN** o item permanece cadastrado, nenhuma remoção em cascata ocorre e nenhum modal de sucesso é exibido

### Requirement: Modal de sucesso após remoção
Somente após a confirmação a remoção MUST ser efetivada. Em seguida, o sistema SHALL abrir um segundo modal com mensagem contextualizada de sucesso/satisfação em pt-BR, cujo fechamento retorna o foco a um ponto seguro da lista. Remoções em cascata decorrentes de uma única confirmação MUST NOT abrir modais adicionais.

#### Scenario: Confirmar remoção de disciplina
- **WHEN** o usuário aciona a remoção de uma disciplina, confirma no modal de confirmação e a remoção é efetivada
- **THEN** o modal de confirmação fecha, a disciplina e seus dependentes são removidos e um modal de sucesso em pt-BR informa que a disciplina foi removida

#### Scenario: Confirmar remoção de subtópico, entrada da grade ou meta
- **WHEN** o usuário confirma a remoção de um subtópico, de uma entrada da grade ou de uma meta
- **THEN** o modal de confirmação fecha, o item é removido e um modal de sucesso em pt-BR confirma a remoção daquele tipo de item

#### Scenario: Fechar o modal de sucesso
- **WHEN** o usuário fecha o modal de sucesso após uma remoção
- **THEN** o modal fecha e o foco retorna a um ponto seguro da lista de onde a remoção foi iniciada

#### Scenario: Cascata com apenas um par de modais
- **WHEN** o usuário remove uma disciplina que possui subtópicos, entradas na grade e várias metas e confirma a ação
- **THEN** apenas um modal de confirmação e um modal de sucesso são apresentados, sem modais extras para os itens removidos em cascata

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
