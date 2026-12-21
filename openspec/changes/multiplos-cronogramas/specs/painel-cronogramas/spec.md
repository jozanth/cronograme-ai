# Spec Delta

## Purpose

Oferecer um painel inicial de visão geral que lista, cria e seleciona cronogramas de estudo independentes, exibindo o resumo de cada um e o total de horas líquidas do dia somado entre todos.

## ADDED Requirements

### Requirement: Painel como tela inicial

O sistema SHALL abrir no painel de visão geral, que lista todos os cronogramas cadastrados e oferece as ações de criar e selecionar cronograma.

#### Scenario: Abrir o app no painel
- **WHEN** o app é carregado
- **THEN** o painel de visão geral é exibido com a lista de cronogramas cadastrados

#### Scenario: Painel sem cronogramas
- **WHEN** o app é carregado sem nenhum cronograma cadastrado
- **THEN** o painel exibe um estado vazio com a chamada para criar o primeiro cronograma

### Requirement: Resumo por cronograma no painel

Para cada cronograma cadastrado, o painel SHALL exibir as horas líquidas estudadas no dia local atual, o total acumulado de horas líquidas e a quantidade de metas com carga horária atingidas em relação ao total de metas com carga horária do cronograma.

#### Scenario: Exibir resumo de cronograma com sessões
- **WHEN** o painel é exibido e um cronograma possui sessões registradas
- **THEN** o resumo dele mostra as horas líquidas de hoje, o total acumulado e as metas com carga horária atingidas sobre o total de metas com carga horária

#### Scenario: Cronograma sem sessões
- **WHEN** um cronograma cadastrado ainda não possui sessões registradas
- **THEN** o resumo dele exibe zero horas líquidas de hoje e zero de total acumulado

#### Scenario: Cronograma sem metas com carga horária
- **WHEN** um cronograma não possui metas com carga horária cadastradas
- **THEN** o resumo dele indica que não há metas com carga horária, sem exibir contagem de metas atingidas

### Requirement: Total geral do dia no painel

O painel SHALL exibir o total de horas líquidas do dia local atual somando o foco líquido de todos os cronogramas, incluindo sessões concluídas e interrompidas.

#### Scenario: Somar cronogramas estudados no dia
- **WHEN** dois ou mais cronogramas possuem sessões atribuídas ao dia local atual
- **THEN** o total geral do dia exibido é a soma das horas líquidas de todos eles

#### Scenario: Dia sem estudo
- **WHEN** nenhum cronograma possui sessão atribuída ao dia local atual
- **THEN** o total geral do dia é exibido como zero

#### Scenario: Atualizar o total ao finalizar uma sessão
- **WHEN** uma sessão é concluída ou interrompida
- **THEN** o total geral do dia no painel é atualizado sem exigir recarregar a página

### Requirement: Criação de cronograma

O sistema SHALL permitir criar um cronograma com nome obrigatório, não vazio e único entre os cronogramas cadastrados. Tentativas inválidas MUST ser rejeitadas com mensagem em pt-BR, sem criar o cronograma.

#### Scenario: Criar cronograma válido
- **WHEN** o usuário informa um nome não vazio e ainda não usado e confirma a criação
- **THEN** o cronograma é criado, torna-se o cronograma selecionado e o Planejamento dele é aberto com disciplinas, grade e metas vazias

#### Scenario: Rejeitar nome vazio
- **WHEN** o usuário tenta criar um cronograma com nome vazio ou apenas espaços
- **THEN** o sistema não cria o cronograma e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar nome duplicado
- **WHEN** o usuário tenta criar um cronograma com nome igual ao de outro cronograma já cadastrado
- **THEN** o sistema não cria o cronograma e exibe mensagem de erro em pt-BR

### Requirement: Seleção de cronograma

O sistema SHALL permitir selecionar um cronograma existente no painel. O cronograma selecionado MUST ser o contexto de Planejamento, Estudar e Registros, e essas seções MUST exibir somente os dados dele.

#### Scenario: Selecionar cronograma existente
- **WHEN** o usuário seleciona um cronograma no painel
- **THEN** Planejamento, Estudar e Registros passam a operar apenas com os dados desse cronograma

#### Scenario: Cronogramas com disciplinas de mesmo nome
- **WHEN** dois cronogramas possuem disciplinas com o mesmo nome
- **THEN** as disciplinas permanecem independentes e os dados de uma não aparecem na outra

#### Scenario: Retornar ao painel
- **WHEN** o usuário está em qualquer seção de um cronograma selecionado e aciona o retorno ao painel
- **THEN** o painel é exibido com a lista de cronogramas atualizada

### Requirement: Troca de cronograma com sessão ativa

Enquanto houver sessão de estudo ativa, o sistema MUST impedir a seleção de outro cronograma e a criação de um novo cronograma, exibindo mensagem em pt-BR orientando a concluir ou encerrar a sessão antes de continuar.

#### Scenario: Bloquear troca durante sessão ativa
- **WHEN** existe uma sessão ativa em um cronograma e o usuário tenta selecionar outro cronograma
- **THEN** o sistema mantém o cronograma atual selecionado e exibe mensagem em pt-BR informando que a sessão precisa ser concluída ou encerrada

#### Scenario: Bloquear criação durante sessão ativa
- **WHEN** existe uma sessão ativa e o usuário tenta criar um novo cronograma
- **THEN** o sistema não cria nem seleciona o novo cronograma e exibe mensagem em pt-BR informando que a sessão precisa ser concluída ou encerrada

#### Scenario: Permitir troca sem sessão ativa
- **WHEN** não existe sessão ativa e o usuário seleciona outro cronograma
- **THEN** o sistema troca o cronograma selecionado normalmente

### Requirement: Indicação de sessão ativa no painel

O painel SHALL indicar quando existe sessão ativa, mostrando o cronograma em que ela foi iniciada e um acesso para retomar a tela de estudo desse cronograma.

#### Scenario: Indicar sessão ativa
- **WHEN** o painel é exibido com uma sessão ativa iniciada em um cronograma
- **THEN** o painel mostra o cronograma da sessão ativa e um acesso para retomar a tela de estudo

#### Scenario: Sem sessão ativa
- **WHEN** o painel é exibido e não há sessão ativa
- **THEN** nenhum indicador de sessão ativa é exibido
