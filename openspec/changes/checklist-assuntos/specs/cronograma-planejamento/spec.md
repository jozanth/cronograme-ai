# Spec Delta

## ADDED Requirements

### Requirement: Estado de conclusão do checklist no ciclo de vida do planejamento
O planejamento SHALL manter o estado de conclusão do checklist coerente com o ciclo de vida de disciplinas e subtópicos. Um subtópico recém-criado MUST iniciar pendente no checklist; renomear disciplina ou subtópico MUST preservar o estado de conclusão correspondente; remover um subtópico ou disciplina MUST remover o estado de conclusão correspondente.

#### Scenario: Criar subtópico com checklist pendente
- **WHEN** o usuário adiciona um novo subtópico a uma disciplina
- **THEN** o subtópico passa a existir no planejamento e seu item correspondente no checklist inicia como pendente

#### Scenario: Renomear preserva estado de conclusão
- **WHEN** o usuário renomeia uma disciplina sem subtópicos ou um subtópico que está marcado como concluído no checklist
- **THEN** o nome é atualizado no planejamento e no checklist e o estado concluído é preservado

#### Scenario: Remover subtópico remove estado de conclusão
- **WHEN** o usuário confirma a remoção de um subtópico
- **THEN** o subtópico é removido do planejamento e seu estado de conclusão no checklist deixa de existir

#### Scenario: Remover disciplina remove estado de conclusão
- **WHEN** o usuário confirma a remoção de uma disciplina
- **THEN** a disciplina e seus itens de checklist associados deixam de existir, preservando apenas os registros históricos de sessões conforme já definido
