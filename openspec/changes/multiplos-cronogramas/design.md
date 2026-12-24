# Design

## Context

Ver `proposal.md` (Why) e as specs em `specs/`. O app entregue pelo change `cronograma` tem um único planejamento em `AppState` — com sessões manuais multi-disciplina ou por dia da grade, subtópico opcional, registros por bloco de foco e várias metas por disciplina com escopo — três seções (Planejamento, Estudar, Registros), persistência em SQLite no navegador (WASM) versionada por `schemaVersion`, motor de timer baseado em timestamps e interface com os componentes/tokens do TailAdmin.

Este design mantém as decisões já tomadas para stack (React + TypeScript + Vite + Tailwind v4), temas, timer, Docker e componentes, e estende apenas o modelo de estado, a navegação, os seletores e a persistência/migração (schema/migrations SQLite). A ampliação de gerenciamento adiciona renomear, favoritar, excluir cronogramas (com favoritos sempre à frente, filtros e ordenação) e excluir registros individualmente ou em lote.

Pré-requisito de ordem: as capabilities modificadas por este change só existem em `openspec/specs/` depois que o change `cronograma` for arquivado (`openspec validate` já sinaliza isso como INFO). As tarefas assumem o app base implementado e as specs principais criadas.

## Goals / Non-Goals

**Goals:**

- Isolar disciplinas, subtópicos, grade, metas, presets e sessões por cronograma, preservando exatamente as regras já definidas dentro de cada escopo.
- Ter o Painel como tela inicial, com navegação clara entre visão consolidada e contexto de um cronograma, além de gerenciamento (renomear, favoritar, excluir), ordenação e filtros.
- Permitir excluir registros de estudo individualmente ou em lote, com recálculo imediato de totais e metas.
- Migrar dados locais v1 (planejamento único) para v2 sem perda perceptível e manter compatibilidade com bancos v2 já existentes.
- Reutilizar o motor de timer e as funções de domínio existentes, mudando o escopo de `AppState` para um `Cronograma`.

**Non-Goals:**

- Duplicar ou arquivar cronogramas, desfazer exclusões ou manter lixeira/histórico de auditoria.
- Vista combinada de grade, disciplinas ou histórico entre cronogramas; o consolidado é só o total do dia no painel.
- Mudar o comportamento interno de timer, validações de planejamento, cálculo de metas ou temas.
- Persistir a navegação/seleção ou a preferência de ordenação/filtro: o app sempre abre no Painel e a ordenação/filtro padrão é reaplicada.

## Decisions

### 1. Cronograma como contêiner aninhado no `AppState` (schemaVersion 2)

```text
AppState (schemaVersion: 2)
+-- cronogramas: Cronograma[]
|   +-- id, name, favorite, createdAt, updatedAt
|   +-- disciplines: Discipline[]        (cada uma com subtopics e timerPreset)
|   +-- scheduleEntries: ScheduleEntry[]
|   +-- goals: Goal[]
|   +-- sessions: SessionRecord[]
+-- activeSession?: ActiveSessionSnapshot (inclui cronogramaId e cronogramaName)
```

```ts
interface Cronograma {
  id: string;
  name: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  disciplines: Discipline[];
  scheduleEntries: ScheduleEntry[];
  goals: Goal[];
  sessions: SessionRecord[];
}

interface SessionRecord {
  // um registro por bloco de foco (campos do change `cronograma`: sessionId, blockIndex,
  // disciplina, subtópico opcional, snapshots de nomes, localDate, startedAt, endedAt,
  // focusSeconds e status)
  cronogramaId: string;
  cronogramaName: string;
}
```

`ActiveSessionSnapshot` ganha `cronogramaId` e `cronogramaName`; o restante do snapshot do motor (incluindo a lista de blocos e `breakSeconds`) continua como definido no change `cronograma`. `Discipline`, `ScheduleEntry` e `TimerPreset` não mudam de forma; `Goal` mantém o formato do change `cronograma` (`subtopicIds?`) e `SessionRecord` acrescenta apenas `cronogramaId`/`cronogramaName` aos campos por bloco.

