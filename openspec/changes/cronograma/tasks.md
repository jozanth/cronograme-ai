# Tasks

> As tarefas 1–7 correspondem à entrega inicial (v1) já verificada. As tarefas 8–12 cobrem a revisão aprovada de escopo (sessões com várias disciplinas ou dia da grade, registros por bloco, metas com escopo, migração v2 e modais de remoção) e foram implementadas e verificadas conforme o registro de verificação ao final. As tarefas 13 cobrem a revisão do alarme MP3 e do início manual do próximo bloco, também implementada e verificada. As tarefas 14 registram a revisão da preferência global de transição Manual/Automático, ainda pendente de implementação.

## 1. Fundação do projeto

- [x] 1.1 Criar o app com Vite + React + TypeScript + Tailwind CSS v4, scripts `dev`, `build` e `test` e estrutura `src/`; verificar que `npm run build` conclui sem erros
- [x] 1.2 Configurar Vitest + React Testing Library + jsdom e um teste de fumaça da tela inicial; verificar que `npm test` executa e passa
- [x] 1.3 Definir os tipos e o estado inicial do domínio (`Discipline`, `ScheduleEntry`, `Goal`, `SessionRecord`, `TimerPreset`, `AppState`) em `src/domain/types.ts`; verificar compilação TypeScript sem erros e teste unitário do estado inicial
- [x] 1.4 Implementar o shell responsivo baseado no TailAdmin (barra lateral com Planejamento, Estudar e Registros, cabeçalho fixo, gaveta no celular) e os tokens visuais base (cores `brand`, superfícies claras/escuras, tipografia Outfit local, cards, botões e ícones SVG embutidos); verificar teste de renderização das três seções e `npm run build`
- [x] 1.5 Implementar o tema claro/escuro com botão acessível no cabeçalho, preferência no armazenamento local do navegador (`cronograma:tema`, fora do banco), tema inicial por `prefers-color-scheme` e aplicação antes da primeira pintura sem flash; verificar testes de alternância, persistência, tema inicial do sistema e fallback sem armazenamento disponível, além de `npm run build`
- [x] 1.6 Documentar no `README.md` os comandos de desenvolvimento e testes; verificar que os comandos documentados executam conforme descrito

## 2. Domínio e persistência local

- [x] 2.1 Implementar o armazenamento local versionado v1 (`localStorage`, `schemaVersion`) com carga, salvamento e backup de JSON corrompido; verificar testes de round-trip, versão desconhecida e JSON inválido (a migração para SQLite na v2 está nas tarefas 8.2 e 8.5)
- [x] 2.2 Implementar validadores de nomes de disciplina e subtópico com mensagens em pt-BR; verificar testes para nome vazio, duplicado e válido
- [x] 2.3 Implementar utilitários de data/hora local (`localDate`, `HH:mm`, `Xh YYmin`) e geração de IDs; verificar testes de sessão na meia-noite, data local e formatação de duração
- [x] 2.4 Integrar o store central (Context + reducer) que carrega e persiste o estado v1; verificar teste que altera o estado, recarrega a partir do armazenamento e mantém os dados

## 3. Planejamento

- [x] 3.1 Implementar CRUD de disciplinas com validação e remoção que preserva registros; verificar testes de criar, editar, nome vazio, nome duplicado e remoção com histórico
- [x] 3.2 Implementar subtópicos opcionais por disciplina (habilitar/desabilitar, CRUD e validação); verificar testes de disciplina sem subtópicos, nomes duplicados e remoção de subtópico
- [x] 3.3 Implementar a grade semanal com dia, horários e associação de disciplina/subtópico, incluindo validação de fim e sobreposição; verificar testes de entrada válida, horário inválido, sobreposição e horários adjacentes
- [x] 3.4 Implementar metas por disciplina com carga horária e/ou prazo, validação, edição e remoção; verificar testes de meta com carga, meta só com prazo, meta inválida e remoção
- [x] 3.5 Construir a tela de Planejamento em pt-BR integrando disciplinas, subtópicos, grade e metas com abas no estilo TailAdmin, formulários validados, cards de meta com barra de progresso e badge de estado, modais de confirmação e estados vazios; verificar teste do fluxo de cadastro e `npm run build`

## 4. Timer de estudo

