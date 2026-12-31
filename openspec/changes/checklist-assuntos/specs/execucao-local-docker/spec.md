# Spec Delta

## MODIFIED Requirements

### Requirement: Persistência local no navegador
O sistema SHALL persistir os cronogramas cadastrados — cada um com nome, estado de favorito, disciplinas, subtópicos (incluindo o estado de conclusão do checklist), grade semanal, metas, presets, registros de sessão e o estado de conclusão do checklist da disciplina quando ela não possui subtópicos — e a preferência de tema exclusivamente no navegador do usuário, mantendo os dados após recarregar a página ou recriar o container.

#### Scenario: Preservar dados ao recarregar a página
- **WHEN** o usuário recarrega a página no mesmo navegador
- **THEN** os cronogramas cadastrados, seus nomes, favoritos e os dados deles permanecem disponíveis

#### Scenario: Preservar dados ao recriar o container
- **WHEN** o container é encerrado e iniciado novamente
- **THEN** os dados dos cronogramas permanecem disponíveis no mesmo navegador, sem depender de volume do container

#### Scenario: Dados restritos ao navegador
- **WHEN** o app é acessado em outro navegador ou dispositivo
- **THEN** os dados cadastrados no primeiro navegador não são exibidos, pois não há sincronização

#### Scenario: Preservar múltiplos cronogramas
- **WHEN** o usuário recarrega a página com vários cronogramas cadastrados
- **THEN** todos os cronogramas permanecem disponíveis e independentes, com seus planejamentos, presets, registros e estados de conclusão do checklist preservados

#### Scenario: Preservar edições, favoritos e exclusões
- **WHEN** o usuário renomeia ou favorita um cronograma, exclui um cronograma ou exclui registros de estudo e recarrega a página
- **THEN** as alterações permanecem aplicadas no mesmo navegador e os cronogramas e registros excluídos não reaparecem

#### Scenario: Preservar marcações do checklist
- **WHEN** o usuário marca ou desmarca itens do checklist e recarrega a página
- **THEN** o estado de conclusão de cada item permanece como foi deixado no mesmo navegador

## ADDED Requirements

### Requirement: Migração do estado de conclusão do checklist
O sistema SHALL migrar automaticamente dados persistidos de versões anteriores do schema para incluir o estado de conclusão do checklist, preservando todos os dados existentes. Itens de checklist derivados de dados existentes MUST iniciar como não concluídos quando não houver estado de conclusão persistido, e o estado migrado MUST ser persistido na versão atual do schema.

#### Scenario: Migrar dados existentes sem estado de checklist
- **WHEN** o app carrega dados locais de uma versão anterior que não possuem estado de conclusão do checklist
- **THEN** disciplinas e subtópicos existentes são preservados, seus itens de checklist passam a existir como não concluídos e os demais dados permanecem inalterados

#### Scenario: Persistir o estado após migração do checklist
- **WHEN** a migração que adiciona o estado de conclusão do checklist é concluída
- **THEN** o estado é salvo na versão atual do schema e um novo carregamento não repete a migração nem altera as marcações já feitas
