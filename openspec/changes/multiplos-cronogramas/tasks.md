# Tasks

> Pré-requisito: change `cronograma` implementado (app base, store, telas e Docker) e arquivado antes de arquivar este change, para que as specs principais das capabilities modificadas existam.
>
> Todas as tarefas (1–9) foram implementadas e verificadas (registro ao final), incluindo a ampliação de gerenciamento de cronogramas, favoritos/filtros e exclusão de registros.

## 1. Modelo de dados e migração (schemaVersion 2)

- [x] 1.1 Refatorar `AppState` para `schemaVersion: 2` com `cronogramas: Cronograma[]` (disciplinas, subtópicos, grade, metas e sessões aninhadas) e `activeSession` com `cronogramaId`/`cronogramaName`, adaptando o schema SQLite, a carga/salvamento transacional e o backup dos dados brutos; verificar testes de round-trip v2, estado inicial vazio e banco corrompido/incompatível preservado em backup com aviso em pt-BR
- [x] 1.2 Implementar a migração v1 → v2 (do armazenamento legado do change `cronograma` para o schema SQLite v2) criando o cronograma "Meu cronograma", preenchendo `cronogramaId`/`cronogramaName` nos registros e no snapshot ativo, preservando backup dos dados brutos v1 e emitindo a notificação única; verificar testes de migração com e sem sessão ativa, com registros históricos e de falha caindo no backup/estado vazio com aviso
- [x] 1.3 Adaptar o store central para carregar v2 ou migrar v1 e expor `cronogramas` e o cronograma selecionado (`selectCronograma`) às funções de domínio; verificar teste que altera dados de um cronograma e confirma, após novo carregamento do banco local, que o outro permanece intacto

## 2. Regras de planejamento por cronograma

- [x] 2.1 Implementar criação e validação de nome de cronograma (obrigatório, não vazio e único após trim e comparação sem diferenciar maiúsculas/minúsculas) com listas vazias de disciplinas, grade, metas e sessões; verificar testes de nome vazio, duplicado, válido e de independência entre dois cronogramas
- [x] 2.2 Refatorar o CRUD de disciplinas e subtópicos para operar no cronograma recebido, com unicidade dentro dele e remoção afetando só os dados dele e preservando sessões; verificar testes de mesmo nome em cronogramas diferentes, duplicado no mesmo cronograma e remoção isolada
- [x] 2.3 Refatorar a grade semanal para o escopo do cronograma, rejeitando disciplina/subtópico de outro cronograma e validando fim posterior ao início, sobreposição, horários adjacentes e mesmo horário em cronogramas diferentes; verificar testes de cada caso
- [x] 2.4 Refatorar metas e o cálculo de progresso para o cronograma recebido, permitindo várias metas por disciplina com escopo de disciplina inteira ou de subtópicos (conforme o change `cronograma`) e considerando apenas as sessões do cronograma; verificar testes de metas independentes entre cronogramas com disciplinas de mesmo nome, progresso por escopo e dos estados parcial, atingida e prazo vencido

## 3. Timer, sessão e registros por cronograma

- [x] 3.1 Adaptar a preparação do timer para oferecer apenas disciplinas e subtópicos do cronograma selecionado, exibir e gravar o preset na disciplina desse cronograma e atualizá-lo ao iniciar; verificar testes de seleção restrita ao cronograma e de presets independentes entre cronogramas
- [x] 3.2 Ancorar a sessão ativa ao cronograma de origem (`cronogramaId`/`cronogramaName` no snapshot) e gravar os registros por bloco de foco (concluída ou interrompida, com `sessionId`, `blockIndex`, cronograma, disciplina e subtópico opcional) no cronograma de origem; verificar testes de conclusão automática, encerramento manual, registros por bloco e idempotência no cronograma correto
- [x] 3.3 Adaptar a recuperação após recarregar para finalizar o snapshot ativo como sessão interrompida no cronograma de origem, preservando blocos concluídos e gerando o registro interrompido do bloco em curso, e, se a origem não existir, descartar o snapshot com aviso sem criar registro; verificar testes com relógio simulado e snapshot ativo
- [x] 3.4 Refatorar totais por disciplina, total do dia, histórico e progresso das metas para calcular somente com as sessões do cronograma selecionado, preservando disciplina removida e sessões interrompidas; verificar testes de isolamento entre cronogramas, sessão que atravessa a meia-noite e histórico por cronograma

