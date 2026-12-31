# Spec Delta

## Purpose

Permitir que o usuário acompanhe, por disciplina, quais assuntos/subtópicos já foram estudados por meio de um checklist manual com percentual de conclusão.

## ADDED Requirements

### Requirement: Seção de Checklists no contexto do cronograma
O sistema SHALL oferecer uma seção `Checklists` na navegação do cronograma selecionado. Quando não houver cronograma selecionado, a seção MUST orientar o usuário a selecionar ou criar um cronograma no Painel, sem exibir checklist de outro cronograma.

#### Scenario: Acessar Checklists com cronograma selecionado
- **WHEN** o usuário abre a seção `Checklists` com um cronograma selecionado
- **THEN** o sistema exibe os checklists das disciplinas pertencentes apenas ao cronograma selecionado

#### Scenario: Acessar Checklists sem cronograma selecionado
- **WHEN** o usuário acessa a seção `Checklists` sem um cronograma selecionado
- **THEN** o sistema exibe uma mensagem em pt-BR orientando a selecionar ou criar um cronograma no Painel e não exibe itens de checklist

### Requirement: Itens do checklist por disciplina
Para cada disciplina do cronograma, o sistema SHALL derivar os itens do checklist a partir do planejamento: quando a disciplina possui subtópicos, cada subtópico MUST ser um item; quando a disciplina não possui subtópicos, a própria disciplina MUST ser um único item. Uma disciplina com subtópicos habilitados, porém sem subtópicos cadastrados, MUST ser exibida como sem itens marcáveis.

#### Scenario: Disciplina com subtópicos
- **WHEN** uma disciplina possui subtópicos cadastrados
- **THEN** o checklist da disciplina exibe um item para cada subtópico, identificado pelo nome do subtópico

#### Scenario: Disciplina sem subtópicos
- **WHEN** uma disciplina não possui subtópicos
- **THEN** o checklist da disciplina exibe um único item marcável correspondente à própria disciplina

#### Scenario: Disciplina com subtópicos habilitados e lista vazia
- **WHEN** uma disciplina está configurada para usar subtópicos, mas não possui nenhum subtópico cadastrado
- **THEN** o checklist da disciplina não exibe itens marcáveis, indica 0% e orienta o usuário a cadastrar subtópicos no Planejamento

### Requirement: Marcação manual de conclusão do item
Cada item do checklist SHALL ter um controle de marcação (checkbox) independente. Um item desmarcado MUST representar assunto pendente; um item marcado MUST representar assunto concluído. A marcação MUST ser manual e MUST NOT alterar metas, sessões, registros ou carga horária.

#### Scenario: Marcar item como concluído
- **WHEN** o usuário marca o checkbox de um item pendente
- **THEN** o item passa a ficar concluído e é exibido com destaque visual verde

#### Scenario: Desmarcar item concluído
- **WHEN** o usuário desmarca o checkbox de um item concluído
- **THEN** o item volta ao estado pendente e deixa de ter o destaque de concluído

#### Scenario: Marcação não afeta outros dados
- **WHEN** o usuário marca ou desmarca um item do checklist
- **THEN** nenhuma meta, sessão registrada, registro histórico ou configuração de planejamento é alterada

### Requirement: Percentual de conclusão por disciplina
Cada disciplina SHALL exibir um medidor com a porcentagem de itens concluídos dentro dela, calculada como `itens concluídos / itens totais * 100`. A porcentagem MUST ser 0% quando não houver itens concluídos ou quando a disciplina não tiver itens marcáveis.

#### Scenario: Calcular percentual com itens concluídos
- **WHEN** uma disciplina possui 5 itens no checklist e 2 estão marcados como concluídos
- **THEN** o medidor da disciplina indica 40% de conclusão

#### Scenario: Disciplina sem itens marcáveis
- **WHEN** uma disciplina não possui itens marcáveis
- **THEN** o medidor da disciplina indica 0% e não apresenta item para marcação

#### Scenario: Todos os itens concluídos
- **WHEN** todos os itens marcáveis de uma disciplina estão marcados como concluídos
- **THEN** o medidor da disciplina indica 100%

### Requirement: Estado inicial e reflexo das mudanças do planejamento
Um item criado a partir de um novo subtópico MUST iniciar desmarcado. Renomear disciplina ou subtópico MUST preservar o estado de conclusão do item correspondente. A remoção de um subtópico ou disciplina MUST remover o estado de conclusão correspondente.

#### Scenario: Novo subtópico inicia pendente
- **WHEN** o usuário cadastra um novo subtópico no Planejamento
- **THEN** o item correspondente aparece no checklist como pendente (desmarcado)

#### Scenario: Renomear preserva conclusão
- **WHEN** o usuário renomeia um subtópico ou disciplina que possui item concluído no checklist
- **THEN** o item mantém o estado concluído e passa a exibir o novo nome

#### Scenario: Remover subtópico remove item do checklist
- **WHEN** o usuário remove um subtópico
- **THEN** o item correspondente deixa de existir no checklist e seu estado de conclusão não permanece associado à disciplina

### Requirement: Isolamento por cronograma
O checklist e o estado de conclusão de seus itens MUST pertencer ao cronograma selecionado e MUST ser independentes entre cronogramas.

#### Scenario: Checklists independentes entre cronogramas
- **WHEN** dois cronogramas possuem disciplinas ou subtópicos com o mesmo nome e o usuário marca itens em apenas um deles
- **THEN** o estado de conclusão do outro cronograma permanece inalterado