- [x] 4.1 Implementar o gerador de sequência de fases (`N` pausas -> `N + 1` focos) e a validação do preset; verificar testes para 0, 1 e 2 pausas e valores inválidos
- [x] 4.2 Implementar o motor de timer baseado em timestamps com contagem regressiva, transições automáticas e exibição de fase/progresso; verificar testes com relógio fake para foco, intervalo e conclusão
- [x] 4.3 Implementar a pausa de emergência (congelar/retomar) e o encerramento manual com status interrompida; verificar testes de tempo congelado excluído e foco parcial contabilizado
- [x] 4.4 Implementar o alarme com Web Audio API, desbloqueio no início e fallback visual; verificar teste de disparo nas transições e comportamento quando o áudio não está disponível
- [x] 4.5 Implementar persistência e recuperação da sessão ativa e a atualização do preset da disciplina ao iniciar; verificar testes de snapshot, recarga convertida em sessão interrompida e presets independentes entre disciplinas
- [x] 4.6 Construir a tela Estudar em pt-BR com seleção, preset, timer e controles integrados ao store, usando cards do design system, badge de fase, barra de progresso, estado congelado realçado e feedback visual de transição; verificar teste do fluxo iniciar -> pausar -> retomar -> encerrar e `npm run build`

## 5. Registros e horas líquidas

- [x] 5.1 Implementar a criação automática de registro ao concluir ou interromper a sessão, com snapshots e `localDate`; verificar testes de sessão concluída, interrompida e registro único por sessão
- [x] 5.2 Implementar o cálculo do tempo líquido da sessão, excluindo intervalos e pausa de emergência e incluindo foco parcial; verificar testes com relógio fake e casos de borda
- [x] 5.3 Implementar as agregações por disciplina e por dia local, incluindo disciplina removida; verificar testes de múltiplas disciplinas, dias diferentes, sessão que atravessa a meia-noite e histórico preservado
- [x] 5.4 Implementar o progresso das metas (parcial, atingida, prazo vencido e meta só com prazo) com atualização imediata após a sessão; verificar testes de cada estado
- [x] 5.5 Construir a tela Registros em pt-BR com cards de resumo, total do dia e seletor de data, totais por disciplina, histórico em tabela/cards com badges de status e estado vazio; verificar teste de atualização sem recarregar e `npm run build`

## 6. Docker e execução local

- [x] 6.1 Criar o `Dockerfile` multi-stage (build Node + runtime nginx) e o `nginx.conf` com fallback de SPA; verificar build da imagem e resposta HTTP 200 em `http://localhost:8080`
- [x] 6.2 Criar o `docker-compose.yml` com serviço único, porta `8080:80`, sem volumes e sem backend, além do `.dockerignore`; verificar `docker compose config` válido e subida com `docker compose up`
- [x] 6.3 Documentar a execução via Docker no `README.md`, incluindo `--build` após alterações e o aviso de dados no navegador; verificar os comandos documentados e o smoke test do container
- [x] 6.4 Verificar a persistência dos dados após recriar o container no mesmo navegador; verificar que disciplinas e registros continuam disponíveis após `docker compose down` e `docker compose up`

## 7. Integração e aceitação

- [x] 7.1 Rodar `npm test` e `npm run build` e corrigir falhas; verificar que ambos terminam sem erros
- [x] 7.2 Validar o OpenSpec com `openspec validate --all --strict --no-interactive`; verificar que o change passa
- [x] 7.3 Executar o roteiro de aceitação manual em pt-BR cobrindo cadastro, grade, metas, timer com alarme, pausa de emergência, encerramento, totais por disciplina/dia, alternância e persistência do tema claro/escuro (incluindo contraste e recarga) e recarga; verificar cada cenário das specs e registrar o resultado
- [x] 7.4 Subir com `docker compose up` e verificar que o app abre em `http://localhost:8080`, sem Node no host e com dados restritos ao navegador; verificar também o encerramento com `docker compose down`

## 8. Modelo v2, migração e regras de domínio

