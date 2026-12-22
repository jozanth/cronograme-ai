# Design

## Context

O workspace contém apenas a estrutura OpenSpec: não há código de aplicação, gerenciador de pacotes, testes ou build. Esta mudança inicia o app do zero. As restrições que moldam a solução vêm do `proposal.md` e das specs: interface em pt-BR, uso local sem conta ou backend, dados persistidos apenas no navegador, timer configurável com alarme e pausa de emergência, e execução por `docker compose up` servindo o app em `http://localhost:8080`. O visual e a composição dos componentes seguem o design system do TailAdmin (https://tailadmin.com/components), reproduzido localmente sem dependência de CDN ou de serviços externos.

## Goals / Non-Goals

**Goals:**
- Aplicação web de página única, construída como ativos estáticos e servida por um container, sem lógica de servidor em tempo de execução.
- Motor de timer e cálculos de horas líquidas determinísticos e testáveis separadamente da interface.
- Persistência local versionada em SQLite no navegador (WASM), resistente a recarregamentos e sem envio de dados para fora do navegador.
- Interface responsiva em pt-BR baseada nos componentes do TailAdmin, com alternância entre modo claro e escuro persistida no navegador.

**Non-Goals:**
- Contas, autenticação, multiusuário, sincronização, nuvem ou banco de dados no servidor.
- Metas com janela semanal/periódica ou reset automático; o progresso usa o total acumulado da disciplina.
- Exportação/importação de dados, compartilhamento, aplicativos nativos e notificações fora da página aberta.
- Edição ou exclusão de registros históricos de sessões.
- Temas personalizáveis além de claro e escuro, ou paletas de cores escolhidas pelo usuário.

## Decisions

### 1. Stack: React + TypeScript + Vite + Tailwind CSS, com build estático
SPA em React com TypeScript, empacotada pelo Vite e servida como arquivos estáticos. TypeScript dá segurança ao modelo de domínio (timer, segundos, presets) e o Vite mantém o build simples e rápido. O estilo usa Tailwind CSS v4 (via `@tailwindcss/vite`), mesma base do TailAdmin: os tokens de tema ficam em CSS (`@theme`) e o build gera apenas CSS estático, sem runtime de estilo. Alternativas descartadas: JavaScript puro (mais estado manual e propenso a erro), Next.js (SSR/backend desnecessários para um app local), frameworks com runtime de servidor (contrariam a restrição de app estático local) e bibliotecas de componentes prontas como MUI ou Ant Design (peso e identidade visual distantes da referência TailAdmin).

A navegação usa estado interno (seções da barra lateral), sem rotas de servidor. Testes de lógica com Vitest e testes de componentes/fluxos críticos com React Testing Library.

### 2. Modelo de dados e persistência local (SQLite no navegador)
Entidades principais, todas com IDs gerados localmente:
- `Discipline`: `id`, `name`, `subtopicsEnabled`, `subtopics[]`, `timerPreset`, `createdAt`, `updatedAt`.
- `ScheduleEntry`: `id`, `dayOfWeek` (0-6), `startMinutes`, `endMinutes`, `disciplineId`, `subtopicId?`.
- `Goal`: uma por disciplina, com `disciplineId`, `targetMinutes?` e `deadline?` (`YYYY-MM-DD`).
- `SessionRecord`: `id`, `disciplineId`, `disciplineName`, `subtopicId?`, `subtopicName?`, `localDate` (`YYYY-MM-DD`), `startedAt`, `endedAt`, `focusSeconds`, `status` (`concluida` | `interrompida`).
- `TimerPreset`: `focusMinutes`, `breakMinutes`, `pauses`.
- `AppState`: `schemaVersion`, disciplinas, grade, metas, registros e um eventual snapshot de sessão ativa.

Persistência em **SQLite executado no navegador via WASM** (`@sqlite.org/sqlite-wasm`), com o banco salvo no armazenamento local do navegador (OPFS quando disponível, com fallback compatível). Não há backend nem banco no servidor: o app carrega o módulo WASM como ativo local do próprio bundle (sem CDN/serviço externo) e opera offline após o carregamento. O schema é versionado (`schemaVersion`) e evoluído por migrações determinísticas; na inicialização o app aplica apenas as migrações pendentes e carrega o estado.

A camada de acesso a dados (inicialização, migrações, leitura/gravação e transações) fica isolada em um módulo de repositório, e o estado da UI é derivado dele. Cada mutação relevante é persistida de forma transacional; se a inicialização/migração falhar por corrupção ou versão incompatível, os dados brutos recuperáveis são preservados em backup no armazenamento do navegador e o app inicia vazio com aviso em pt-BR, sem sobrescrever dados irrecuperáveis. Limites de cota do armazenamento do navegador são tratados com mensagem em pt-BR.

Os registros guardam snapshots de `disciplineName` e `subtopicName`, de modo que remover ou renomear disciplinas não altere o histórico. A data local (`localDate`) é gravada no início da sessão, garantindo que sessões que atravessam a meia-noite continuem atribuídas ao dia de início e não mudem com fuso horário posterior.

A preferência de tema não faz parte do `AppState`: fica em chave própria (`cronograma:tema`, valores `claro` | `escuro`), fora do banco de domínio, para não se perder em backup/migração do estado nem interferir nos dados do app.

### 3. Motor do timer baseado em timestamps
O timer não conta ticks de `setInterval`. Cada fase guarda seu instante de início e duração; o tempo restante é derivado de `Date.now()` a cada atualização de tela (intervalo de ~250 ms apenas para renderização). Isso evita deriva e permite recuperar o estado correto quando a aba fica em segundo plano.

A sequência de fases é gerada a partir da quantidade de pausas: `foco`, `intervalo`, `foco`, ..., `foco`, totalizando `N` intervalos e `N + 1` focos. Ao detectar que uma fase venceu, o motor avança quantas fases forem necessárias, contabilizando apenas o tempo real de foco e finalizando automaticamente após o último foco. Ao retornar de uma suspensão longa da aba, o estado é recalculado e um único alarme toca, em vez de uma sequência de alarmes atrasados.

O preset da disciplina é atualizado com os valores validados no momento em que a sessão é iniciada. A pausa de emergência grava o instante de congelamento e, ao retomar, desloca o início da fase pelo tempo congelado, de modo que esse período não entre no foco líquido. O encerramento manual finaliza a sessão como interrompida e contabiliza o foco parcial já decorrido.

O alarme usa a Web Audio API para gerar um bipe sem depender de arquivo externo. O contexto de áudio é desbloqueado no clique de início (gesto do usuário exigido pelos navegadores). Se o áudio for bloqueado, a interface fornece feedback visual da transição, e a limitação é registrada como risco.

### 4. Sessão ativa e recuperação após recarregar
O snapshot da sessão ativa é salvo nas transições (início, troca de fase, pausa, retomada) e em `pagehide`/`visibilitychange`, com o instante do último heartbeat. Ao carregar o app, um snapshot ainda marcado como ativo é finalizado como sessão interrompida, usando o foco acumulado até o último instante salvo. Essa é uma recuperação de melhor esforço: fechamentos abruptos do navegador podem perder os últimos segundos, mas não corrompem os registros anteriores.

### 5. Cálculos de horas líquidas, metas e exibição
Todos os tempos são armazenados em segundos inteiros e comparados sem arredondamento. As horas líquidas por disciplina somam `focusSeconds` de todos os registros agrupados por `disciplineId`; se a disciplina foi removida, o nome do snapshot é usado na exibição. O total geral do dia soma os registros cujo `localDate` coincide, incluindo sessões interrompidas e disciplinas removidas.

A formatação para o usuário é `Xh YYmin` (segundos não exibidos), mantendo os valores internos exatos. O progresso da meta compara o total acumulado de segundos da disciplina com `targetMinutes * 60`; a meta é atingida quando o total é maior ou igual ao alvo, e o prazo é comparado com a data local atual. A meta tem uma única carga horária e um prazo opcional, com ao menos um dos dois preenchido.

Os totais são derivados do estado (seletores memoizados) e recalculados a cada novo registro, sem depender de recarregar a página.

### 6. Estrutura de interface e design system baseado no TailAdmin
A referência de design é a biblioteca de componentes do TailAdmin (https://tailadmin.com/components), usada como guia de linguagem visual e de composição: shell de painel com barra lateral, cabeçalho fixo e área de conteúdo; cards; formulários; tabelas; badges; alertas; modais; abas; barras de progresso; notificações; estados vazios; e grade semanal inspirada na visão de semana do calendário. O TailAdmin é apenas referência: nenhum script, fonte ou CSS do site é carregado, e seus padrões são reimplementados como componentes React próprios com Tailwind, garantindo funcionamento offline e cumprindo a spec de ausência de serviços externos.

**Shell e navegação.** As três áreas — **Planejamento**, **Estudar** e **Registros** — ficam na barra lateral com ícones SVG embutidos e item ativo destacado em `brand-500`. Em telas `lg` (≥1024px) a barra é fixa à esquerda (~272px); em telas menores ela vira gaveta off-canvas aberta por um botão hambúrguer no cabeçalho, com fundo escurecido, fechando ao clicar fora, pressionar Esc ou escolher uma seção. O cabeçalho é fixo no topo com o título da seção e o controle de tema; o conteúdo principal usa largura máxima centralizada e espaçamento responsivo. Um link "Pular para o conteúdo" e marcos semânticos (`aside`, `nav`, `header`, `main`) garantem navegação por teclado e leitor de tela.

**Tokens visuais.** A cor de marca é a escala azul do TailAdmin centrada em `brand-500` (`#465FFF`), usada em ações primárias, item ativo, anéis de foco e progresso. Superfícies e textos usam a escala `gray` do Tailwind: no claro, fundo `gray-50`, cards brancos com borda `gray-200` e sombra sutil; no escuro, fundo `gray-900`, cards `gray-800`/`white/3` com borda `gray-800` e textos `gray-100`/`white/90`, com textos secundários em `gray-500` (claro) e `gray-400` (escuro). Cores semânticas (sucesso, atenção, erro, informação) seguem os tons do TailAdmin e nunca são o único indicador de estado: sempre vêm acompanhadas de texto e/ou ícone. Cards usam `rounded-2xl`, campos e abas `rounded-lg`, botões `rounded-[10px]`. A tipografia é a Outfit do TailAdmin, empacotada localmente via `@fontsource` (self-hosted, sem CDN, com fallback `system-ui`); contadores e totais usam `tabular-nums`.

**Componentes por área.**
- **Planejamento**: abas no estilo pílula do TailAdmin ("Disciplinas", "Grade semanal", "Metas"); formulários com rótulo acima, mensagem de erro em pt-BR junto ao campo (`aria-invalid`, `aria-describedby`) e botões primário/secundário; switch para habilitar subtópicos; grade semanal inspirada na visão de semana do calendário (7 colunas no desktop, lista por dia no celular); listas em cards/tabela com ações de editar e remover; metas em cards com barra de progresso e badge de estado ("Atingida", "Prazo vencido"); estados vazios com chamada para ação; confirmação de remoção em modal.
- **Estudar**: card de preparação com seleção de disciplina, subtópico (quando houver) e preset validado; card do timer com contagem regressiva grande em `tabular-nums`, badge de fase ("Foco"/"Intervalo"), barra de progresso do bloco e indicador "Bloco X de Y"; botão primário de iniciar, botão de pausa de emergência com destaque de atenção que alterna para "Retomar" e botão de encerramento; estado congelado realçado com alerta; transições de fase e bloqueio de áudio comunicados também por alerta/notificação visual com `aria-live`.
- **Registros**: cards de resumo (total geral do dia e totais por disciplina), seletor de data no cabeçalho da seção, tabela de histórico de sessões no desktop (cards empilhados no celular) com badges de status ("Concluída" em sucesso, "Interrompida" em atenção); estado vazio para dia sem estudo.
- **Feedback transversal**: alertas inline para banco local corrompido/incompatível, limite de armazenamento do navegador e áudio bloqueado; notificações temporárias para confirmar salvamentos; modais de confirmação para remoções; estados vazios ilustrados com SVG embutido.

**Responsividade e acessibilidade.** Abordagem mobile-first: uma coluna no celular e duas colunas no desktop quando fizer sentido (ex.: timer ao lado do resumo da sessão; cards de resumo em grade). Tabelas roláveis horizontalmente ou convertidas em cards no celular e alvos de toque com pelo menos 44px. Anéis de foco visíveis na cor de marca, contraste AA nos dois temas, `aria-current` no item ativo, `aria-live="polite"` apenas para transições de fase e avisos (nunca a cada segundo do timer), modais baseados em `<dialog>` nativo e respeito a `prefers-reduced-motion`.

### 7. Tema claro e escuro
O app oferece alternância explícita entre tema claro e escuro por um botão no cabeçalho, visível em todas as seções e tamanhos de tela, com ícone SVG de sol/lua embutido e rótulo acessível em pt-BR ("Ativar modo escuro" / "Ativar modo claro"). O tema se aplica a toda a interface — shell, cards, formulários, tabelas, badges, alertas, modais, estados vazios e barras de progresso — sem recarregar a página nem interromper uma sessão ativa.

A estratégia é a do TailAdmin no Tailwind v4: variante `dark` baseada em classe (`@custom-variant dark (&:where(.dark, .dark *));`), com a classe `dark` aplicada em `<html>` e `color-scheme` ajustado para que controles nativos, seletores de data e barras de rolagem acompanhem o tema. Todos os componentes consomem tokens semânticos com variantes `dark:`; nenhum componente fixa cor fora dos tokens.

Na primeira visita, sem preferência salva, o tema inicial segue `prefers-color-scheme` do sistema (e acompanha mudanças do sistema enquanto o usuário não escolher manualmente). Ao alternar, a escolha vira preferência explícita e é gravada em `cronograma:tema`; se o armazenamento local do navegador estiver indisponível, o tema continua funcionando em memória com o padrão do sistema. Para evitar piscar o tema errado ao carregar, um pequeno script inline no `<head>` do `index.html` lê a preferência e aplica `dark` em `<html>` antes da primeira pintura; o estado do React apenas mantém o controle sincronizado. A preferência de tema não entra no `AppState` nem é enviada a lugar algum.

### 8. Container e execução
`Dockerfile` multi-stage:
1. Build em `node:22-alpine`, com `npm ci` e `npm run build`.
2. Runtime em `nginx:alpine`, servindo os ativos gerados, com fallback de SPA para `index.html` e cache para ativos com hash.

`docker-compose.yml` define um único serviço `app`, com `build: .`, mapeamento `8080:80` e sem volumes de dados. Nenhum banco ou backend é iniciado. Um `.dockerignore` exclui `node_modules`, `dist`, `.git` e artefatos desnecessários do contexto de build. A primeira execução de `docker compose up` constrói a imagem; após alterações de código, `docker compose up --build` reconstrói.

## Risks / Trade-offs

- **Limite e perda do armazenamento do navegador** (cota, limpeza pelo usuário, modo privado): registros são compactos e o schema é versionado; os dados ficam restritos ao navegador por decisão de escopo, sem exportação. Limitação comunicada na interface. → mitigação aceita para uso pessoal local.
- **Suporte/indisponibilidade do SQLite WASM/OPFS**: alguns contextos podem não expor OPFS ou bloquear o worker/WASM. → usar build WASM local empacotada no app, detectar capacidade e aplicar fallback de persistência compatível no navegador; se a persistência não estiver disponível, avisar em pt-BR.
- **Corrupção ou versão incompatível do banco local**: migração pode falhar ou o DB pode ficar ilegível. → backup dos dados brutos recuperáveis antes de descartar, estado vazio seguro e aviso em pt-BR (sem sobrescrever o backup).
- **Bloqueio de áudio automático**: navegadores podem impedir som sem gesto do usuário. → o áudio é desbloqueado no clique de início e há feedback visual como fallback.
- **Suspensão de abas em segundo plano**: alarmes podem atrasar enquanto a aba estiver suspensa. → o motor recalcula por timestamp ao retomar e toca um único alarme; a limitação é inerente à web sem notificações de sistema.
- **Recarregar/fechar a aba no meio da sessão**: o snapshot é de melhor esforço e pode perder os últimos segundos em fechamentos abruptos. → snapshot em transições e `pagehide`; a sessão vira interrompida no próximo carregamento, preservando o restante.
- **Alteração manual do relógio do dispositivo**: o timer usa `Date.now()`, então mudanças de horário podem afetar a contagem. → risco raro e aceito; `localDate` é fixado no início da sessão.
- **Conflito na porta 8080**: outro serviço pode ocupar a porta. → o mapeamento no `docker-compose.yml` pode ser alterado pelo usuário; o padrão permanece 8080.
- **Metas apenas acumuladas**: não há reset semanal nem período de vigência; o progresso considera todo o histórico da disciplina. → decisão explícita do MVP; uma mudança futura pode introduzir metas periódicas.
- **Uma meta por disciplina**: simplifica o modelo e a interface; múltiplas metas simultâneas ficam para evolução futura.
- **Disciplina removida com histórico**: registros e totais históricos permanecem, usando os nomes gravados nos snapshots. → evita perda de dados e mantém os totais gerais corretos.
- **Flash de tema e divergência com o sistema**: aplicar o tema só depois da montagem do React faria a página piscar no tema errado. → script inline no `<head>` aplica a classe antes da primeira pintura e, sem preferência salva, o app segue `prefers-color-scheme`; a preferência fica em chave própria, isolada do banco de domínio.
- **Contraste de estados no modo escuro**: badges, alertas, foco do timer e erros de formulário podem perder legibilidade no fundo escuro. → tokens semânticos com pares claro/escuro, estado nunca indicado só por cor e verificação de contraste AA nos dois temas no roteiro de aceitação.
- **TailAdmin como dependência acidental**: carregar CDN, fonte remota ou script do template quebraria o funcionamento offline e a spec de ausência de serviços externos. → o TailAdmin é só referência de design; tokens e componentes são próprios, compilados no bundle, e o app não faz requisições externas.

## Migration Plan

Projeto greenfield: não há dados ou código a migrar. A entrega consiste em construir a imagem e iniciar com `docker compose up`. O banco local nasce no `schemaVersion` atual; atualizações futuras evoluem por migrações determinísticas de schema/dados, preservando backup dos dados brutos em caso de versão incompatível ou falha de migração e avisando o usuário em pt-BR. Rollback: `docker compose down`, retornar o código à versão anterior e executar `docker compose up --build`; os dados continuam no navegador e só são afetados se o schema local mudar. A preferência de tema usa chave própria sem versionamento; limpá-la apenas restaura o tema do sistema, sem afetar os dados do app. Testes: `npm test` para lógica/componentes (incluindo migrações/persistência e alternância de tema), `npm run build` para o build e uma verificação de fumaça do container em `http://localhost:8080`.
