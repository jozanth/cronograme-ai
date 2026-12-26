# Proposal

## Why

Estudantes organizam seus estudos em ferramentas dispersas e não têm um registro confiável de quais tópicos estudaram nem de quanto tempo líquido realmente dedicaram a cada disciplina. Este app reúne, em pt-BR e em um único lugar local, o planejamento personalizável da semana e das metas, um timer configurável com alarme e o registro automático das horas líquidas estudadas. Esta revisão amplia essa flexibilidade para permitir estudar várias disciplinas na mesma sessão, partir da grade de um dia, acompanhar metas por subtópicos, ter feedback claro em toda remoção e controlar o início de cada bloco após o alarme, podendo escolher entre espera manual ou transição automática.

## What Changes

- Criar uma aplicação web em pt-BR, de uso local no navegador, sem conta nem backend, executada integralmente via Docker (`docker compose up` sobe um container que serve o build de produção em `http://localhost:8080`, sem exigir Node no host).
- **Interface baseada no TailAdmin com tema claro e escuro**: layout de painel responsivo (barra lateral, cabeçalho e área de conteúdo) e componentes inspirados nos componentes do TailAdmin, com alternância entre modo claro e escuro persistida no navegador.
- Planejamento personalizável do estudo:
  - **Grade semanal**: dia/horário -> disciplina.
  - **Metas com escopo flexível**: carga horária e/ou prazo para a **disciplina inteira** ou para **um ou mais subtópicos** dela, com possibilidade de várias metas por disciplina.
  - **Disciplinas com subtópicos opcionais**: o usuário decide, por disciplina, se ela terá subtópicos ou se permanecerá apenas a disciplina.
- **Preset de timer por disciplina**: cada disciplina guarda sua configuração de foco (duração do bloco de estudo), intervalo e quantidade de pausas por sessão; o preset exibido ao iniciar é sempre o último configurado para a disciplina. Em sessões manuais com várias disciplinas, o preset usado vale para a sessão e é salvo em todas as participantes; no modo dia da grade, a duração do foco vem da grade e os presets não são sobrescritos.
- **Timer configurável com alarme**:
  - Antes de iniciar, o usuário escolhe entre montar a sessão com **uma ou mais disciplinas cadastradas** (quantidade livre, subtópicos opcionais por disciplina, ordem e organização dos blocos — alternar entre disciplinas ou uma disciplina por vez) ou selecionar um **dia da grade semanal**, em que cada horário da grade define a duração do bloco de foco.
  - A sessão alterna blocos de foco e intervalos: `qtd. pausas = N` gera `N` intervalos e `N + 1` blocos de foco no modo manual; no modo dia da grade, cada entrada gera um bloco e há intervalos entre blocos consecutivos.
  - O som padrão `alarm_sound.mp3` toca ao final de cada bloco (foco e intervalo), inclusive no último bloco de foco, nos modos de transição Manual e Automático.
  - O usuário escolhe uma preferência global de transição entre blocos — **Manual** (padrão) ou **Automático** — válida para todos os cronogramas, visível e alterável na tela Estudar antes e durante a sessão.
  - No modo **Manual**, ao final de cada bloco que não seja o último bloco de foco, a sessão entra em espera e só inicia o próximo bloco (intervalo ou foco) quando o usuário aciona o botão correspondente.
  - No modo **Automático**, ao final de cada bloco que não seja o último bloco de foco, o próximo bloco começa automaticamente após o alarme, sem espera.
  - A troca de modo vale para a próxima fronteira de bloco: durante um bloco em contagem, mudar para Manual não interrompe o bloco atual e faz a espera valer no término dele; durante a espera manual, mudar para Automático mantém a espera e só aplica a transição automática depois que o usuário iniciar o bloco pendente. O último bloco de foco conclui a sessão automaticamente em ambos os modos.
  - **Pausa de emergência**: botão que congela e retoma o timer geral durante contagens em andamento; o tempo congelado não conta como tempo líquido.