- [x] 8.1 Atualizar tipos e estado inicial para `schemaVersion` 2: `Goal.subtopicIds?`, `SessionRecord.sessionId?`/`blockIndex?` e snapshot com lista de blocos e `breakSeconds`; verificar compilação TypeScript e testes de tipos/estado inicial
- [x] 8.2 Implementar a migração automática v1 → v2: ler o estado v1 (`localStorage`, `schemaVersion` 1), preservar disciplinas, subtópicos, grade, presets e registros, converter metas antigas em disciplina inteira e sessão ativa v1 em sessão interrompida, e gravar o estado migrado no SQLite v2; verificar testes de metas, registros, snapshot ativo, persistência em v2 e backup de JSON inválido/versão desconhecida
- [x] 8.3 Atualizar as operações de metas para permitir várias metas por disciplina com escopo de disciplina inteira ou de um ou mais subtópicos, validação de escopo e edição/remoção por ID; verificar testes de criação, edição, remoção, múltiplas metas e escopos inválidos
- [x] 8.4 Implementar a cascata de metas: remover subtópico retira-o do escopo, exclui metas de subtópicos que ficarem vazias e preserva metas de disciplina inteira; remover disciplina exclui todas as suas metas; verificar testes de cada caso
- [x] 8.5 Implementar a camada de repositório com SQLite no navegador via WASM (`@sqlite.org/sqlite-wasm`) sobre o armazenamento local do navegador (OPFS quando disponível, com fallback compatível), com schema versionado, carga/salvamento transacional, backup dos dados brutos em corrupção/versão incompatível e aviso em pt-BR; verificar testes de round-trip, migração, fallback e dados inválidos

## 9. Timer multi-disciplina e dia da grade

- [x] 9.1 Implementar o planejamento manual de blocos com seleção de qualquer quantidade de disciplinas, ordem, subtópico opcional e organização alternada ou uma disciplina por vez; validar `N + 1 >= quantidade de disciplinas` e distribuir os blocos conforme a regra determinística; verificar testes de alternância, grupos contíguos, resto e erro de blocos insuficientes
- [x] 9.2 Implementar o modo Dia da grade: carregar entradas do dia ordenadas por início, usar `fim - início` como duração do foco, associar disciplina/subtópico da entrada, calcular pausas como `blocos - 1`, validar intervalo e bloquear dia sem entradas com estado vazio; verificar testes de ordenação, durações variáveis, pausas automáticas e dia vazio
- [x] 9.3 Adaptar snapshot e motor de timer para uma lista de blocos com durações possivelmente variáveis, sequência de F focos e F - 1 intervalos, indicador "Bloco X de Y", alarme em cada virada, pausa de emergência congelando o bloco atual e encerramento; verificar testes com relógio fake para blocos fixos e variáveis
- [x] 9.4 Ajustar o comportamento de presets: carregar o preset da primeira disciplina selecionada no modo manual, salvar o preset confirmado em todas as participantes e não sobrescrever presets no modo Dia da grade; verificar testes de presets independentes e de sessão multi-disciplina
- [x] 9.5 Atualizar a tela Estudar com seletor de modo, seleção múltipla ordenável, subtópico opcional, escolha de organização, prévia/estado vazio do dia da grade, identificação do bloco atual e controles acessíveis; verificar testes de UI e `npm run build`

## 10. Registros por bloco e progresso por escopo

- [x] 10.1 Ajustar a geração de registros para criar um registro por bloco de foco com `sessionId`, `blockIndex`, snapshots de nomes, status `concluida`/`interrompida`, foco parcial e zero segundos no primeiro bloco; não registrar intervalos nem blocos não iniciados e garantir idempotência na finalização/recuperação; verificar testes
- [x] 10.2 Atualizar agregações e histórico para vários registros por sessão, `localDate` comum, totais por disciplina/dia e registros legados; verificar testes de sessão multi-disciplina, interrupção, meia-noite e histórico individual por bloco
- [x] 10.3 Implementar o progresso de metas por escopo (disciplina inteira inclui todos os registros; subtópicos incluem apenas os escolhidos e ignoram registros sem subtópico), mantendo metas da mesma disciplina independentes e compatíveis com registros v1; verificar testes de cada cenário
- [x] 10.4 Atualizar a tela Registros e os cards de metas para refletir registros por bloco, escopos, progressos independentes e estados de prazo; verificar testes de UI e `npm run build`

## 11. Modais de remoção e feedback

- [x] 11.1 Implementar modais reutilizáveis baseados em `<dialog>` para confirmação (item, consequências, Cancelar/Remover, Esc, foco inicial seguro) e sucesso contextual em pt-BR (fechar e devolver foco), com `aria-labelledby`/`aria-describedby`; verificar testes de teclado, foco e acessibilidade
- [x] 11.2 Integrar o fluxo de dois modais em todas as remoções de disciplina, subtópico, entrada da grade e meta, garantindo cancelamento sem alteração, cascata com um único par de modais e remoção dos alertas inline de sucesso; atualizar e verificar testes de UI
- [x] 11.3 Atualizar o formulário de metas do Planejamento com escopo de disciplina inteira/subtópicos, múltiplas metas por disciplina e cards com escopo/progresso, mantendo os fluxos de remoção; verificar testes de UI e `npm run build`

