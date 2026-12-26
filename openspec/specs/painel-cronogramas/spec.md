# painel-cronogramas Specification

## Purpose

Oferecer um painel inicial de visão geral que lista, cria, gerencia e seleciona cronogramas de estudo independentes, com favoritos, ordenação e filtros, exibindo o resumo de cada um e o total de horas líquidas do dia somado entre todos.

## Requirements

### Requirement: Painel como tela inicial
O sistema SHALL abrir no painel de visão geral, que lista todos os cronogramas cadastrados e oferece as ações de criar, selecionar, renomear, favoritar, excluir e organizar cronogramas.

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

### Requirement: Renomear cronograma
O painel SHALL oferecer a ação de renomear cada cronograma em um `<dialog>` com o nome atual, validação em pt-BR e botões Cancelar e Salvar. O novo nome MUST ser obrigatório, não vazio e único entre os cronogramas após remover espaços das extremidades e ignorar diferenças de maiúsculas/minúsculas, desconsiderando o próprio cronograma. A renomeação MUST preservar disciplinas, subtópicos, grade, metas, presets, registros, data de criação e vínculo da sessão, alterando apenas o nome exibido.

#### Scenario: Renomear cronograma com nome válido
- **WHEN** o usuário abre a renomeação de um cronograma, informa um nome não vazio e ainda não usado e confirma
- **THEN** o nome do cronograma é atualizado e exibido no card e nas telas vinculadas a ele, preservando todos os seus dados

#### Scenario: Rejeitar nome vazio ao renomear
- **WHEN** o usuário tenta salvar a renomeação com nome vazio ou apenas espaços
- **THEN** o sistema mantém o nome anterior, mantém o diálogo aberto e exibe mensagem de erro em pt-BR

#### Scenario: Rejeitar nome duplicado ao renomear
- **WHEN** o usuário tenta renomear um cronograma para o nome de outro cronograma já cadastrado, ignorando maiúsculas/minúsculas e espaços nas extremidades
- **THEN** o sistema mantém o nome anterior, mantém o diálogo aberto e exibe mensagem de erro em pt-BR

#### Scenario: Cancelar renomeação
- **WHEN** o usuário cancela a renomeação ou pressiona Esc
- **THEN** o diálogo fecha sem alterar o nome nem os dados do cronograma

### Requirement: Favoritar cronograma
O sistema SHALL permitir marcar e desmarcar cronogramas como favoritos no painel, com estado acessível e persistido. Cronogramas favoritos MUST aparecer sempre antes dos não favoritos em qualquer ordenação, e o painel SHALL oferecer filtro entre Todos e Favoritos.

#### Scenario: Alternar estado de favorito
- **WHEN** o usuário aciona a ação de favoritar ou desfavoritar um cronograma
- **THEN** o estado de favorito é alternado, refletido visual e acessivelmente no card e persistido no armazenamento local

#### Scenario: Favoritos aparecem primeiro
- **WHEN** o painel exibe cronogramas favoritos e não favoritos com qualquer critério de ordenação selecionado
- **THEN** todos os cronogramas favoritos aparecem antes dos não favoritos, aplicando o critério escolhido dentro de cada grupo

#### Scenario: Filtrar somente favoritos
- **WHEN** o usuário seleciona o filtro Favoritos
- **THEN** o painel exibe apenas os cronogramas favoritos, mantendo a ordenação escolhida entre eles

#### Scenario: Filtro de favoritos sem resultados
- **WHEN** o usuário seleciona o filtro Favoritos e nenhum cronograma está favoritado
- **THEN** o painel exibe um estado vazio informando que não há cronogramas favoritados e oferece uma ação para voltar a exibir Todos

### Requirement: Ordenação do painel
O painel SHALL permitir ordenar os cronogramas por data de criação (mais recentes primeiro ou mais antigos primeiro) e por nome em ordem alfabética em pt-BR (A–Z ou Z–A), sempre mantendo os favoritos antes dos não favoritos.

#### Scenario: Ordenar por data de criação mais recentes
- **WHEN** o usuário seleciona a ordenação por data de criação com os mais recentes primeiro
- **THEN** os cronogramas são exibidos do mais recente para o mais antigo dentro de cada grupo de favoritos e não favoritos

#### Scenario: Ordenar por data de criação mais antigos
- **WHEN** o usuário seleciona a ordenação por data de criação com os mais antigos primeiro
- **THEN** os cronogramas são exibidos do mais antigo para o mais recente dentro de cada grupo de favoritos e não favoritos

