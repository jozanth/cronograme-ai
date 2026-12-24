# Cronograma de Estudos

Aplicação web local, em português do Brasil, para organizar estudos: vários
cronogramas independentes, cada um com planejamento semanal de disciplinas,
subtópicos, grade e metas, timer de sessões (manual multi-disciplina ou por dia
da grade) com alarme e registro automático das horas líquidas estudadas em
blocos. Todos os dados ficam salvos apenas no navegador — sem conta, sem
servidor de dados e sem envio de informações a terceiros.

## Desenvolvimento

Requisitos: [Node.js](https://nodejs.org/) 22 ou superior (apenas para
desenvolvimento; para uso diário basta Docker, conforme a seção de execução).

```bash
# Instala as dependências
npm install

# Inicia o servidor de desenvolvimento (http://localhost:5173)
npm run dev

# Roda os testes automatizados
npm test

# Gera o build de produção em dist/
npm run build

# Serve o build de produção localmente (http://localhost:4173)
npm run preview
```

## Execução com Docker

Requisito: Docker com Docker Compose. Não é necessário ter Node.js instalado no host.

```bash
# Constrói a imagem e sobe o app em http://localhost:8080
docker compose up --build

# Em segundo plano
docker compose up -d --build

# Após alterações no código, reconstrua a imagem
docker compose up --build

# Encerra e remove o container
docker compose down
```

O `docker-compose.yml` define um único serviço (`app`) com a porta `8080:80`, sem
volumes e sem backend. O `Dockerfile` é multi-stage: compila os ativos estáticos
com Node.js e serve o resultado com Nginx, incluindo fallback de SPA para
`index.html`. O comando `docker compose config` permite conferir a configuração.

## Painel e múltiplos cronogramas

O app abre no **Painel**, que mostra o total consolidado do dia somando todos os
cronogramas e um card por cronograma com horas de hoje, total acumulado,
progresso das metas com carga horária e as ações **Selecionar**, **Renomear**,
**Excluir** e a estrela de favorito. Também exibe um banner com **Retomar
estudo** quando há sessão ativa, avisos de validação da seleção e o botão **Novo
cronograma**, que abre um diálogo para criar outro cronograma (nome obrigatório e
único, sem diferenciar maiúsculas/minúsculas).

Cada cronograma isola suas próprias disciplinas, subtópicos, grade semanal,
metas e registros de sessão. Ao selecionar um cronograma, o Planejamento abre
nesse contexto e as telas Planejamento, Estudar e Registros passam a exibir o
nome dele no cabeçalho e a operar somente com os dados dele. O Painel mantém a
seleção em memória ao alternar de seção, mas uma recarga sempre volta ao
Painel; sem seleção, o acesso às telas do cronograma orienta escolher ou criar
um cronograma.

No Painel, os cronogramas **favoritos** aparecem sempre primeiro e o estado de
favorito é persistido. Um filtro segmentado alterna entre **Todos** e
**Favoritos** (com estado vazio e ação **Ver todos** quando não há favoritos) e
o seletor **Ordenar por** oferece data de criação (mais recentes ou mais
antigos) e nome em pt-BR (A–Z ou Z–A), sempre aplicando o critério dentro de
cada grupo de favoritos e não favoritos. **Renomear** abre um diálogo com o
nome atual, valida nome vazio e duplicado em pt-BR e preserva todos os dados do
cronograma; **Excluir** pede confirmação explícita em um diálogo com foco inicial
em Cancelar, remove o cronograma e seus dados permanentemente, recalcula o total
consolidado (e limpa a seleção se era o selecionado) e mostra um diálogo de
sucesso contextual com **Entendi**.

Durante uma sessão ativa de um cronograma, a seleção de outro cronograma, a
criação de um novo e também a renomeação e a exclusão de qualquer cronograma
ficam bloqueadas com aviso em pt-BR indicando que é preciso concluir ou encerrar
a sessão ativa primeiro; favoritar continua permitido. A sessão em andamento
permanece vinculada ao cronograma de origem.

### Planejamento, timer e registros