`favorite` é booleano com padrão `false`. No SQLite, a tabela `cronogramas` ganha a coluna `favorite INTEGER NOT NULL DEFAULT 0`; como o schema permanece na versão 2 (change ainda não arquivado), bancos v2 já existentes sem essa coluna recebem `ALTER TABLE cronogramas ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0` antes da leitura, sem perda de dados, e a migração v1 cria "Meu cronograma" com `favorite: false`. `createdAt` continua em ISO 8601 e é usado na ordenação; renomear atualiza `name` e `updatedAt`, enquanto favoritar altera apenas `favorite`.

Alternativas descartadas:

- **Coleções planas com `cronogramaId` em cada entidade**: facilita consultas globais, mas exige filtrar em todo lugar e permite referências cruzadas (entrada da grade de A apontando para disciplina de B). O aninhamento torna o escopo impossível de esquecer e espelha o conceito de contêiner.
- **Um banco/namespace por cronograma**: obriga a descobrir/agrupar bancos, gravar em vários lugares por operação e tratar corrupção parcial. Um único banco SQLite local versionado (com tabelas por entidade e `cronogramaId`) já resolve gravação transacional, backup e migração.

O cronograma pode conter várias metas por disciplina no array `goals` — cada uma com escopo de disciplina inteira ou de subtópicos, conforme o change `cronograma` — e a unicidade de IDs e as referências de escopo passam a ser naturalmente locais ao cronograma.

### 2. Funções de domínio passam a receber o cronograma como escopo

As funções puras hoje aplicadas sobre `AppState` passam a operar sobre um `Cronograma` (ou sobre os arrays dele). O store seleciona o cronograma uma vez e entrega o escopo às telas/funções:

```ts
selectCronograma(state, id): Cronograma | undefined
validateCronogramaName(state.cronogramas, name, excludeId?): ResultadoValidacao
addScheduleEntry(cronograma, entrada): ResultadoOperacao // valida disciplina do próprio cronograma e sobreposição na grade dele
renameCronograma(state, id, name, now): DomainResult<AppState>
removeCronograma(state, id): DomainResult<AppState>
setCronogramaFavorite(state, id, favorite): DomainResult<AppState>
sortCronogramas(cronogramas, sort, filter): Cronograma[]
removeSessionRecords(cronograma, recordIds): DomainResult<Cronograma>
panelSummary(cronograma, todayLocalDate): CronogramaSummary
combinedDayTotal(state, todayLocalDate): number
```

- A validação de entrada da grade rejeita `disciplineId`/`subtopicId` que não existam no cronograma recebido (erro em pt-BR).
- Nome de cronograma: obrigatório, `trim` não vazio, único entre cronogramas após `trim` e comparação sem diferenciar maiúsculas/minúsculas, seguindo a mesma convenção do validador de nomes de disciplina. Na renomeação, o próprio cronograma é ignorado na checagem de duplicidade.
- Renomear preserva `createdAt` e todos os arrays aninhados (disciplinas, grade, metas e sessões); excluir remove o cronograma inteiro e todos os seus dados aninhados; favoritar altera apenas o booleano `favorite`.
- Ordenação: favoritos sempre antes dos não favoritos; dentro de cada grupo, `createdAt` crescente/decrescente ou nome em ordem alfabética pt-BR (`localeCompare` com `sensitivity: 'base'`), com desempate estável por nome e `id`. O filtro aceita `todos` ou `favoritos`.
- Exclusão de registros: remove apenas os `SessionRecord` cujos `id` estão em `recordIds` no cronograma selecionado, preservando os demais blocos (inclusive da mesma sessão); totais e progresso das metas derivam de `sessions` e são recalculados automaticamente.
- Remoção de disciplina afeta somente os arrays do cronograma recebido; registros históricos dele permanecem.
- O resumo do painel reutiliza o cálculo de progresso de metas existente: meta com carga horária é contada como atingida quando `targetMinutes` existe e o total líquido da disciplina no cronograma é `>= targetMinutes * 60`. Metas apenas com prazo não entram na contagem de metas com carga horária.
- Totais e agregações continuam em segundos inteiros; formatação `Xh YYmin` reutilizada.

### 3. Navegação, seleção e Painel

Estado de navegação em memória no store (não persistido):

```ts
interface NavigationState {
  view: 'painel' | 'planejamento' | 'estudar' | 'registros';
  selectedCronogramaId?: string;
}
```