## 12. Testes, build, Docker e aceitação

- [x] 12.1 Atualizar e ampliar testes unitários, de store e de telas para cobrir todas as novas specs e preservar os cenários existentes; verificar `npm test`
- [x] 12.2 Rodar `npm test` e `npm run build` e corrigir falhas; verificar que ambos terminam sem erros
- [x] 12.3 Validar o OpenSpec com `openspec validate --all --strict --no-interactive`; verificar que o change passa
- [x] 12.4 Atualizar e executar o roteiro de aceitação em Chrome real cobrindo modos manual e dia da grade, subtópicos opcionais, organizações de blocos, dia sem grade, registros por bloco, interrupção/recuperação, metas por escopo independentes, cascatas e os dois modais em cada remoção, tema e persistência; registrar o resultado
- [x] 12.5 Reconstruir a imagem Docker e verificar `http://localhost:8080`, ausência de backend/recursos externos, migração de dados v1 e persistência no mesmo navegador após `docker compose down` e `docker compose up -d`
- [x] 12.6 Atualizar o registro de verificação ao final da implementação da revisão

## Registro de verificação (revisão v2)

- `npm test`: 18 arquivos de teste, 175 testes passando (inclui domínio v2, migração v1 → v2, SQLite WASM/OPFS com fallback, store central, painel, planejamento, estudo multi-disciplina, registros, diálogos, tema, alarme e integração das telas).
- `npm run build`: concluído sem erros (TypeScript + Vite).
- `openspec validate --all --strict --no-interactive`: changes `cronograma` e `multiplos-cronogramas` aprovados (4 INFO esperados sobre specs principais ausentes até o arquivamento em ordem).
- Aceitação em Chrome real (Playwright com Chrome headless, 397 verificações aprovadas, Fases 1–10): Painel inicial com total consolidado, cards por cronograma, criação em `<dialog>` com validações pt-BR, bloqueios e banner de sessão ativa; contexto de seleção em memória (seleção abre Planejamento, recarga volta ao Painel); disciplinas/subtópicos/grade/metas isolados entre três cronogramas; metas múltiplas por escopo (disciplina inteira e subtópicos) com progresso independente e cascatas; fluxo de dois modais `<dialog>` em todas as remoções (foco inicial em Cancelar e Entendi, Esc/Cancelar sem alteração, mensagem contextual única, cascata com um único par de modais, sem alertas inline de sucesso); timer manual multi-disciplina (ordem, subtópico opcional, organizações alternada e uma disciplina por vez, presets salvos nas participantes, reordenação sem trocar preset); Dia da grade com `K-1` pausas automáticas, durações variáveis e presets preservados; pausa de emergência congelando a contagem; encerramento manual como `interrompida` (inclusive 0 s); conclusão automática como `concluida`; alarme Web Audio com 2 osciladores por transição (6 bipes na sessão manual e na do dia da grade); recuperação após recarga convertendo a sessão ativa em registro interrompido e bloqueios de troca/criação durante sessão ativa; registros por bloco com totais do dia, acumulado e por disciplina; tema claro/escuro com contraste 17:1 / 17,75:1; nenhum recurso externo nem erro de página/console.
- Persistência e Docker: dados v2 gravados em OPFS (`cronograma-estudos.sqlite3`, 114688 bytes), preservados após `docker compose down` e `docker compose up -d` (container `cronograme-ai-app-1`, `http://localhost:8080` HTTP 200, compose sem volumes); migração automática v1 → v2 em perfil limpo criando "Meu cronograma" a partir de `cronograma:estado`, preservando backup em `cronograma:backup:v1`, convertendo sessão ativa v1 em interrompida e exibindo notificação única que some após recarga.
- Limitação de ambiente: a execução visual foi automatizada em Chrome headless; o alarme sonoro foi verificado pela chamada ao Web Audio API e contagem de osciladores, não por audição humana.

## Workflow follow-up

- Implementar e validar as tarefas 8–12 desta revisão em código e testes.
- Arquivar o change após os requisitos de revisão do projeto serem atendidos.
- Validar o resultado arquivado com `openspec validate --all --strict --no-interactive`.

## 13. Revisão: alarme MP3 e início manual do próximo bloco