## 4. Painel de visão geral e navegação

- [x] 4.1 Implementar os seletores do painel (`panelSummary` e `combinedDayTotal`) com horas líquidas de hoje, total acumulado, metas com carga horária atingidas sobre o total de metas com carga horária e soma consolidada de todos os cronogramas, incluindo sessões interrompidas e disciplinas removidas; verificar testes de resumo por cronograma, dia sem estudo, cronograma sem metas com carga horária, metas apenas com prazo e total consolidado
- [x] 4.2 Implementar no store o estado de navegação em memória (Painel como tela inicial, seleção abrindo Planejamento, retorno ao Painel mantendo a seleção, recarga voltando ao Painel) e a guarda `canSwitchCronograma` para bloquear seleção de outro cronograma e criação durante sessão ativa; verificar testes de unidade de navegação, bloqueio, permissão para o cronograma de origem e troca sem sessão ativa
- [x] 4.3 Adicionar o item "Painel" à barra lateral e construir a tela em pt-BR com card de total geral do dia, banner de sessão ativa com "Retomar estudo", grade de cards por cronograma (horas de hoje, total acumulado, progresso das metas e ação "Selecionar") e estado vazio com chamada para criar; verificar testes RTL dos estados, rótulos acessíveis, alerta de bloqueio com `aria-live` e `npm run build`
- [x] 4.4 Implementar a criação de cronograma no Painel em `<dialog>` nativo com campo de nome, erro inline em pt-BR, bloqueio durante sessão ativa e, no sucesso, seleção do novo cronograma abrindo o Planejamento vazio; verificar testes RTL de criar, rejeitar nome vazio/duplicado, bloquear com sessão ativa e `npm run build`
- [x] 4.5 Fazer o Painel recalcular o "hoje" local em foco/visibilidade e com um único timeout para a próxima meia-noite, sem tick por segundo; verificar teste com timers simulados na virada do dia e que nenhum intervalo por segundo é criado
- [x] 4.6 Atualizar o `README.md` com o Painel, os múltiplos cronogramas, o isolamento das regras e a migração automática para "Meu cronograma"; verificar que o texto corresponde ao comportamento implementado e aos comandos documentados

## 5. Telas existentes no contexto do cronograma

- [x] 5.1 Adaptar Planejamento para consumir somente o cronograma selecionado, exibindo o nome dele como contexto e os estados vazios próprios; verificar testes RTL de isolamento ao alternar cronogramas nas abas Disciplinas, Grade semanal e Metas e `npm run build`
- [x] 5.2 Adaptar Estudar para consumir somente o cronograma selecionado, exibindo o nome dele e mantendo o timer e o indicador de sessão ativa coerentes; verificar testes RTL de preparar, iniciar, pausar, retomar e encerrar no contexto e de presets independentes entre cronogramas, além de `npm run build`
- [x] 5.3 Adaptar Registros para consumir somente o cronograma selecionado em totais por disciplina, total do dia, histórico e progresso das metas, com atualização imediata ao encerrar a sessão e reflexo no total consolidado do Painel; verificar testes RTL de isolamento e atualização sem recarregar e `npm run build`

## 6. Integração e aceitação