- Ao carregar, `view = 'painel'` e nenhum cronograma selecionado. O Painel é o primeiro item da barra lateral, com ícone próprio, e o cabeçalho mostra o nome do cronograma selecionado quando em contexto de cronograma.
- Selecionar um cronograma define `selectedCronogramaId` e abre `planejamento` (as configurações já existentes). Voltar ao Painel mantém a seleção em memória; recarregar a página sempre retorna ao Painel.
- Sem cronograma selecionado, acionar Planejamento, Estudar ou Registros leva ao Painel com um aviso em pt-BR orientando a selecionar ou criar um cronograma.
- Criar cronograma usa um `<dialog>` nativo aberto pelo botão "Novo cronograma" no Painel; ao confirmar com sucesso, o novo cronograma vira o selecionado e o Planejamento dele abre vazio. Erros de validação aparecem junto ao campo (`aria-invalid`, `aria-describedby`).
- Bloqueio de troca: `canSwitchCronograma(state, targetId)` é falso quando existe sessão ativa com `cronogramaId !== targetId`. A seleção de outro cronograma e a ação de criar cronograma consultam essa guarda antes de abrir o modal/alterar o estado; quando bloqueadas, mantêm tudo como está e exibem um alerta inline em pt-BR (ex.: "Conclua ou encerre a sessão ativa em \"<cronograma>\" para trocar de cronograma."), com `aria-live="polite"`, mantido até a próxima ação. Selecionar o cronograma de origem da sessão continua permitido.
- Gerenciamento no Painel: cada card oferece, além de "Selecionar", uma estrela para alternar favorito (com `aria-pressed` e rótulo acessível com o nome do cronograma), "Renomear" e "Excluir", todos com rótulos acessíveis incluindo o nome. Favoritar é um toggle imediato persistido. Renomear abre um `<dialog>` com o nome atual preenchido, validação inline em pt-BR e botões "Cancelar"/"Salvar"; salvar com sucesso fecha o diálogo e atualiza o card. Excluir segue o padrão de dois modais do projeto: `ConfirmDialog` com título "Excluir cronograma", pergunta explícita se o usuário tem certeza da ação, consequências (todos os dados do cronograma excluídos permanentemente, ação irreversível) e foco inicial em "Cancelar"; ao confirmar, `SuccessDialog` "Cronograma excluído" com mensagem contextual e foco inicial em "Entendi".
- Exclusão de cronograma: remove o cronograma e todos os dados aninhados; se era o cronograma selecionado em memória, `selectedCronogramaId` é limpo; o Painel permanece exibido com cards, total consolidado e banner de sessão recalculados. Sem sessão ativa, qualquer cronograma pode ser excluído, inclusive o último (volta ao estado vazio com chamada para criar o primeiro).
- Ordenação e filtro no Painel: acima da grade, um filtro segmentado "Todos"/"Favoritos" e um select "Ordenar por" com as opções "Data de criação (mais recentes)" (padrão), "Data de criação (mais antigos)", "Nome (A–Z)" e "Nome (Z–A)". Favoritos aparecem sempre antes dos não favoritos em todas as opções; dentro de cada grupo aplica-se o critério escolhido. Com o filtro "Favoritos" e nenhum favorito, exibe estado vazio "Nenhum cronograma favoritado" com ação "Ver todos". A escolha de filtro/ordenação é estado local da tela, não persistido.
- Proteção durante sessão ativa: com sessão ativa, tentar renomear ou excluir qualquer cronograma é bloqueado antes de abrir o diálogo, mantendo os dados e exibindo alerta inline em pt-BR (ex.: "Conclua ou encerre a sessão ativa em \"<cronograma>\" para renomear este cronograma." / "... para excluir este cronograma."); favoritar continua permitido. As guardas ficam no store, não apenas na UI.
- Com sessão ativa, o Painel exibe um banner com o cronograma de origem e um botão "Retomar estudo" que navega para `estudar` (a seleção já é a de origem). O Painel não roda contagem regressiva.

### 4. Sessão ativa ancorada ao cronograma de origem

- Ao iniciar, o `ActiveSessionSnapshot` grava `cronogramaId`/`cronogramaName` do cronograma selecionado, além dos snapshots de disciplina/subtópico e do preset. O motor baseado em timestamps permanece como está (uma sessão ativa por vez).
- A tela Estudar oferece apenas disciplinas, subtópicos e presets do cronograma selecionado; o preset atualizado é gravado na disciplina desse cronograma.
- Navegar ao Painel não interrompe a sessão (o motor recalcula por timestamp). Encerrar (manual) ou concluir (automático) cria o registro no cronograma de origem, mesmo que a seleção corrente mude no futuro, e usa sempre `origin.cronogramaId`.
- Recuperação após recarregar: um snapshot ainda ativo é finalizado como `interrompida` no cronograma de origem com o foco acumulado até o último heartbeat. Se o cronograma de origem não existir no estado carregado (dado inconsistente), nenhum registro é criado, o snapshot é descartado e um aviso em pt-BR é exibido.