- **Planejamento** — abas de disciplinas (com subtópicos opcionais), grade
  semanal e metas. Uma disciplina pode ter várias metas, cada uma com escopo de
  disciplina inteira ou de um ou mais subtópicos, carga horária e/ou prazo. As
  remoções usam diálogo de confirmação (Cancelar/Remover) seguido de confirmação
  de sucesso; cascatas atualizam metas e grade sem perder registros históricos.
- **Estudar** — modo **Manual** com seleção de uma ou mais disciplinas, ordem
  definível, subtópico opcional por disciplina e organização "Alternar entre
  disciplinas" ou "Uma disciplina por vez"; ou modo **Dia da grade**, que monta
  os blocos do dia escolhido a partir dos horários cadastrados. O timer alterna
  foco e intervalo com alarme sonoro (e aviso visual quando o áudio não está
  disponível), permite pausa de emergência sem contar tempo e encerramento
  manual. Ao concluir ou encerrar, cada bloco iniciado gera um registro no
  cronograma de origem.
- **Registros** — total do dia selecionado, total acumulado do cronograma,
  totais por disciplina (inclusive disciplinas removidas e com zero horas),
  histórico por bloco com snapshots de disciplina/subtópico e estados em pt-BR.
  Cada registro pode ser marcado por checkbox na tabela (desktop) e nos cards
  (mobile), com **Selecionar todos** refletindo o estado indeterminado quando
  parte dos registros está marcada, contador de selecionados e botão **Excluir
  selecionados** desabilitado sem seleção. A exclusão pede confirmação com
  quantidade e tempo líquido total dos registros, informa que totais do dia,
  acumulado, totais por disciplina, progresso das metas e total consolidado do
  painel serão recalculados, e não pode ser desfeita; após confirmar, remove
  apenas os registros selecionados (preservando outros blocos da mesma sessão),
  recalcula e persiste tudo imediatamente, limpa a seleção e exibe um diálogo de
  sucesso contextual com **Entendi**. A seleção também é limpa ao trocar de
  cronograma ou sair da tela; ao excluir todos os registros, o histórico mostra
  o estado vazio e os totais ficam zerados.

## Dados no navegador

Não há banco de dados nem volume do container e nada é enviado a servidores
externos. Os dados ficam persistidos no próprio navegador em um banco **SQLite
WASM** (`@sqlite.org/sqlite-wasm`), gravado no OPFS quando disponível e com
fallback em `localStorage` (`cronograma:sqlite:arquivo`). Por isso, os dados
continuam disponíveis ao executar `docker compose down` e `docker compose up`
novamente no mesmo navegador, mas não são compartilhados com outro navegador,
dispositivo ou perfil. Recriar o container não apaga os dados; limpá-los
depende de limpar o armazenamento do navegador.

A preferência de tema claro/escuro fica separada em `localStorage`
(`cronograma:tema`). O estado de favorito de cada cronograma fica no próprio
banco SQLite (coluna `favorite`), e bancos v2 existentes sem essa coluna a
recebem automaticamente na primeira carga, sem perda de dados. Se os dados
salvos estiverem corrompidos ou em uma versão incompatível, o conteúdo bruto é
preservado em backup (`cronograma:estado:backup`), o app inicia vazio e exibe um
aviso em pt-BR.

### Migração automática da versão anterior

Na primeira abertura após a atualização, dados antigos no formato v1
(`localStorage`, chave `cronograma:estado`) são migrados automaticamente para o
schema v2 no SQLite, preservando disciplinas, subtópicos, grade, presets,
registros e a sessão ativa (convertida em registro interrompido). Todo o
conteúdo é organizado no cronograma **"Meu cronograma"**, o JSON bruto v1 é
guardado em `cronograma:backup:v1` e uma notificação única informa a migração.
Os dados v1 não são apagados do armazenamento durante a migração.

## Estrutura

- `src/domain/` — tipos, validação, regras de planejamento, timer, sessões,
  registros, agregações e persistência SQLite WASM/migração.
- `src/state/` — store central (Context + reducer), navegação em memória e
  persistência transacional.
- `src/components/` — componentes de interface no estilo TailAdmin (tema
  claro/escuro), incluindo diálogos nativos de confirmação e sucesso.
- `src/screens/` — telas Painel, Planejamento, Estudar e Registros.
- `src/` — tema e ponto de entrada da aplicação.
- `Dockerfile`, `nginx.conf` e `docker-compose.yml` — execução local via Docker.