- [x] 6.1 Rodar `npm test` e `npm run build` e corrigir falhas; verificar que ambos terminam sem erros com todos os testes novos e existentes
- [x] 6.2 Validar o OpenSpec com `openspec validate multiplos-cronogramas --strict --no-interactive` e `openspec validate --all --strict --no-interactive`; verificar que o change é válido (os INFO de specs principais ausentes só desaparecem após arquivar `cronograma`)
- [x] 6.3 Executar o roteiro manual de aceitação em pt-BR: criar três cronogramas, cadastrar disciplinas de mesmo nome em dois deles, conferir isolamento de grade, metas e registros, criar metas com e sem carga horária, conferir resumo e total consolidado, iniciar sessão e verificar bloqueio de troca e de criação com mensagem, indicador no Painel e "Retomar estudo", encerrar e conferir a atualização imediata, recarregar e conferir persistência e retorno ao Painel, e alternar o tema; verificar cada cenário das specs
- [x] 6.4 Subir com `docker compose up --build`, conferir o app em `http://localhost:8080`, simular dados legados v1 no armazenamento local do navegador e verificar a migração para "Meu cronograma" com backup gravado, e confirmar persistência após `docker compose down` e `docker compose up`; verificar que o container continua sem volume de dados

## 7. Modelo, domínio e store da ampliação

- [x] 7.1 Adicionar `favorite: boolean` (padrão `false`) ao tipo `Cronograma`, à coluna `favorite INTEGER NOT NULL DEFAULT 0` do SQLite, à validação de formato e à migração v1; garantir que bancos v2 existentes sem a coluna recebam `ALTER TABLE` antes da leitura; verificar com testes de round-trip, carga de banco v2 legado sem a coluna e migração v1 com favorito falso em `src/domain/storage.test.ts` e `src/domain/migration.test.ts`
- [x] 7.2 Implementar no domínio renomear cronograma (nome obrigatório e único ignorando o próprio cronograma, preservando `createdAt` e dados aninhados), favoritar, excluir cronograma com todos os dados aninhados, ordenar com favoritos sempre à frente por data de criação (mais recentes/mais antigos) e por nome (A–Z/Z–A em pt-BR) e filtrar Todos/Favoritos; verificar testes unitários de validação, preservação, ordenação, desempate estável e filtro
- [x] 7.3 Implementar no domínio a exclusão de registros por lista de IDs no cronograma selecionado, preservando os demais blocos da mesma sessão e expondo quantidade e tempo total dos selecionados para o resumo da confirmação; verificar testes de exclusão individual, em lote, parcial de sessão, IDs inexistentes e recálculo de totais/metas
- [x] 7.4 Adaptar store/reducer com ações de renomear, favoritar, excluir cronograma e excluir registros, guardas que bloqueiam renomear e excluir qualquer cronograma durante sessão ativa com mensagem em pt-BR (favoritar permitido), limpeza da seleção ao excluir o cronograma selecionado e persistência; verificar testes de store, bloqueios, total consolidado e recarga

## 8. Painel, Registros e documentação

- [x] 8.1 Atualizar o Painel com favoritos sempre primeiro, filtro Todos/Favoritos (incluindo estado vazio com ação "Ver todos"), ordenação por data de criação e nome, estrela acessível, diálogo de renomear com validação pt-BR e exclusão em dois `<dialog>` (confirmação de certeza com foco inicial em Cancelar e sucesso contextual com Entendi), além dos alertas de bloqueio com sessão ativa; verificar testes RTL de foco/teclado/estados e `npm run build`
- [x] 8.2 Atualizar Registros com checkbox por registro na tabela e nos cards mobile, "Selecionar todos" com estado indeterminado, contador e ação "Excluir selecionados", confirmação com quantidade e tempo total, sucesso contextual, limpeza da seleção ao trocar de cronograma/sair da tela e atualização imediata de totais/metas/estado vazio; verificar testes RTL e `npm run build`
- [x] 8.3 Atualizar os READMEs (do change e da raiz) com gerenciamento de cronogramas (renomear, favoritar, excluir com confirmação, filtros e ordenação) e exclusão individual/em lote de registros; verificar que o texto corresponde ao comportamento implementado

## 9. Integração e aceitação da ampliação