### 5. Persistência e migração v1 → v2 (SQLite no navegador)

O banco local do navegador (SQLite WASM, mesmo do change `cronograma`) é a fonte de verdade; a preferência de tema continua em chave própria (`cronograma:tema`) fora do banco de domínio.

- `schemaVersion: 2` com `cronogramas: Cronograma[]` é o formato corrente. Banco novo inicia no schema v2 (sem dados), com estado inicial vazio.
- `favorite` faz parte do schema v2: o `CREATE TABLE` já inclui `favorite INTEGER NOT NULL DEFAULT 0` e bancos v2 existentes sem essa coluna recebem `ALTER TABLE cronogramas ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0` antes da leitura; a validação de formato aceita `favorite` booleano e a migração v1 preenche `false`.
- Ao detectar dados legados v1 (formato de armazenamento local do change `cronograma`, ex.: estado em `localStorage`, ainda não migrados), em transação:
  1. Ler e preservar um backup dos dados brutos v1 no armazenamento do navegador (chave namespaced, ex.: `cronograma:backup:v1`) antes de qualquer escrita destrutiva.
  2. Criar um cronograma com id novo, nome "Meu cronograma", `favorite: false`, `createdAt`/`updatedAt` atuais, contendo as disciplinas, entradas da grade, metas e registros existentes.
  3. Preencher `cronogramaId`/`cronogramaName` nos `SessionRecord` migrados e no `activeSession`, se houver.
  4. Gravar o schema/dados v2 e exibir uma notificação única em pt-BR de que os dados foram organizados no cronograma "Meu cronograma".
- Migração é uma função/módulo testável, separado da camada de I/O. Se a migração falhar, aplica-se o tratamento de estado inválido: preservar backup dos dados brutos recuperáveis, iniciar vazio e avisar em pt-BR (sem sobrescrever o backup).
- Versão desconhecida ou banco corrompido seguem o mesmo tratamento (backup do bruto recuperável + estado vazio + aviso).

### 6. Painel e componentes (design system TailAdmin)

O Painel reutiliza Card, Button, Input, Badge, ProgressBar, Alert, estados vazios com SVG embutido e `<dialog>`, com os tokens já definidos para os modos claro e escuro.

- **Total geral do dia**: card de destaque com a soma consolidada de todos os cronogramas no dia local atual (`combinedDayTotal`), rótulo "Total estudado hoje - todos os cronogramas" e valor em `tabular-nums`.
- **Sessão ativa**: banner de atenção com o nome do cronograma de origem e botão "Retomar estudo", exibido só quando há sessão ativa.
- **Lista de cronogramas**: barra de controles acima da grade com filtro "Todos"/"Favoritos" e seleção "Ordenar por"; grade responsiva (1 coluna no celular, 2 em `md`, 3 em `xl`) de cards, cada um com indicador de favorito, nome, horas líquidas de hoje, total acumulado, barra de progresso e texto de metas com carga horária ("X de Y metas com carga horária" ou "Sem metas com carga horária") e ações: estrela de favoritar, "Selecionar", "Renomear" e "Excluir", com rótulos acessíveis incluindo o nome do cronograma. Os botões de seleção, renomeação e exclusão permanecem acionáveis durante sessão ativa para que o alerta de bloqueio explique o motivo; a estrela de favorito altera o estado normalmente.
- **Gerenciamento**: renomear reutiliza `<dialog>` e campo com validação inline (`aria-invalid`, `aria-describedby`); excluir usa `ConfirmDialog` + `SuccessDialog` com foco inicial em Cancelar/Entendi, Esc/Cancelar sem alteração e restauração de foco segura quando o card deixa de existir.
- **Lista vazia por filtro**: com filtro "Favoritos" sem resultados, mostrar estado vazio com ação "Ver todos" que volta o filtro para "Todos".
- **Criação**: botão primário "Novo cronograma" abre o `<dialog>` com campo "Nome do cronograma", mensagem de erro em pt-BR junto ao campo e botões "Cancelar"/"Criar". Com sessão ativa, a ação é bloqueada antes de abrir o diálogo e o alerta é exibido no Painel.
- **Estado vazio**: sem cronogramas, o Painel mostra o estado vazio com chamada para criar o primeiro cronograma.
- **Atualização de "hoje"**: a data local de referência é recalculada ao renderizar e revalidada em `focus`/`visibilitychange` e em um único timeout para a próxima meia-noite local (sem tick por segundo). Sessões que atravessam a meia-noite continuam atribuídas ao `localDate` de início.
- Nas demais seções, um rótulo de contexto discreto no topo indica o cronograma selecionado; o restante da interface permanece como definido no change `cronograma`.

