# Tasks

## 1. Fundação do projeto

- [ ] 1.1 Criar o app com Vite + React + TypeScript + Tailwind CSS v4, scripts `dev`, `build` e `test` e estrutura `src/`; verificar que `npm run build` conclui sem erros
- [ ] 1.2 Configurar Vitest + React Testing Library + jsdom e um teste de fumaça da tela inicial; verificar que `npm test` executa e passa
- [ ] 1.3 Definir os tipos e o estado inicial do domínio (`Discipline`, `ScheduleEntry`, `Goal`, `SessionRecord`, `TimerPreset`, `AppState`) em `src/domain/types.ts`; verificar compilação TypeScript sem erros e teste unitário do estado inicial
- [ ] 1.4 Implementar o shell responsivo baseado no TailAdmin (barra lateral com Planejamento, Estudar e Registros, cabeçalho fixo, gaveta no celular) e os tokens visuais base (cores `brand`, superfícies claras/escuras, tipografia Outfit local, cards, botões e ícones SVG embutidos); verificar teste de renderização das três seções e `npm run build`
- [ ] 1.5 Implementar o tema claro/escuro com botão acessível no cabeçalho, preferência no armazenamento local do navegador (`cronograma:tema`, fora do banco), tema inicial por `prefers-color-scheme` e aplicação antes da primeira pintura sem flash; verificar testes de alternância, persistência, tema inicial do sistema e fallback sem armazenamento disponível, além de `npm run build`
- [ ] 1.6 Documentar no `README.md` os comandos de desenvolvimento e testes; verificar que os comandos documentados executam conforme descrito

## 2. Domínio e persistência local

- [ ] 2.1 Implementar a persistência local com SQLite no navegador (WASM, `@sqlite.org/sqlite-wasm`) com schema versionado (`schemaVersion`), migrações, carga/salvamento transacional e backup dos dados brutos em caso de corrupção ou versão incompatível; verificar testes de round-trip, versão desconhecida e banco inválido/corrompido
- [ ] 2.2 Implementar validadores de nomes de disciplina e subtópico com mensagens em pt-BR; verificar testes para nome vazio, duplicado e válido
- [ ] 2.3 Implementar utilitários de data/hora local (`localDate`, `HH:mm`, `Xh YYmin`) e geração de IDs; verificar testes de sessão na meia-noite, data local e formatação de duração
- [ ] 2.4 Integrar o store central (Context + reducer) que carrega e persiste o estado via repositório SQLite; verificar teste que altera o estado, recarrega a partir do banco local e mantém os dados

## 3. Planejamento

- [ ] 3.1 Implementar CRUD de disciplinas com validação e remoção que preserva registros; verificar testes de criar, editar, nome vazio, nome duplicado e remoção com histórico
- [ ] 3.2 Implementar subtópicos opcionais por disciplina (habilitar/desabilitar, CRUD e validação); verificar testes de disciplina sem subtópicos, nomes duplicados e remoção de subtópico
- [ ] 3.3 Implementar a grade semanal com dia, horários e associação de disciplina/subtópico, incluindo validação de fim e sobreposição; verificar testes de entrada válida, horário inválido, sobreposição e horários adjacentes
- [ ] 3.4 Implementar metas por disciplina com carga horária e/ou prazo, validação, edição e remoção; verificar testes de meta com carga, meta só com prazo, meta inválida e remoção
- [ ] 3.5 Construir a tela de Planejamento em pt-BR integrando disciplinas, subtópicos, grade e metas com abas no estilo TailAdmin, formulários validados, cards de meta com barra de progresso e badge de estado, modais de confirmação e estados vazios; verificar teste do fluxo de cadastro e `npm run build`

## 4. Timer de estudo

