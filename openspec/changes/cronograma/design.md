# Design

## Context

O repositório já contém a versão 1 do Cronograma de Estudos, uma SPA local em pt-BR com planejamento, timer e registros persistidos no navegador. Esta revisão do change `cronograma` define a evolução para a versão 2 do estado local e do comportamento: sessões com uma ou mais disciplinas ou carregadas de um dia da grade, registro por bloco de foco, metas com escopo de disciplina inteira ou subtópicos (várias por disciplina) e remoções sempre confirmadas, seguidas de um modal de sucesso.

As restrições que moldam a solução continuam vindo do `proposal.md` e das specs: interface em pt-BR, uso local sem conta ou backend, dados persistidos apenas no navegador, timer configurável com alarme e pausa de emergência, e execução por `docker compose up` servindo o app em `http://localhost:8080`. O visual e a composição dos componentes seguem o design system do TailAdmin (https://tailadmin.com/components), reproduzido localmente sem dependência de CDN ou de serviços externos.

## Goals / Non-Goals

**Goals:**
- Aplicação web de página única, construída como ativos estáticos e servida por um container, sem lógica de servidor em tempo de execução.
- Motor de timer e cálculos de horas líquidas determinísticos e testáveis separadamente da interface, com blocos de foco de durações fixas ou variáveis (quando vindas da grade).
- Persistência local versionada em SQLite no navegador (WASM) (`schemaVersion` 2), com migração automática dos dados da versão 1 e sem envio de dados para fora do navegador.
- Interface responsiva e acessível em pt-BR baseada nos componentes do TailAdmin, com tema claro/escuro persistido, modais nativos de confirmação e de sucesso em todas as remoções.
- Registros e progresso de metas corretos por bloco, por subtópico e por escopo de meta.

**Non-Goals:**
- Contas, autenticação, multiusuário, sincronização, nuvem ou banco de dados no servidor.
- Metas com janela semanal/periódica ou reset automático; o progresso usa o total acumulado dentro do escopo da meta.
- Repetição infinita ou automática de disciplinas/blocos além do plano configurado para a sessão.
- Exportação/importação de dados, compartilhamento, aplicativos nativos e notificações fora da página aberta.
- Edição ou exclusão de registros históricos de sessões.
- Temas personalizáveis além de claro e escuro, ou paletas de cores escolhidas pelo usuário.

## Decisions

### 1. Stack: React + TypeScript + Vite + Tailwind CSS, com build estático
SPA em React com TypeScript, empacotada pelo Vite e servida como arquivos estáticos. TypeScript dá segurança ao modelo de domínio (timer, segundos, presets, escopos de meta) e o Vite mantém o build simples e rápido. O estilo usa Tailwind CSS v4 (via `@tailwindcss/vite`), mesma base do TailAdmin: os tokens de tema ficam em CSS (`@theme`) e o build gera apenas CSS estático, sem runtime de estilo. Alternativas descartadas: JavaScript puro (mais estado manual e propenso a erro), Next.js (SSR/backend desnecessários para um app local), frameworks com runtime de servidor (contrariam a restrição de app estático local) e bibliotecas de componentes prontas como MUI ou Ant Design (peso e identidade visual distantes da referência TailAdmin).

A navegação usa estado interno (seções da barra lateral), sem rotas de servidor. Testes de lógica com Vitest e testes de componentes/fluxos críticos com React Testing Library.

### 2. Modelo de dados e persistência local (SQLite no navegador)
Entidades principais, todas com IDs gerados localmente:
- `Discipline`: `id`, `name`, `subtopicsEnabled`, `subtopics[]`, `timerPreset`, `createdAt`, `updatedAt`.
- `ScheduleEntry`: `id`, `dayOfWeek` (0-6), `startMinutes`, `endMinutes`, `disciplineId`, `subtopicId?`.
- `Goal`: `id`, `disciplineId`, `subtopicIds?`, `targetMinutes?` e `deadline?` (`YYYY-MM-DD`). `subtopicIds` ausente ou vazio significa **disciplina inteira**; quando presente e não vazio, a meta cobre apenas os subtópicos indicados. É permitido manter várias metas para a mesma disciplina, com escopos diferentes ou iguais, cada uma com seu próprio `id`.
- `SessionRecord`: `id`, `disciplineId`, `disciplineName`, `subtopicId?`, `subtopicName?`, `localDate` (`YYYY-MM-DD`), `startedAt`, `endedAt`, `focusSeconds`, `status` (`concluida` | `interrompida`), `sessionId?` e `blockIndex?`. Os dois últimos são opcionais no tipo para aceitar registros legados da versão 1; registros novos sempre os preenchem. Cada registro representa um bloco de foco executado.
- `SessionBlockPlan`: `disciplineId`, `disciplineName`, `subtopicId?`, `subtopicName?`, `focusSeconds`; é um bloco de foco planejado dentro do snapshot da sessão ativa.
- `SessionSnapshot`: além de `id`, `localDate` de início, `startedAt`, `focusSeconds`, `frozenAt` e `heartbeatAt`, guarda a lista ordenada `blocks` de blocos de foco com suas durações, `breakSeconds` e o estado da fase em curso (se foco ou intervalo, índice do bloco/fase e instante de início). A sequência de fases é derivada dos blocos: há um intervalo entre cada dois blocos de foco consecutivos.
- `TimerPreset`: `focusMinutes`, `breakMinutes`, `pauses`.
- `AppState`: `schemaVersion` (`2`), disciplinas, grade, metas, registros e eventual snapshot de sessão ativa.

Persistência em **SQLite executado no navegador via WASM** (`@sqlite.org/sqlite-wasm`), com o banco salvo no armazenamento local do navegador (OPFS quando disponível, com fallback compatível). Não há backend nem banco no servidor: o app carrega o módulo WASM como ativo local do próprio bundle (sem CDN/serviço externo) e opera offline após o carregamento. O schema é versionado (`schemaVersion`) e evoluído por migrações determinísticas; na inicialização o app aplica apenas as migrações pendentes e carrega o estado.

A camada de acesso a dados (inicialização, migrações, leitura/gravação e transações) fica isolada em um módulo de repositório, e o estado da UI é derivado dele. Cada mutação relevante é persistida de forma transacional; se a inicialização/migração falhar por corrupção ou versão incompatível, os dados brutos recuperáveis são preservados em backup no armazenamento do navegador e o app inicia vazio com aviso em pt-BR, sem sobrescrever dados irrecuperáveis. Limites de cota do armazenamento do navegador são tratados com mensagem em pt-BR.

Os registros guardam snapshots de `disciplineName` e `subtopicName`, de modo que remover ou renomear disciplinas/subtópicos não altere o histórico. A data local (`localDate`) é gravada no início da sessão e compartilhada por todos os registros de blocos dela, garantindo que sessões que atravessam a meia-noite continuem atribuídas ao dia de início.

A preferência de tema não faz parte do `AppState`: fica em chave própria (`cronograma:tema`, valores `claro` | `escuro`), fora do banco de domínio, para não se perder em backup/migração do estado nem interferir nos dados do app.

### 3. Motor do timer baseado em timestamps e blocos
O timer não conta ticks de `setInterval`. Cada fase guarda seu instante de início e duração; o tempo restante é derivado de `Date.now()` a cada atualização de tela (intervalo de ~250 ms apenas para renderização). Isso evita deriva e permite recuperar o estado correto quando a aba fica em segundo plano.

**Montagem dos blocos.** A tela Estudar oferece dois modos:
- **Escolher disciplinas (manual)**: o usuário seleciona qualquer quantidade de disciplinas cadastradas (pelo menos uma), define a ordem e escolhe a organização. Para cada disciplina com subtópicos, o usuário pode selecionar um subtópico ou deixar sem subtópico; a escolha de subtópico é opcional. O formulário mantém foco, intervalo e pausas; `N` pausas produzem `F = N + 1` blocos de foco. A validação exige `F >= D` (quantidade de disciplinas selecionadas), pois cada disciplina deve aparecer em pelo menos um bloco.
  - **Alternar entre disciplinas**: o bloco `i` (base 0) recebe a disciplina `i % D` na ordem escolhida (ex.: A, B, A, B...).
  - **Uma disciplina por vez**: divide os `F` blocos o mais igualmente possível entre as `D` disciplinas, em grupos contíguos e na ordem escolhida; a divisão inteira `F / D` define a base e o resto é distribuído um a um para as primeiras disciplinas (ex.: 4 blocos e 2 disciplinas → A, A, B, B; 3 blocos e 2 disciplinas → A, A, B).
- **Dia da grade**: o usuário seleciona um dia da semana. O sistema carrega as entradas da grade daquele dia em ordem crescente de `startMinutes`; cada entrada vira um bloco de foco com duração `(endMinutes - startMinutes) * 60` segundos, disciplina e subtópico da própria entrada. O intervalo entre blocos usa o campo de intervalo (minutos) validado no formulário; a quantidade de pausas é automática (`blocos - 1`). Dia sem entradas exibe estado vazio, impede o início e orienta cadastrar horários no Planejamento.

**Presets.** Ao preparar uma sessão manual, o formulário carrega o último preset da primeira disciplina selecionada e permite editar foco, intervalo e pausas; ao iniciar, esses valores são salvos como o novo preset de todas as disciplinas participantes. Incluir/remover disciplinas depois não sobrescreve valores já exibidos/editados. No modo Dia da grade, a duração do foco vem dos horários da grade e os presets das disciplinas não são alterados.

**Execução.** A sequência alterna blocos de foco e intervalos: inicia no foco, executa um intervalo entre cada par consecutivo de focos e termina no último foco (`F` focos e `F - 1` intervalos). Ao detectar que uma fase venceu, o motor avança quantas fases forem necessárias, contabilizando apenas o tempo real de foco de cada bloco e finalizando automaticamente após o último foco. Ao retornar de uma suspensão longa da aba, o estado é recalculado e um único alarme toca, em vez de uma sequência de alarmes atrasados.

A pausa de emergência grava o instante de congelamento e, ao retomar, desloca o início da fase pelo tempo congelado, de modo que esse período não entre no foco líquido. O encerramento manual finaliza a sessão como interrompida e contabiliza o foco parcial do bloco de foco em curso, se houver.

O alarme usa a Web Audio API para gerar um bipe sem depender de arquivo externo. O contexto de áudio é desbloqueado no clique de início (gesto do usuário exigido pelos navegadores). Se o áudio for bloqueado, a interface fornece feedback visual da transição, e a limitação é registrada como risco.

### 4. Sessão ativa e recuperação após recarregar
O snapshot da sessão ativa é salvo nas transições (início, troca de fase/bloco, pausa, retomada) e em `pagehide`/`visibilitychange`, com o instante do último heartbeat. Ao carregar o app, um snapshot ainda marcado como ativo é finalizado como sessão interrompida, usando o foco acumulado até o último instante salvo. Blocos de foco já concluídos permanecem com seus registros `concluida`; se a fase em curso no snapshot for um bloco de foco, gera-se o registro `interrompida` com o foco parcial (inclusive zero); se for um intervalo, não há registro adicional. Essa é uma recuperação de melhor esforço: fechamentos abruptos do navegador podem perder os últimos segundos, mas não corrompem os registros anteriores. A geração é idempotente por `(sessionId, blockIndex)` para não duplicar registros em recargas ou atualizações da tela.

### 5. Registros por bloco e cálculos de horas líquidas
Cada bloco de foco gera um registro próprio. Blocos concluídos geram registros `concluida` com a duração líquida do bloco. Na interrupção manual ou recuperação, os blocos já concluídos mantêm `concluida` e o bloco de foco em curso gera um registro `interrompida` com o foco parcial decorrido; se a interrupção ocorrer no primeiro bloco antes de qualquer segundo, o registro `interrompida` é criado com zero segundos. Blocos não iniciados não geram registro e intervalos nunca geram registro. Todos os registros da sessão compartilham o mesmo `sessionId`, o `localDate` do início da sessão e índices `blockIndex` distintos.

Todos os tempos são armazenados em segundos inteiros e comparados sem arredondamento. As horas líquidas por disciplina somam `focusSeconds` de todos os registros agrupados por `disciplineId`, incluindo subtópicos e sessões interrompidas; se a disciplina foi removida, o nome do snapshot é usado na exibição. O total geral do dia soma os registros cujo `localDate` coincide, incluindo sessões interrompidas e disciplinas removidas. Como cada bloco tem seu próprio registro com seu próprio tempo, a soma dos registros de uma sessão multi-disciplina é exatamente o tempo líquido estudado, sem duplicar horas.

A formatação para o usuário é `Xh YYmin` (segundos não exibidos), mantendo os valores internos exatos. O progresso de uma meta compara a soma de `focusSeconds` dos registros dentro do escopo com `targetMinutes * 60`:
- **Disciplina inteira** (`subtopicIds` ausente/vazio): considera todos os registros da disciplina, com ou sem subtópico.
- **Subtópicos** (`subtopicIds` não vazio): considera apenas registros cujo `subtopicId` pertence ao escopo; registros sem subtópico ou de outros subtópicos não contam.

A meta é atingida quando o progresso é maior ou igual ao alvo, e o prazo é comparado com a data local atual. Metas diferentes da mesma disciplina têm progresso calculado de forma independente, sem reset periódico. Os totais e o progresso são derivados do estado (seletores memoizados) e recalculados a cada novo registro, sem depender de recarregar a página.

### 6. Estrutura de interface e design system baseado no TailAdmin
A referência de design é a biblioteca de componentes do TailAdmin (https://tailadmin.com/components), usada como guia de linguagem visual e de composição: shell de painel com barra lateral, cabeçalho fixo e área de conteúdo; cards; formulários; tabelas; badges; alertas; modais; abas; barras de progresso; notificações; estados vazios; e grade semanal inspirada na visão de semana do calendário. O TailAdmin é apenas referência: nenhum script, fonte ou CSS do site é carregado, e seus padrões são reimplementados como componentes React próprios com Tailwind, garantindo funcionamento offline e cumprindo a spec de ausência de serviços externos.

**Shell e navegação.** As três áreas — **Planejamento**, **Estudar** e **Registros** — ficam na barra lateral com ícones SVG embutidos e item ativo destacado em `brand-500`. Em telas `lg` (≥1024px) a barra é fixa à esquerda (~272px); em telas menores ela vira gaveta off-canvas aberta por um botão hambúrguer no cabeçalho, com fundo escurecido, fechando ao clicar fora, pressionar Esc ou escolher uma seção. O cabeçalho é fixo no topo com o título da seção e o controle de tema; o conteúdo principal usa largura máxima centralizada e espaçamento responsivo. Um link "Pular para o conteúdo" e marcos semânticos (`aside`, `nav`, `header`, `main`) garantem navegação por teclado e leitor de tela.

**Tokens visuais.** A cor de marca é a escala azul do TailAdmin centrada em `brand-500` (`#465FFF`), usada em ações primárias, item ativo, anéis de foco e progresso. Superfícies e textos usam a escala `gray` do Tailwind: no claro, fundo `gray-50`, cards brancos com borda `gray-200` e sombra sutil; no escuro, fundo `gray-900`, cards `gray-800`/`white/3` com borda `gray-800` e textos `gray-100`/`white/90`, com textos secundários em `gray-500` (claro) e `gray-400` (escuro). Cores semânticas (sucesso, atenção, erro, informação) seguem os tons do TailAdmin e nunca são o único indicador de estado: sempre vêm acompanhadas de texto e/ou ícone. Cards usam `rounded-2xl`, campos e abas `rounded-lg`, botões `rounded-[10px]`. A tipografia é a Outfit do TailAdmin, empacotada localmente via `@fontsource` (self-hosted, sem CDN, com fallback `system-ui`); contadores e totais usam `tabular-nums`.

**Componentes por área.**
- **Planejamento**: abas no estilo pílula do TailAdmin ("Disciplinas", "Grade semanal", "Metas"); formulários com rótulo acima, mensagem de erro em pt-BR junto ao campo (`aria-invalid`, `aria-describedby`) e botões primário/secundário; switch para habilitar subtópicos; grade semanal inspirada na visão de semana do calendário (7 colunas no desktop, lista por dia no celular); listas em cards/tabela com ações de editar e remover. A aba Metas permite criar várias metas por disciplina: seleção da disciplina, escolha do escopo ("Disciplina inteira" ou seleção múltipla de subtópicos existentes), carga horária opcional e prazo opcional. Cada meta é exibida em card com nome da disciplina, rótulo do escopo ("Disciplina inteira" ou nomes dos subtópicos), barra de progresso (quando há carga horária), badge de estado ("Atingida", "Em andamento", "No prazo", "Prazo vencido") e ações de editar/remover. Estados vazios com chamada para ação.
- **Estudar**: card de preparação com seletor de modo em abas/segmentos ("Escolher disciplinas" e "Dia da grade"). No modo manual, lista de disciplinas cadastradas com seleção múltipla (checkbox), controles para reordenar as selecionadas, campo opcional de subtópico por disciplina selecionada que possua subtópicos, escolha da organização dos blocos ("Alternar entre disciplinas" / "Uma disciplina por vez") e campos de foco, intervalo e pausas. No modo Dia da grade, seletor de dia da semana (0-6) e prévia dos blocos carregados (horário, duração, disciplina e subtópico), campo de intervalo e quantidade de pausas calculada; estado vazio com link para Planejamento quando o dia não tem entradas. O card do timer exibe a disciplina e o subtópico do bloco em foco (ou do próximo bloco durante o intervalo), badge de fase ("Foco"/"Intervalo"), contagem regressiva grande em `tabular-nums`, barra de progresso da fase e indicador "Bloco X de Y"; botão primário de iniciar, botão de pausa de emergência com destaque de atenção que alterna para "Retomar", botão de encerramento e estado congelado realçado com alerta. Transições de fase e bloqueio de áudio comunicados também por alerta/notificação visual com `aria-live`.
- **Registros**: cards de resumo (total geral do dia e totais por disciplina), seletor de data no cabeçalho da seção, tabela de histórico de blocos de foco no desktop (cards empilhados no celular) com disciplina, subtópico quando houver, data/hora, tempo líquido e badges de status ("Concluída" em sucesso, "Interrompida" em atenção); múltiplos blocos da mesma sessão aparecem como registros individuais. Estado vazio para dia sem estudo.
- **Feedback transversal**: alertas inline para banco local SQLite corrompido/incompatível, limite de armazenamento do navegador e áudio bloqueado; notificações temporárias para confirmar salvamentos; modais acessíveis de confirmação e de sucesso para todas as remoções; estados vazios ilustrados com SVG embutido.

**Responsividade e acessibilidade.** Abordagem mobile-first: uma coluna no celular e duas colunas no desktop quando fizer sentido (ex.: timer ao lado do resumo da sessão; cards de resumo em grade). Tabelas roláveis horizontalmente ou convertidas em cards no celular e alvos de toque com pelo menos 44px. Anéis de foco visíveis na cor de marca, contraste AA nos dois temas, `aria-current` no item ativo, `aria-live="polite"` apenas para transições de fase e avisos (nunca a cada segundo do timer), modais baseados em `<dialog>` nativo e respeito a `prefers-reduced-motion`.

### 7. Fluxo de remoção com confirmação e modal de sucesso
Toda remoção de disciplina, subtópico, entrada da grade ou meta passa por dois modais sequenciais baseados em `<dialog>` nativo:
1. **Confirmação**: aberto ao acionar "Remover", identifica o item e resume as consequências (ex.: registros históricos preservados, metas em cascata). Contém "Cancelar" (fecha sem alterar nada) e "Remover" (confirma). Esc e o botão de fechar equivalem a cancelar. O foco fica contido no diálogo e retorna ao acionador ao cancelar.
2. **Sucesso**: aberto imediatamente após a remoção ser efetivada, com título e mensagem contextualizada de satisfação em pt-BR (ex.: "Tudo certo! Disciplina removida com sucesso.") e botão "Entendi"/"Fechar". Ao fechar, o foco retorna a um ponto seguro da lista. O sucesso substitui os alertas inline de remoção.

Remoções em cascata disparadas por uma única ação confirmada (subtópicos, entradas da grade e metas de uma disciplina; ajuste/remoção de metas ao excluir um subtópico) não abrem confirmações ou sucessos adicionais: há apenas um par de modais para a ação do usuário. Os diálogos usam `aria-labelledby`/`aria-describedby`, foco inicial no botão seguro (Cancelar na confirmação; Fechar no sucesso) e nunca removem o item antes da confirmação.

### 8. Tema claro e escuro
O app oferece alternância explícita entre tema claro e escuro por um botão no cabeçalho, visível em todas as seções e tamanhos de tela, com ícone SVG de sol/lua embutido e rótulo acessível em pt-BR ("Ativar modo escuro" / "Ativar modo claro"). O tema se aplica a toda a interface — shell, cards, formulários, tabelas, badges, alertas, modais, estados vazios e barras de progresso — sem recarregar a página nem interromper uma sessão ativa.

A estratégia é a do TailAdmin no Tailwind v4: variante `dark` baseada em classe (`@custom-variant dark (&:where(.dark, .dark *));`), com a classe `dark` aplicada em `<html>` e `color-scheme` ajustado para que controles nativos, seletores de data e barras de rolagem acompanhem o tema. Todos os componentes consomem tokens semânticos com variantes `dark:`; nenhum componente fixa cor fora dos tokens.

Na primeira visita, sem preferência salva, o tema inicial segue `prefers-color-scheme` do sistema (e acompanha mudanças do sistema enquanto o usuário não escolher manualmente). Ao alternar, a escolha vira preferência explícita e é gravada em `cronograma:tema`; se o armazenamento local do navegador estiver indisponível, o tema continua funcionando em memória com o padrão do sistema. Para evitar piscar o tema errado ao carregar, um pequeno script inline no `<head>` do `index.html` lê a preferência e aplica `dark` em `<html>` antes da primeira pintura; o estado do React apenas mantém o controle sincronizado. A preferência de tema não entra no `AppState` nem é enviada a lugar algum.

### 9. Container e execução
`Dockerfile` multi-stage:
1. Build em `node:22-alpine`, com `npm ci` e `npm run build`.
2. Runtime em `nginx:1.27-alpine` (ou `nginx:alpine`), servindo os ativos gerados, com fallback de SPA para `index.html` e cache para ativos com hash.

`docker-compose.yml` define um único serviço `app`, com `build: .`, mapeamento `8080:80` e sem volumes de dados. Nenhum banco ou backend é iniciado. Um `.dockerignore` exclui `node_modules`, `dist`, `.git` e artefatos desnecessários do contexto de build. A primeira execução de `docker compose up` constrói a imagem; após alterações de código, `docker compose up --build` reconstrói. Os dados continuam exclusivamente no armazenamento local do navegador (SQLite WASM) e sobrevivem à recriação do container no mesmo perfil.

## Risks / Trade-offs

- **Limite e perda do armazenamento do navegador** (cota, limpeza pelo usuário, modo privado): registros são compactos e o schema é versionado; os dados ficam restritos ao navegador por decisão de escopo, sem exportação. Limitação comunicada na interface. → mitigação aceita para uso pessoal local.
- **Suporte/indisponibilidade do SQLite WASM/OPFS**: alguns contextos podem não expor OPFS ou bloquear o worker/WASM. → usar build WASM local empacotada no app, detectar capacidade e aplicar fallback de persistência compatível no navegador; se a persistência não estiver disponível, avisar em pt-BR.
- **Muitos registros por sessão**: sessões longas ou com muitos blocos geram um registro por bloco e podem aumentar o volume no armazenamento do navegador e o histórico. → registros são pequenos (segundos e snapshots de nomes) e a cota é monitorada com aviso; múltiplas linhas por sessão são o custo necessário para totais corretos por disciplina/subtópico.
- **Duplicação de registros na recuperação/finalização**: transições e recarregamentos poderiam tentar gravar o mesmo bloco duas vezes. → cada registro é identificado por `(sessionId, blockIndex)` e a criação é idempotente.
- **Corrupção ou versão incompatível do banco local**: migração pode falhar ou o banco pode ficar ilegível. → backup dos dados brutos recuperáveis antes de descartar, estado vazio seguro e aviso em pt-BR (sem sobrescrever o backup).
- **Bloqueio de áudio automático**: navegadores podem impedir som sem gesto do usuário. → o áudio é desbloqueado no clique de início e há feedback visual como fallback.
- **Suspensão de abas em segundo plano**: alarmes podem atrasar enquanto a aba estiver suspensa. → o motor recalcula por timestamp ao retomar e toca um único alarme; a limitação é inerente à web sem notificações de sistema.
- **Recarregar/fechar a aba no meio da sessão**: o snapshot é de melhor esforço e pode perder os últimos segundos em fechamentos abruptos. → snapshot em transições e `pagehide`; a sessão vira interrompida no próximo carregamento, preservando blocos concluídos e o foco parcial.
- **Alteração manual do relógio do dispositivo**: o timer usa `Date.now()`, então mudanças de horário podem afetar a contagem. → risco raro e aceito; `localDate` é fixado no início da sessão.
- **Conflito na porta 8080**: outro serviço pode ocupar a porta. → o mapeamento no `docker-compose.yml` pode ser alterado pelo usuário; o padrão permanece 8080.
- **Muitos blocos para poucas pausas no modo manual**: `N` pausas geram `N + 1` blocos; se o usuário escolher mais disciplinas do que blocos, algumas ficariam de fora. → validação explícita em pt-BR impede o início e orienta aumentar pausas ou remover disciplinas.
- **Preset compartilhado em sessão manual multi-disciplina**: disciplinas participantes têm presets diferentes, mas a sessão usa uma única configuração de foco/intervalo/pausas. → o formulário carrega o preset da primeira disciplina selecionada, permite ajuste e grava o valor confirmado em todas as participantes; no modo Dia da grade os presets não são alterados.
- **Divisão dos blocos no modo "uma disciplina por vez"**: distribuir blocos manualmente poderia gerar resultados ambíguos. → regra determinística: grupos contíguos na ordem escolhida, divisão inteira com resto distribuído às primeiras disciplinas; exibição da ordem resultante antes de iniciar.
- **Escopo de meta após remoção de subtópico**: uma meta pode referenciar um subtópico que deixou de existir. → o subtópico é retirado do escopo; a meta é removida apenas se era uma meta de subtópicos e ficou sem nenhum; metas de disciplina inteira permanecem.
- **Progresso de meta por subtópico ignora registros sem subtópico**: o usuário pode esperar que horas da disciplina inteira contem para uma meta de subtópico. → o card exibe o escopo explícito ("Disciplina inteira" ou nomes dos subtópicos) e o cálculo segue apenas os registros do escopo.
- **Duas etapas obrigatórias em toda remoção**: aumenta cliques, mas é requisito explícito de segurança e feedback. → os modais são leves, acessíveis, com foco seguro e mensagens contextuais; cascatas não multiplicam modais.
- **Disciplina removida com histórico**: registros e totais históricos permanecem, usando os nomes gravados nos snapshots. → evita perda de dados e mantém os totais gerais corretos.
- **Flash de tema e divergência com o sistema**: aplicar o tema só depois da montagem do React faria a página piscar no tema errado. → script inline no `<head>` aplica a classe antes da primeira pintura e, sem preferência salva, o app segue `prefers-color-scheme`; a preferência fica em chave própria, isolada do banco de domínio.
- **Contraste de estados no modo escuro**: badges, alertas, foco do timer e erros de formulário podem perder legibilidade no fundo escuro. → tokens semânticos com pares claro/escuro, estado nunca indicado só por cor e verificação de contraste AA nos dois temas no roteiro de aceitação.
- **TailAdmin como dependência acidental**: carregar CDN, fonte remota ou script do template quebraria o funcionamento offline e a spec de ausência de serviços externos. → o TailAdmin é só referência de design; tokens e componentes são próprios, compilados no bundle, e o app não faz requisições externas.

## Migration Plan

A versão 1 já persiste os dados no armazenamento local do navegador (`localStorage`, chave `cronograma:estado`) com `schemaVersion: 1` e o tema em chave própria (`cronograma:tema`). A versão 2 sobe `SCHEMA_VERSION` para `2`, passa a persistir o estado em SQLite no navegador (WASM) e migra automaticamente na primeira carga:
- Disciplinas, subtópicos, entradas da grade e presets são preservados sem alteração.
- Metas da versão 1, que não possuem `subtopicIds`, passam a ser metas de **disciplina inteira**, mantendo `id`, `disciplineId`, `targetMinutes` e `deadline`.
- Registros históricos são preservados como estão (sem `sessionId`/`blockIndex`); continuam somando nos totais por disciplina/dia e no progresso das metas conforme o subtópico gravado no próprio registro.
- Um snapshot de sessão ativa da versão 1, ao ser recuperado, é finalizado como sessão interrompida com o foco acumulado e os dados de disciplina/subtópico do snapshot, sem perda do evento.
- O estado migrado é gravado em transação no banco SQLite com `schemaVersion: 2`, preservando o JSON v1 bruto em backup no armazenamento do navegador. JSON corrompido, banco ilegível ou versão desconhecida mantêm o backup do conteúdo bruto e o aviso em pt-BR.

Rollback: executar `docker compose down`, retornar o código à versão anterior e executar `docker compose up --build`. O banco SQLite v2 permanece intacto no navegador e a versão anterior pode voltar a ler o backup v1 se ele estiver disponível; para rollback completo dos dados, deve-se restaurar o backup gerado ou manter uma cópia do estado v1 antes da migração. A preferência de tema usa chave própria sem versionamento e não é afetada. Testes: `npm test` para lógica/componentes (incluindo migração v1→v2, SQLite WASM, distribuição de blocos, registros por bloco, metas por escopo e modais), `npm run build` e verificação de fumaça do container em `http://localhost:8080`, além de aceitação em Chrome cobrindo os novos fluxos e a persistência após `docker compose down`/`up`.