### 7. Exclusão individual e em lote de registros

Na tela Registros, o histórico (tabela no desktop e cards no mobile) ganha um checkbox por registro com rótulo acessível contendo disciplina, data/horário e bloco, além de um checkbox "Selecionar todos" com estado indeterminado quando apenas parte dos registros está selecionada. A seleção é estado local da tela (IDs de registros do cronograma selecionado), limpa ao trocar de cronograma, ao sair da tela e após a exclusão; a barra de ações acima do histórico mostra "X selecionado(s)" e o botão "Excluir selecionados", desabilitado sem seleção.

- Acionar a exclusão abre um `ConfirmDialog` com título "Excluir registro" (1 selecionado) ou "Excluir registros" (N selecionados), informando quantidade, tempo líquido total dos selecionados, que os totais do dia, total acumulado, totais por disciplina, progresso das metas e total consolidado do painel serão recalculados e que a ação não pode ser desfeita; foco inicial em "Cancelar", Esc/Cancelar sem remover e mantendo a seleção.
- Confirmar remove por `id` somente os registros selecionados no cronograma atual, preservando os demais blocos (inclusive da mesma sessão), limpa a seleção e exibe `SuccessDialog` contextual ("Registro excluído"/"Registros excluídos") com "Entendi" como foco inicial.
- Selecionar um único registro cobre a exclusão individual pelo mesmo fluxo; não há ação destrutiva direta na linha sem confirmação. Totais e progresso das metas são seletores derivados de `sessions`, então são recalculados automaticamente e persistidos pelo store.
- Se todos os registros forem excluídos, o histórico mostra o estado vazio "Nenhum bloco registrado" e os totais ficam zerados.

### 8. Testes

- **Domínio**: validação/criação/renomeação de cronograma (vazio, duplicado, nome próprio permitido, preservação de dados e `createdAt`), favorito e ordenação (favoritos sempre primeiro, data de criação crescente/decrescente, nome A–Z/Z–A, filtro), exclusão de cronograma com dados aninhados, exclusão de registros individual/em lote preservando blocos irmãos, isolamento de disciplinas/grade/metas/sessões entre cronogramas (inclusive nomes iguais), rejeição de entrada com disciplina de outro cronograma, `panelSummary` e `combinedDayTotal` (hoje, acumulado, metas com carga horária, metas só com prazo, sessões interrompidas, disciplina removida), guarda de troca/renomeação/exclusão com sessão ativa, registro no cronograma de origem, migração v1 → v2 com e sem `activeSession` e com registros antigos.
- **Persistência**: round-trip de `favorite`, abertura de banco v2 existente sem a coluna `favorite` (coluna adicionada com padrão `false`), persistência de renomeação/favorito/exclusões de cronograma e registros após recarregar.
- **Motor/timer**: testes existentes continuam válidos; acrescentar snapshot com `cronogramaId`, conclusão/interrupção gravando no cronograma de origem e recuperação após reload finalizando como interrompida no cronograma correto.
- **Interface (RTL)**: app abre no Painel; estado vazio; criar cronograma válido/inválido; selecionar cronograma e ver apenas os dados dele em Planejamento/Estudar/Registros; retornar ao Painel; indicador de sessão ativa; bloqueio de seleção, criação, renomeação e exclusão com sessão ativa (favoritar permitido); renomeação válida/inválida/cancelada; exclusão de cronograma com Cancelar/Excluir, foco, sucesso contextual e limpeza de seleção; favoritos sempre primeiro, filtro Todos/Favoritos, estado vazio de favoritos e ordenações; seleção individual, "Selecionar todos" indeterminado, exclusão em lote com confirmação/sucesso, recálculo imediato de totais/metas/consolidado e limpeza de seleção ao trocar de cronograma; persistência após recarga; tema claro/escuro inalterado.
- `npm test` e `npm run build` devem passar; o container Docker não muda e o smoke test em `http://localhost:8080` continua válido.