- [ ] 4.1 Implementar o gerador de sequência de fases (`N` pausas -> `N + 1` focos) e a validação do preset; verificar testes para 0, 1 e 2 pausas e valores inválidos
- [ ] 4.2 Implementar o motor de timer baseado em timestamps com contagem regressiva, transições automáticas e exibição de fase/progresso; verificar testes com relógio fake para foco, intervalo e conclusão
- [ ] 4.3 Implementar a pausa de emergência (congelar/retomar) e o encerramento manual com status interrompida; verificar testes de tempo congelado excluído e foco parcial contabilizado
- [ ] 4.4 Implementar o alarme com Web Audio API, desbloqueio no início e fallback visual; verificar teste de disparo nas transições e comportamento quando o áudio não está disponível
- [ ] 4.5 Implementar persistência e recuperação da sessão ativa e a atualização do preset da disciplina ao iniciar; verificar testes de snapshot, recarga convertida em sessão interrompida e presets independentes entre disciplinas
- [ ] 4.6 Construir a tela Estudar em pt-BR com seleção, preset, timer e controles integrados ao store, usando cards do design system, badge de fase, barra de progresso, estado congelado realçado e feedback visual de transição; verificar teste do fluxo iniciar -> pausar -> retomar -> encerrar e `npm run build`

## 5. Registros e horas líquidas

- [ ] 5.1 Implementar a criação automática de registro ao concluir ou interromper a sessão, com snapshots e `localDate`; verificar testes de sessão concluída, interrompida e registro único por sessão
- [ ] 5.2 Implementar o cálculo do tempo líquido da sessão, excluindo intervalos e pausa de emergência e incluindo foco parcial; verificar testes com relógio fake e casos de borda
- [ ] 5.3 Implementar as agregações por disciplina e por dia local, incluindo disciplina removida; verificar testes de múltiplas disciplinas, dias diferentes, sessão que atravessa a meia-noite e histórico preservado
- [ ] 5.4 Implementar o progresso das metas (parcial, atingida, prazo vencido e meta só com prazo) com atualização imediata após a sessão; verificar testes de cada estado
- [ ] 5.5 Construir a tela Registros em pt-BR com cards de resumo, total do dia e seletor de data, totais por disciplina, histórico em tabela/cards com badges de status e estado vazio; verificar teste de atualização sem recarregar e `npm run build`

## 6. Docker e execução local

- [ ] 6.1 Criar o `Dockerfile` multi-stage (build Node + runtime nginx) e o `nginx.conf` com fallback de SPA; verificar build da imagem e resposta HTTP 200 em `http://localhost:8080`
- [ ] 6.2 Criar o `docker-compose.yml` com serviço único, porta `8080:80`, sem volumes e sem backend, além do `.dockerignore`; verificar `docker compose config` válido e subida com `docker compose up`
- [ ] 6.3 Documentar a execução via Docker no `README.md`, incluindo `--build` após alterações e o aviso de dados no navegador; verificar os comandos documentados e o smoke test do container
- [ ] 6.4 Verificar a persistência dos dados após recriar o container no mesmo navegador; verificar que disciplinas e registros continuam disponíveis após `docker compose down` e `docker compose up`

## 7. Integração e aceitação

- [ ] 7.1 Rodar `npm test` e `npm run build` e corrigir falhas; verificar que ambos terminam sem erros
- [ ] 7.2 Validar o OpenSpec com `openspec validate --all --strict --no-interactive`; verificar que o change passa
- [ ] 7.3 Executar o roteiro de aceitação manual em pt-BR cobrindo cadastro, grade, metas, timer com alarme, pausa de emergência, encerramento, totais por disciplina/dia, alternância e persistência do tema claro/escuro (incluindo contraste e recarga) e recarga; verificar cada cenário das specs e registrar o resultado
- [ ] 7.4 Subir com `docker compose up` e verificar que o app abre em `http://localhost:8080`, sem Node no host e com dados restritos ao navegador; verificar também o encerramento com `docker compose down`

## Workflow follow-up

- Arquivar o change após os requisitos de revisão do projeto serem atendidos.
- Validar o resultado arquivado com `openspec validate --all --strict --no-interactive`.