#### Scenario: Ordenar alfabeticamente
- **WHEN** o usuário seleciona a ordenação alfabética A–Z ou Z–A
- **THEN** os cronogramas são exibidos em ordem alfabética de nome em pt-BR, crescente ou decrescente conforme a escolha, dentro de cada grupo de favoritos e não favoritos

### Requirement: Exclusão de cronograma
O painel SHALL permitir excluir um cronograma somente após confirmação explícita em um `<dialog>` que informe que a ação é permanente e remove todos os dados do cronograma. Após a confirmação, o sistema MUST remover o cronograma e seus dados aninhados, atualizar os resumos e o total consolidado, limpar a seleção se era o cronograma selecionado e exibir um modal de sucesso contextual com o botão Entendi.

#### Scenario: Pedir confirmação de exclusão
- **WHEN** o usuário aciona a exclusão de um cronograma no painel
- **THEN** um diálogo de confirmação pergunta se o usuário tem certeza da ação, informa que todos os dados do cronograma serão excluídos permanentemente e que a ação não pode ser desfeita, apresenta os botões Cancelar e Excluir e posiciona o foco inicial em Cancelar

#### Scenario: Cancelar exclusão de cronograma
- **WHEN** o usuário cancela ou pressiona Esc no diálogo de confirmação de exclusão
- **THEN** o diálogo fecha sem excluir o cronograma nem alterar seus dados ou os totais do painel

#### Scenario: Confirmar exclusão de cronograma
- **WHEN** o usuário confirma a exclusão de um cronograma
- **THEN** o cronograma e todos os seus dados aninhados são excluídos permanentemente, o card some do painel e os resumos e o total consolidado são recalculados

#### Scenario: Modal de sucesso da exclusão de cronograma
- **WHEN** a exclusão de um cronograma é concluída
- **THEN** o sistema exibe um modal de sucesso contextual informando qual cronograma foi excluído, com o botão Entendi e foco inicial nesse botão

#### Scenario: Excluir cronograma selecionado
- **WHEN** o cronograma selecionado em memória é excluído
- **THEN** a seleção é limpa e as telas de Planejamento, Estudar e Registros deixam de acessar dados desse cronograma

#### Scenario: Excluir o último cronograma
- **WHEN** o único cronograma cadastrado é excluído
- **THEN** o painel exibe o estado vazio com a chamada para criar o primeiro cronograma e o total consolidado fica zerado se não houver outras sessões

### Requirement: Proteção de edição e exclusão durante sessão ativa
Enquanto houver sessão de estudo ativa, o sistema MUST impedir a renomeação e a exclusão de qualquer cronograma, exibindo mensagem em pt-BR orientando a concluir ou encerrar a sessão antes de continuar. Favoritar cronogramas MUST continuar permitido.

#### Scenario: Bloquear renomeação durante sessão ativa
- **WHEN** existe uma sessão ativa e o usuário tenta renomear um cronograma
- **THEN** o sistema não abre o diálogo de renomeação, mantém o nome atual e exibe mensagem em pt-BR informando que a sessão precisa ser concluída ou encerrada

#### Scenario: Bloquear exclusão durante sessão ativa
- **WHEN** existe uma sessão ativa e o usuário tenta excluir um cronograma
- **THEN** o sistema não abre a confirmação de exclusão, mantém o cronograma e seus dados e exibe mensagem em pt-BR informando que a sessão precisa ser concluída ou encerrada

#### Scenario: Permitir favoritar durante sessão ativa
- **WHEN** existe uma sessão ativa e o usuário alterna o estado de favorito de um cronograma
- **THEN** o estado de favorito é atualizado e persistido normalmente

#### Scenario: Liberar edição e exclusão após encerrar a sessão
- **WHEN** a sessão ativa é concluída ou encerrada
- **THEN** renomear e excluir cronogramas voltam a ficar disponíveis

### Requirement: Indicação de sessão ativa no painel
O painel SHALL indicar quando existe sessão ativa, mostrando o cronograma em que ela foi iniciada e um acesso para retomar a tela de estudo desse cronograma.

#### Scenario: Indicar sessão ativa
- **WHEN** o painel é exibido com uma sessão ativa iniciada em um cronograma
- **THEN** o painel mostra o cronograma da sessão ativa e um acesso para retomar a tela de estudo

#### Scenario: Sem sessão ativa
- **WHEN** o painel é exibido e não há sessão ativa
- **THEN** nenhum indicador de sessão ativa é exibido