## Risks / Trade-offs

- **Ordem com o change `cronograma`** → os arquivos `specs/` deste change não podem ser aplicados antes das specs principais existirem; arquivar `cronograma` primeiro (e só então arquivar este). As tarefas pressupõem o app base implementado.
- **Migração sem volta automática** → depois de gravar v2, uma versão anterior não lê os dados. Mitigação: backup dos dados brutos v1 no armazenamento do navegador antes de sobrescrever; rollback manual pode restaurar esse backup.
- **Bancos v2 existentes sem `favorite`** → a leitura falharia se a coluna fosse assumida. Mitigação: verificar as colunas de `cronogramas` na carga e adicionar `favorite` com `ALTER TABLE` e padrão `0` antes de ler; a coluna extra é ignorada por versões anteriores que selecionam apenas colunas conhecidas.
- **Vazamento entre cronogramas** → funções que ainda operem sobre `AppState` podem somar dados de todos. Mitigação: funções de domínio recebem `Cronograma`, o store seleciona o escopo uma vez e os testes cobrem nomes iguais em cronogramas diferentes e isolamento de totais/histórico.
- **Sessão ativa órfã após recarga com dado inconsistente** → snapshot aponta para cronograma inexistente. Mitigação: descartar o snapshot sem criar registro e avisar em pt-BR; demais dados permanecem intactos; renomear e excluir ficam bloqueados no store enquanto houver sessão ativa.
- **Bloqueio de troca durante a sessão** → impede consultar outro cronograma enquanto estuda. Mitigação: o Painel continua acessível e a mensagem explica como liberar (concluir ou encerrar a sessão); o indicador permite voltar ao estudo em um clique.
- **Exclusão permanente sem desfazer** → excluir cronograma ou registros remove dados sem lixeira. Mitigação: confirmação explícita com pergunta de certeza, consequências, foco inicial em Cancelar e modal de sucesso contextual; a ação em lote informa quantidade e tempo total antes de confirmar.
- **Exclusão acidental em lote** → marcar vários registros e confirmar pode remover mais do que o esperado. Mitigação: seleção explícita por checkbox, contador sempre visível, botão desabilitado sem seleção e resumo de quantidade/tempo na confirmação.
- **Confusão entre total do Painel e total do cronograma** → o consolidado e o escopado usam o mesmo formato. Mitigação: rótulos explícitos ("todos os cronogramas" no Painel; nome do cronograma nas seções).
- **Crescimento do banco local** → vários cronogramas aumentam o volume do banco no armazenamento do navegador. Mitigação: registros compactos e aviso já existente de limite/corrupção; aceito para uso pessoal local.
- **Virada de meia-noite com a aba esquecida aberta** → o "hoje" do Painel poderia ficar desatualizado. Mitigação: revalidação em foco/visibilidade e um timeout único para a próxima meia-noite local.
- **Metas apenas com prazo no resumo** → não são "atingidas" por carga horária. Mitigação: a contagem do Painel considera apenas metas com carga horária; metas só com prazo continuam exibidas e avaliadas na aba Metas.

## Migration Plan

- Pré-requisito: implementar e arquivar o change `cronograma` (specs principais criadas e app base funcionando).
- Implementar este change na ordem das tarefas; rodar `npm test` e `npm run build`.
- Bancos v2 existentes são lidos normalmente; a coluna `favorite` é adicionada automaticamente com valor padrão `false` na primeira carga após a atualização, sem perda de dados.
- Reconstruir o container com `docker compose up --build` e validar o smoke test em `http://localhost:8080`.
- Na primeira carga com dados legados v1, a migração cria o cronograma "Meu cronograma", grava o schema/dados v2 no banco SQLite local e preserva backup dos dados brutos v1 no armazenamento do navegador. Recarregar e recriar o container não alteram os dados.
- Rollback: voltar o código à versão anterior e reconstruir a imagem; se necessário, restaurar o backup v1 para a origem legada. A preferência de tema não é afetada e a coluna `favorite` adicional é ignorada por consultas anteriores que não a selecionam.
