# Spec Delta

## Purpose

Entregar o app como aplicação web local em pt-BR, servida por um container Docker via docker compose, com persistência exclusiva no navegador do usuário e sem backend de dados.

## ADDED Requirements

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

### Requirement: Persistência local no navegador
O sistema SHALL persistir disciplinas, subtópicos, grade semanal, metas, presets e registros de sessão exclusivamente no navegador do usuário, mantendo os dados após recarregar a página ou recriar o container.

#### Scenario: Preservar dados ao recarregar a página
- **WHEN** o usuário recarrega a página no mesmo navegador
- **THEN** os dados cadastrados e os registros permanecem disponíveis

#### Scenario: Preservar dados ao recriar o container
- **WHEN** o container é encerrado e iniciado novamente
- **THEN** os dados permanecem disponíveis no mesmo navegador, sem depender de volume do container

#### Scenario: Dados restritos ao navegador
- **WHEN** o app é acessado em outro navegador ou dispositivo
- **THEN** os dados cadastrados no primeiro navegador não são exibidos, pois não há sincronização

### Requirement: Ausência de backend de dados
O sistema SHALL executar suas funcionalidades sem backend de dados e sem enviar dados do usuário a servidores ou serviços de terceiros. A única comunicação de rede SHALL ser o carregamento dos ativos estáticos da própria aplicação servida pelo container.

#### Scenario: Funcionar sem serviços externos
- **WHEN** o app é utilizado com a página já carregada e sem acesso à internet
- **THEN** cadastro, planejamento, timer e cálculo de horas líquidas continuam funcionando e persistindo no navegador

#### Scenario: Nenhum dado enviado a terceiros
- **WHEN** o usuário utiliza qualquer funcionalidade do app
- **THEN** nenhum dado de disciplinas, planejamento ou sessões é enviado a servidores externos