- [x] 9.1 Rodar `npm test`, `npm run build` e `openspec validate --all --strict --no-interactive` após a implementação da ampliação; verificar que todos terminam sem erros e que o change permanece válido
- [x] 9.2 Atualizar e executar o roteiro de aceitação em Chrome real cobrindo renomear e validações, favoritar com favoritos sempre primeiro, filtro, ordenações, exclusão de cronograma com Cancelar/Excluir/sucesso, seleção múltipla e exclusão individual/em lote de registros com recálculo de totais/metas/consolidado, bloqueios com sessão ativa e persistência após recarga; reconstruir a imagem Docker, validar `http://localhost:8080` e atualizar o registro de verificação com os resultados

## Registro de verificação

- `npm test` (9.1): 18 arquivos de teste, 198 testes passando, incluindo store v2, migração v1 → v2, SQLite WASM/OPFS, isolamento entre cronogramas, painel, navegação, bloqueios de sessão ativa, renomear/favoritar/filtrar/ordenar/excluir cronogramas, exclusão individual/em lote de registros e limpeza de seleção.
- `npm run build` (9.1): concluído sem erros (TypeScript + Vite; apenas aviso de chunk acima de 500 kB).
- `openspec validate --all --strict --no-interactive` (9.1): 2 passed, 0 failed; change `multiplos-cronogramas` válido (INFO esperados sobre specs principais ausentes até arquivar `cronograma`).
- Aceitação em Chrome real da ampliação (9.2, Playwright com Chrome headless e relógio virtual, 429 verificações aprovadas): criação de quatro cronogramas com validação de nome vazio/duplicado; renomear com foco inicial, Cancelar/Esc, validações pt-BR, unicidade ignorando o próprio cronograma e preservação de `createdAt`, disciplinas, subtópicos, grade, metas, progresso e registros; favoritar com `aria-pressed` e badge, favoritos sempre primeiro em todas as ordenações (data de criação mais recentes/mais antigos e nome A–Z/Z–A em pt-BR, incluindo ordenação de "Água"); filtro Todos/Favoritos com estado vazio "Nenhum cronograma favoritado" e ação "Ver todos"; exclusão de cronograma com confirmação de foco inicial em Cancelar, Cancelar/Esc preservando dados, confirmação removendo todos os dados aninhados, sucesso contextual com foco em Entendi, limpeza da seleção e recálculo do total consolidado; Registros com checkbox por bloco, "Selecionar todos" com estado indeterminado, contador, exclusão individual preservando o bloco irmão da mesma sessão, exclusão em lote com Cancelar/Esc mantendo a seleção, confirmações e sucessos contextuais com quantidade e tempo líquido, limpeza da seleção ao trocar de cronograma/sair da tela, estado vazio "Nenhum bloco registrado" e recálculo imediato de totais do dia/acumulado/por disciplina, metas e total consolidado; sessão ativa bloqueando troca/criação/renomeação/exclusão com mensagens pt-BR e banner "Retomar estudo", permitindo favoritar e liberando as ações ao encerrar; persistência após recarga e após `docker compose down`/`docker compose up -d`, sem erros de página/console nem requisições externas (resultado salvo em `resultado-e2e-v3.json`).
- Docker (9.2): imagem `cronograma-estudos:local` reconstruída com `docker compose up -d --build`; `docker compose config` mantém serviço único `app` em `8080:80`, sem volumes; `http://localhost:8080` e `http://127.0.0.1:8080` respondem HTTP 200, container em execução antes e depois do restart.

## Workflow follow-up

- Implementar e arquivar o change `cronograma` antes de arquivar este change, para que as specs principais de `cronograma-planejamento`, `timer-sessao`, `registro-horas` e `execucao-local-docker` existam e recebam os deltas `MODIFIED`.
- Arquivar este change após os requisitos de revisão do projeto serem atendidos.
- Validar o resultado arquivado com `openspec validate --all --strict --no-interactive`.
