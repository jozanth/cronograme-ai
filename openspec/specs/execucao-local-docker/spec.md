# execucao-local-docker Specification

## Purpose

Entregar o app como aplicação web local em pt-BR, servida por um container Docker via docker compose, com persistência exclusiva no navegador do usuário e sem backend de dados.

## Requirements

### Requirement: Subida com Docker Compose
O projeto SHALL fornecer `Dockerfile` e `docker-compose.yml` para que, com Docker disponível, o comando `docker compose up` construa e inicie a aplicação web servida em `http://localhost:8080`, sem exigir Node.js nem instalação de dependências no host.

#### Scenario: Subir a aplicação com um comando
- **WHEN** o usuário executa `docker compose up` na raiz do projeto em um ambiente com Docker disponível
- **THEN** a imagem é construída, o container inicia e a aplicação responde em `http://localhost:8080`

#### Scenario: Executar sem Node.js no host
- **WHEN** o host possui apenas Docker e não possui Node.js instalado
- **THEN** a aplicação é construída e executada normalmente pelo container

#### Scenario: Encerrar a aplicação
- **WHEN** o usuário executa `docker compose down`
- **THEN** o container da aplicação é encerrado

### Requirement: Interface em português do Brasil
Toda a interface do app SHALL ser exibida em português do Brasil, incluindo títulos, rótulos, botões, mensagens de validação, estados vazios e textos de status.

#### Scenario: Textos da interface em pt-BR
- **WHEN** qualquer tela do app é exibida
- **THEN** todos os textos visíveis de interface estão em português do Brasil

#### Scenario: Mensagens de erro em pt-BR
- **WHEN** uma validação impede uma ação do usuário
- **THEN** a mensagem exibida está em português do Brasil

### Requirement: Alternância entre tema claro e escuro
O sistema SHALL oferecer um controle acessível para alternar entre o tema claro e o tema escuro em qualquer tela, aplicando o tema escolhido a toda a interface, e SHALL persistir essa preferência no navegador.

#### Scenario: Alternar para o modo escuro
- **WHEN** o usuário aciona o controle de tema estando no modo claro
- **THEN** toda a interface passa a exibir o tema escuro e o controle indica a opção de voltar ao modo claro

#### Scenario: Alternar para o modo claro
- **WHEN** o usuário aciona o controle de tema estando no modo escuro
- **THEN** toda a interface passa a exibir o tema claro e o controle indica a opção de voltar ao modo escuro

#### Scenario: Preservar a preferência de tema ao recarregar
- **WHEN** o usuário escolhe um tema e recarrega a página no mesmo navegador
- **THEN** a interface é exibida no tema escolhido, sem exigir nova seleção

#### Scenario: Tema inicial sem preferência salva
- **WHEN** o usuário abre o app em um navegador sem preferência de tema salva
- **THEN** o tema claro ou escuro é escolhido conforme a preferência do sistema operacional e pode ser alterado pelo controle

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

### Requirement: Migração de dados da versão 1 para a versão 2
O sistema SHALL detectar dados persistidos com `schemaVersion` 1 e migrá-los automaticamente para a versão 2 ao carregar, preservando disciplinas, subtópicos, grade, presets e registros históricos. Metas da versão 1 sem escopo MUST tornar-se metas de disciplina inteira, e o estado migrado SHALL ser persistido com `schemaVersion` 2.

#### Scenario: Migrar metas e preservar dados da versão 1
- **WHEN** o app carrega um estado `schemaVersion` 1 com disciplinas, subtópicos, grade, presets, metas sem escopo e registros históricos
- **THEN** todos esses dados são preservados, as metas passam a valer para a disciplina inteira e continuam participando dos totais e do progresso das metas

#### Scenario: Persistir o estado migrado como versão 2
- **WHEN** a migração da versão 1 para a versão 2 é concluída
- **THEN** o estado é salvo novamente com `schemaVersion` 2 e um novo carregamento não duplica registros nem repete a migração

### Requirement: Recuperação de sessão ativa da versão 1
Um snapshot de sessão ativa da versão 1 MUST ser recuperado como sessão interrompida, preservando o foco acumulado e os dados de disciplina e subtópico.

#### Scenario: Migrar sessão ativa da versão 1
- **WHEN** o app carrega um estado `schemaVersion` 1 com um snapshot de sessão ativa
- **THEN** a sessão é finalizada como interrompida com um registro contendo o foco acumulado e os dados de disciplina e subtópico do snapshot, sem sessão ativa remanescente

### Requirement: Preservação de dados inválidos na carga
JSON corrompido ou de versão desconhecida MUST manter o backup do conteúdo bruto e o aviso em pt-BR, sem sobrescrever os dados originais.

#### Scenario: Preservar backup de JSON corrompido ou versão desconhecida
- **WHEN** o estado salvo não é um JSON válido ou possui uma versão desconhecida
- **THEN** o conteúdo bruto é preservado em chave de backup, o app inicia vazio e exibe aviso em pt-BR

### Requirement: Ausência de backend de dados
O sistema SHALL executar suas funcionalidades sem backend de dados e sem enviar dados do usuário a servidores ou serviços de terceiros. A única comunicação de rede SHALL ser o carregamento dos ativos estáticos da própria aplicação servida pelo container.

#### Scenario: Funcionar sem serviços externos
- **WHEN** o app é utilizado com a página já carregada e sem acesso à internet
- **THEN** cadastro, planejamento, timer e cálculo de horas líquidas continuam funcionando e persistindo no navegador

#### Scenario: Nenhum dado enviado a terceiros
- **WHEN** o usuário utiliza qualquer funcionalidade do app
- **THEN** nenhum dado de disciplinas, planejamento ou sessões é enviado a servidores externos
