# Design

## Context

O workspace contém apenas a estrutura OpenSpec: não há código de aplicação, gerenciador de pacotes, testes ou build. Esta mudança inicia o app do zero. As restrições que moldam a solução vêm do `proposal.md` e das specs: interface em pt-BR, uso local sem conta ou backend, dados persistidos apenas no navegador, timer configurável com alarme e pausa de emergência, e execução por `docker compose up` servindo o app em `http://localhost:8080`.

## Goals / Non-Goals

**Goals:**
- Aplicação web de página única, construída como ativos estáticos e servida por um container, sem lógica de servidor em tempo de execução.
- Motor de timer e cálculos de horas líquidas determinísticos e testáveis separadamente da interface.
- Persistência local versionada, resistente a recarregamentos e sem envio de dados para fora do navegador.
- Interface responsiva em pt-BR, utilizável em desktop e celular.

**Non-Goals:**
- Contas, autenticação, multiusuário, sincronização, nuvem ou banco de dados no servidor.
- Metas com janela semanal/periódica ou reset automático; o progresso usa o total acumulado da disciplina.
- Exportação/importação de dados, compartilhamento, aplicativos nativos e notificações fora da página aberta.
- Edição ou exclusão de registros históricos de sessões.

## Decisions

### 1. Stack: React + TypeScript + Vite, com build estático
SPA em React com TypeScript, empacotada pelo Vite e servida como arquivos estáticos. TypeScript dá segurança ao modelo de domínio (timer, segundos, presets) e o Vite mantém o build simples e rápido. Alternativas descartadas: JavaScript puro (mais estado manual e propenso a erro), Next.js (SSR/backend desnecessários para um app local), frameworks com runtime de servidor (contrariam a restrição de app estático local).

A navegação usa estado interno (abas), sem rotas de servidor. Testes de lógica com Vitest e testes de componentes/fluxos críticos com React Testing Library.

### 2. Modelo de dados e persistência local
Entidades principais, todas com IDs gerados localmente:
- `Discipline`: `id`, `name`, `subtopicsEnabled`, `subtopics[]`, `timerPreset`, `createdAt`, `updatedAt`.
- `ScheduleEntry`: `id`, `dayOfWeek` (0-6), `startMinutes`, `endMinutes`, `disciplineId`, `subtopicId?`.
- `Goal`: uma por disciplina, com `disciplineId`, `targetMinutes?` e `deadline?` (`YYYY-MM-DD`).
- `SessionRecord`: `id`, `disciplineId`, `disciplineName`, `subtopicId?`, `subtopicName?`, `localDate` (`YYYY-MM-DD`), `startedAt`, `endedAt`, `focusSeconds`, `status` (`concluida` | `interrompida`).
- `TimerPreset`: `focusMinutes`, `breakMinutes`, `pauses`.
- `AppState`: `schemaVersion`, disciplinas, grade, metas, registros e um eventual snapshot de sessão ativa.

Persistência em `localStorage`, em uma única chave namespaced com JSON versionado. Escolha por simplicidade, sincronismo e volume pequeno (texto e segundos); IndexedDB seria complexidade desnecessária para o MVP. O estado é carregado na inicialização, validado/migrado por `schemaVersion` e salvo a cada alteração. Se o JSON estiver corrompido, os dados brutos são preservados em uma chave de backup e o app inicia vazio com aviso em pt-BR, evitando sobrescrever dados irrecuperáveis.

Os registros guardam snapshots de `disciplineName` e `subtopicName`, de modo que remover ou renomear disciplinas não altere o histórico. A data local (`localDate`) é gravada no início da sessão, garantindo que sessões que atravessam a meia-noite continuem atribuídas ao dia de início e não mudem com fuso horário posterior.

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

### 6. Estrutura de interface
Três áreas principais, em abas:
- **Planejamento**: disciplinas e subtópicos, grade semanal e metas com progresso.
- **Estudar**: seleção de disciplina/subtópico, edição do preset, início, timer em execução, pausa de emergência e encerramento.
- **Registros**: total geral do dia (com seletor de data, padrão hoje), totais por disciplina e histórico de sessões.

A interface é responsiva (uma coluna no celular, duas no desktop quando fizer sentido), sem fontes, ícones ou CDNs externos: usa font stack do sistema e ícones SVG embutidos, garantindo funcionamento sem rede após o carregamento e mantendo todos os textos em pt-BR. Validações exibem mensagens em pt-BR junto ao campo ou à ação afetada.

### 7. Container e execução
`Dockerfile` multi-stage:
1. Build em `node:22-alpine`, com `npm ci` e `npm run build`.
2. Runtime em `nginx:alpine`, servindo os ativos gerados, com fallback de SPA para `index.html` e cache para ativos com hash.

`docker-compose.yml` define um único serviço `app`, com `build: .`, mapeamento `8080:80` e sem volumes de dados. Nenhum banco ou backend é iniciado. Um `.dockerignore` exclui `node_modules`, `dist`, `.git` e artefatos desnecessários do contexto de build. A primeira execução de `docker compose up` constrói a imagem; após alterações de código, `docker compose up --build` reconstrói.

## Risks / Trade-offs

- **Limite e perda do `localStorage`** (quota ~5 MB, limpeza pelo usuário, modo privado): registros são compactos e versionados; os dados ficam restritos ao navegador por decisão de escopo, sem exportação. Limitação comunicada na interface. → mitigação aceita para uso pessoal local.
- **Bloqueio de áudio automático**: navegadores podem impedir som sem gesto do usuário. → o áudio é desbloqueado no clique de início e há feedback visual como fallback.
- **Suspensão de abas em segundo plano**: alarmes podem atrasar enquanto a aba estiver suspensa. → o motor recalcula por timestamp ao retomar e toca um único alarme; a limitação é inerente à web sem notificações de sistema.
- **Recarregar/fechar a aba no meio da sessão**: o snapshot é de melhor esforço e pode perder os últimos segundos em fechamentos abruptos. → snapshot em transições e `pagehide`; a sessão vira interrompida no próximo carregamento, preservando o restante.
- **Alteração manual do relógio do dispositivo**: o timer usa `Date.now()`, então mudanças de horário podem afetar a contagem. → risco raro e aceito; `localDate` é fixado no início da sessão.
- **Conflito na porta 8080**: outro serviço pode ocupar a porta. → o mapeamento no `docker-compose.yml` pode ser alterado pelo usuário; o padrão permanece 8080.
- **Metas apenas acumuladas**: não há reset semanal nem período de vigência; o progresso considera todo o histórico da disciplina. → decisão explícita do MVP; uma mudança futura pode introduzir metas periódicas.
- **Uma meta por disciplina**: simplifica o modelo e a interface; múltiplas metas simultâneas ficam para evolução futura.
- **Disciplina removida com histórico**: registros e totais históricos permanecem, usando os nomes gravados nos snapshots. → evita perda de dados e mantém os totais gerais corretos.

## Migration Plan

Projeto greenfield: não há dados ou código a migrar. A entrega consiste em construir a imagem e iniciar com `docker compose up`. Atualizações futuras usam `schemaVersion` no JSON local e uma função de migração; versões não reconhecidas preservam o JSON bruto em backup e avisam o usuário. Rollback: `docker compose down`, retornar o código à versão anterior e executar `docker compose up --build`; os dados continuam no navegador e só são afetados se o esquema local mudar. Testes: `npm test` para lógica/componentes, `npm run build` para o build e uma verificação de fumaça do container em `http://localhost:8080`.
