# Spec Delta

## MODIFIED Requirements

### Requirement: Persistência local no navegador
O sistema SHALL persistir os cronogramas cadastrados — cada um com nome, estado de favorito, disciplinas, subtópicos, grade semanal, metas, presets e registros de sessão — e a preferência de tema exclusivamente no navegador do usuário, mantendo os dados após recarregar a página ou recriar o container.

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
- **THEN** todos os cronogramas permanecem disponíveis e independentes, com seus planejamentos, presets e registros preservados

#### Scenario: Preservar edições, favoritos e exclusões
- **WHEN** o usuário renomeia ou favorita um cronograma, exclui um cronograma ou exclui registros de estudo e recarrega a página
- **THEN** as alterações permanecem aplicadas no mesmo navegador e os cronogramas e registros excluídos não reaparecem