- **Registro automático por bloco de foco**: cada bloco executado gera um registro local com `sessionId` comum, disciplina, subtópico (quando houver), data/hora, tempo de foco líquido e status; blocos concluídos e o bloco parcial de uma interrupção são registrados separadamente.
- **Horas líquidas**: soma apenas dos blocos de foco (intervalos, esperas entre blocos e pausas de emergência não contam), com dois recortes:
  - **Por disciplina**: total acumulado da disciplina.
  - **Geral do dia**: soma das horas líquidas de todas as disciplinas estudadas no dia (dia calendário local).
  - Sessão interrompida antes do fim contabiliza o foco já cumprido (parcial).
  - O progresso das metas considera a disciplina inteira ou apenas os subtópicos do escopo da meta.
- **Remoções com confirmação e feedback**: toda remoção de disciplina, subtópico, horário da grade ou meta exige um primeiro modal de confirmação e, após concluir, exibe um segundo modal de sucesso/satisfação em pt-BR. Remover disciplina remove suas metas; remover subtópico retira-o do escopo das metas e exclui metas que ficarem sem subtópicos.
- **Persistência local versionada em SQLite no navegador (WASM)**: todos os dados ficam em um banco SQLite local no navegador (`@sqlite.org/sqlite-wasm`, sem servidor de dados nem volume no container); o esquema local sobe para a versão 2 com migração automática dos dados v1 (metas antigas passam a ser de disciplina inteira, registros e presets preservados).
- **Execução via Docker**: `Dockerfile` e `docker-compose.yml` entregues junto com a aplicação; um único comando sobe o app pronto para uso.

## Capabilities

### New Capabilities

- `cronograma-planejamento`: cadastro de disciplinas e subtópicos opcionais, grade semanal (dia/horário -> disciplina), metas com escopo de disciplina inteira ou subtópicos (várias por disciplina), remoção em cascata e confirmação com modal de sucesso em remoções.
- `timer-sessao`: preset de timer por disciplina, sessões com uma ou mais disciplinas ou por dia da grade, organização dos blocos definida pelo usuário, durações de foco do preset ou da grade, alarme padrão `alarm_sound.mp3`, preferência global entre início manual do próximo bloco e transição automática (padrão Manual), pausa de emergência e encerramento.
- `registro-horas`: registro automático por bloco de foco com `sessionId`, cálculo/exibição de horas líquidas por disciplina e gerais do dia e progresso de metas filtrado pelo escopo.
- `execucao-local-docker`: aplicação web local em pt-BR servida por um container via `docker compose up`, com dados persistidos exclusivamente no navegador (SQLite WASM).

### Modified Capabilities

Nenhuma (projeto greenfield, sem capacidades existentes).

## Impact

- Atualiza a aplicação web (front-end, domínio, persistência local, testes e build de produção), `Dockerfile`, `docker-compose.yml` e ativos de interface em pt-BR para suportar sessões multi-disciplina/dia da grade, registros por bloco, metas com escopo, alarme por arquivo MP3, preferência global de transição Manual/Automático e início manual do próximo bloco quando o modo Manual estiver ativo.
- Requer migração automática do estado local da versão 1 para a versão 2, preservando disciplinas, grade, metas existentes e registros históricos.
- Continua sem dependências de backend, banco de dados, autenticação ou serviços externos; os dados residem no navegador do usuário.
- Requer apenas Docker disponível no ambiente para execução.

## Fora de escopo

- Conta de usuário, login, autenticação e multiusuário.
- Sincronização entre dispositivos, nuvem ou backend/banco de dados no servidor.
- Aplicativos nativos mobile ou desktop.
- Notificações fora da página aberta (ex.: push do sistema operacional).
- Compartilhamento, exportação/importação de dados e integrações com terceiros (calendários, LMS etc.).
- Personalização de tema além da alternância entre modo claro e escuro.
- Reprodução automática em loop infinito de disciplinas ou blocos além do plano configurado para a sessão.