- [x] 13.1 Atualizar o domínio do timer para estado de espera entre blocos (`pendingPhase`), sem transição automática para o próximo bloco; só concluir automaticamente o último bloco de foco
- [x] 13.2 Adicionar ação pura/dispatch para iniciar manualmente o próximo bloco (intervalo ou foco) somente após confirmação do usuário
- [x] 13.3 Substituir o bipe por `alarm_sound.mp3` como som padrão (asset estático em `public/`), mantendo desbloqueio no gesto de início e fallback visual em pt-BR quando o áudio falhar
- [x] 13.4 Atualizar a UI de Estudar para tocar o alarme ao final de cada bloco, exibir estado de espera e mostrar botão "Iniciar intervalo" / "Iniciar foco" (exceto no último bloco)
- [x] 13.5 Ajustar persistência/recuperação para o estado de espera (reload mantém regra de interrupção, sem contar tempo do bloco não iniciado)
- [x] 13.6 Atualizar testes (domínio, alarme, store, telas/integração) e rodar `npm test`, `npm run build` e `openspec validate --all --strict --no-interactive`

## Registro de verificação (revisão: alarme MP3 e início manual)

- `npm test`: 18 arquivos de teste, 210 testes passando (domínio com `pendingPhase` e início manual, alarme HTMLAudioElement com `/alarm_sound.mp3`, store com `session/start-next` e recuperação em espera, UI Estudar com estado "Aguardando", botões "Iniciar intervalo"/"Iniciar foco", alarme em todos os blocos, fallback visual e reload em espera).
- `npm run build`: TypeScript + Vite concluídos sem erros; `public/alarm_sound.mp3` copiado para `dist/alarm_sound.mp3`.
- `openspec validate --all --strict --no-interactive`: changes `cronograma` e `multiplos-cronogramas` aprovados (2 passed, 0 failed; 4 INFO esperados sobre specs principais ausentes até o arquivamento).

## 14. Revisão: preferência global de transição Manual/Automático

- [x] 14.1 Adicionar `blockTransitionMode` (`manual` padrão | `automatic`) ao estado global persistido, com ação no store, normalização de estados sem o campo para `manual` e carregamento preservando a preferência
- [x] 14.2 Adaptar o motor de timer para alternar entre espera manual (`pendingPhase`) e transição automática conforme a preferência, incluindo troca para Manual durante bloco em contagem e troca para Automático durante a espera sem iniciar o bloco pendente até o clique
- [x] 14.3 Exibir na tela Estudar o controle global "Transição entre blocos" (Manual/Automático) antes e durante a sessão, mantendo "Aguardando", botões "Iniciar intervalo"/"Iniciar foco" e bloqueio da pausa de emergência apenas enquanto houver espera pendente
- [x] 14.4 Manter o alarme `alarm_sound.mp3` ao final de todos os blocos e a conclusão automática do último foco nos dois modos de transição
- [x] 14.5 Atualizar testes de domínio, store, persistência, UI e integração cobrindo padrão Manual, transição automática, preferência compartilhada entre cronogramas, trocas durante bloco/espera, recarga e fallback de áudio
- [x] 14.6 Rodar `npm test`, `npm run build` e `openspec validate --all --strict --no-interactive` e adicionar o registro de verificação

## Registro de verificação (revisão: preferência global de transição Manual/Automático)

- `npm test`: 18 arquivos de teste, 235 testes passando (inclui domínio com avanço automático por múltiplas fases, durações variáveis, trocas entre modos durante bloco e espera, congelamento/encerramento/recuperação no modo Automático; store com ação de preferência global, normalização de valor inválido, compartilhamento entre cronogramas, persistência, recuperação, `session/start-next` preservando espera após troca para Automático e flush em `pagehide`; alarme com parada imediata ao iniciar o próximo bloco manualmente e no encerramento manual da sessão; storage com round-trip do modo, banco v2 legado sem `block_transition_mode` ou com valor inválido normalizando para `manual`; UI Estudar com controle visível antes e durante a sessão, padrão Manual, transição automática sem espera e alarme em todos os blocos incl. Dia da grade, troca Automático→Manual em bloco e Manual→Automático em espera mantendo botão e pausa indisponível, parada do alarme ao acionar “Iniciar intervalo/foco” inclusive após troca para Automático, contador da sessão em `HH:MM:SS` (horas:minutos:segundos) validado em `time.test.ts` e nas telas, recarga em espera, fallback visual de áudio; integração com preferência compartilhada entre cronogramas e persistência após recarregar).
- `npm run build`: TypeScript + Vite concluídos sem erros.
- `openspec validate --all --strict --no-interactive`: changes `cronograma` e `multiplos-cronogramas` aprovados (2 passed, 0 failed; 4 INFO esperados sobre specs principais ausentes até o arquivamento).
