# Proposal

## Why

Estudantes organizam seus estudos em ferramentas dispersas e não têm um registro confiável de quais tópicos estudaram nem de quanto tempo líquido realmente dedicaram a cada disciplina. Este app reúne, em pt-BR e em um único lugar local, o planejamento personalizável da semana e das metas, um timer configurável com alarme e o registro automático das horas líquidas estudadas.

## What Changes

- Criar uma aplicação web em pt-BR, de uso local no navegador, sem conta nem backend, executada integralmente via Docker (`docker compose up` sobe um container que serve o build de produção em `http://localhost:8080`, sem exigir Node no host).
- **Interface baseada no TailAdmin com tema claro e escuro**: layout de painel responsivo (barra lateral, cabeçalho e área de conteúdo) e componentes inspirados nos componentes do TailAdmin, com alternância entre modo claro e escuro persistida no navegador.
- Planejamento personalizável do estudo:
  - **Grade semanal**: dia/horário -> disciplina.
  - **Metas por disciplina**: carga horária e/ou prazo.
  - **Disciplinas com subtópicos opcionais**: o usuário decide, por disciplina, se ela terá subtópicos ou se permanecerá apenas a disciplina.
- **Preset de timer por disciplina**: cada disciplina guarda sua configuração de foco (duração do bloco de estudo), intervalo e quantidade de pausas por sessão; o preset exibido ao iniciar é sempre o último configurado para aquela disciplina, e um novo ajuste passa a ser o preset dela.
- **Timer configurável com alarme**:
  - Antes de iniciar, o usuário escolhe a disciplina (e o subtópico, quando houver).
  - A sessão alterna blocos de foco e intervalos: `qtd. pausas = N` gera `N` intervalos e `N + 1` blocos de foco.
  - Alarmes sonoros tocam na virada foco/intervalo e ao finalizar o último bloco de foco (fim do estudo).
  - **Pausa de emergência**: botão que congela e retoma o timer geral a qualquer momento; o tempo congelado não conta como tempo líquido.
- **Registro automático de sessões estudadas**: cada sessão gera um registro local com disciplina, subtópico (quando houver), data/hora, tempo de foco líquido e status (concluída ou interrompida).
- **Horas líquidas**: soma apenas dos blocos de foco (intervalos e pausas de emergência não contam), com dois recortes:
  - **Por disciplina**: total acumulado da disciplina.
  - **Geral do dia**: soma das horas líquidas de todas as disciplinas estudadas no dia (dia calendário local).
  - Sessão interrompida antes do fim contabiliza o foco já cumprido (parcial).
- **Persistência local**: todos os dados ficam em um banco SQLite no navegador (WASM), armazenado localmente no navegador, sem servidor de dados nem volume no container.
- **Execução via Docker**: `Dockerfile` e `docker-compose.yml` entregues junto com a aplicação; um único comando sobe o app pronto para uso.

## Capabilities

### New Capabilities

- `cronograma-planejamento`: cadastro de disciplinas e subtópicos opcionais, grade semanal (dia/horário -> disciplina) e metas por disciplina (carga horária e/ou prazo), com edição e remoção local.
- `timer-sessao`: preset de timer por disciplina (último configurado), seleção de disciplina/subtópico antes de iniciar, contagem de foco e intervalos com alarmes, pausa de emergência e encerramento da sessão.
- `registro-horas`: registro automático das sessões estudadas e cálculo/exibição de horas líquidas por disciplina e gerais do dia.
- `execucao-local-docker`: aplicação web local em pt-BR servida por um container via `docker compose up`, com dados persistidos exclusivamente no navegador (SQLite WASM).

### Modified Capabilities

Nenhuma (projeto greenfield, sem capacidades existentes).

## Impact

- Cria, do zero, a aplicação web (front-end e build de produção), `Dockerfile`, `docker-compose.yml` e os ativos de interface em pt-BR.
- Não há código de aplicação, APIs ou sistema em produção a migrar; o workspace contém apenas a estrutura OpenSpec.
- Sem dependências de backend, banco de dados, autenticação ou serviços externos; os dados residem no navegador do usuário.
- Requer apenas Docker disponível no ambiente para execução.

## Fora de escopo

- Conta de usuário, login, autenticação e multiusuário.
- Sincronização entre dispositivos, nuvem ou backend/banco de dados no servidor.
- Aplicativos nativos mobile ou desktop.
- Notificações fora da página aberta (ex.: push do sistema operacional).
- Compartilhamento, exportação/importação de dados e integrações com terceiros (calendários, LMS etc.).
- Personalização de tema além da alternância entre modo claro e escuro.
