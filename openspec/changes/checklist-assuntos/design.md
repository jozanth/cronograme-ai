# Design

## Context

O app é uma SPA React local (sem backend) com estado persistido em SQLite/WASM no navegador (`schemaVersion` atual = 2) e migração de legado v1 (`src/domain/storage.ts`, `src/domain/migration.ts`). O modelo já possui `Cronograma > Discipline > Subtopic` e o Planejamento é a fonte dos assuntos. A motivação e o escopo estão em `proposal.md` (Why/What/Fora de escopo); os requisitos comportamentais ficam nos deltas em `specs/`.

## Goals / Non-Goals

**Goals:**
- Representar o estado de conclusão do checklist de forma explícita, local e isolada por cronograma.
- Cobrir os três casos de disciplina: com subtópicos (item = subtópico), sem subtópicos (item = a própria disciplina), e com subtópicos habilitados porém lista vazia (sem itens marcáveis).
- Persistir/migrar sem perda de dados, com itens existentes iniciando como não concluídos.
- Reaproveitar padrões do app (reducer puro no store, UI Tailwind/TailAdmin, navegação por seção).

**Non-Goals:**
- Edição de disciplinas/subtópicos na tela de Checklists (fonte = Planejamento).
- Qualquer vínculo com metas, sessões, registros ou carga horária.
- Backend/sincronização ou novas dependências.

## Decisions

### 1) Modelo de dados: estado no próprio domínio
- **Decisão:** adicionar `completed: boolean` em `Subtopic` (default `false`) e `checklistCompleted: boolean` (default `false`) em `Discipline` para o caso “disciplina é o item” (quando não usa subtópicos). O cálculo de progresso fica em função pura de domínio (ex.: derivar lista de itens + `{total, completed, percent}`), sem duplicar estado.
- **Racional:** mantém a fonte de verdade junto da entidade que já identifica o item (id estável), simplifica renomear/remover (acompanha o objeto) e evita mapa paralelo a sincronizar.
- **Alternativas consideradas:** (a) mapa separado `checklist: Record<id, boolean>` — exigiria reconciliação em toda mutação de planejamento; (b) derivar de sessões/metas — contraria o requisito de marcação manual independente.

### 2) Derivação dos itens (regra única)
- **Decisão:** função pura que, para cada disciplina, retorna:
  - `subtopicsEnabled && subtopics.length > 0` → itens = subtópicos (usa `subtopic.completed`).
  - `!subtopicsEnabled` → 1 item = própria disciplina (usa `discipline.checklistCompleted`).
  - `subtopicsEnabled && subtopics.length === 0` → lista vazia (0%, nada marcável; UI mostra orientação para cadastrar no Planejamento).
- **Racional:** uma única regra evita divergência entre UI e percentual; cobre explicitamente o caso “habilitado mas vazio” confirmado na exploração.

### 3) Persistência e migração de schema (v2 → v3)
- **Decisão:** incrementar `SCHEMA_VERSION` para 3. Migração inclui:
  - **DB SQLite v2 existente:** `ALTER TABLE disciplines ADD COLUMN checklist_completed INTEGER NOT NULL DEFAULT 0` (idempotente na carga), atualizar `meta`/`user_version` para 3. Subtópicos já ficam em `subtopics_json`; ao ler, normalizar `completed` ausente para `false`; ao escrever, sempre persistir o campo.
  - **Legado v1 (JSON):** `migrateV1State` passa a produzir estado compatível com a versão atual, com `checklistCompleted: false` nas disciplinas e `completed: false` nos subtópicos; registros/snapshot preservados como hoje.
  - **Defaults:** qualquer item sem campo de conclusão é tratado como `false` (nunca marca concluído por acidente).
- **Racional:** mantém o contrato atual de “backup + aviso, não sobrescrever” para dados inválidos/versão desconhecida e preserva dados reais; default `false` atende ao requisito de itens existentes iniciarem pendentes.
- **Alternativas consideradas:** reutilizar v2 sem bump — arriscaria inconsistência de leitura/escrita e quebraria a validação de forma; tabela separada de checklist — sobrecarga desnecessária para um booleano por item.

### 4) Estado/ações
- **Decisão:** nova ação no reducer (ex.: `checklist/toggle`) com `cronogramaId`, `disciplineId` e `subtopicId?` (ausente = item é a própria disciplina). Atualiza apenas o booleano do item alvo; não toca metas/sessões/registros.
- **Racional:** ação mínima e pura, fácil de testar; isolamento por cronograma garantido pelo endereçamento.
- **Integração com planejamento:** `addSubtopic` cria subtópico com `completed: false`. `removeSubtopic`/`removeDiscipline` removem o item naturalmente (objeto removido). `update*`/rename preserva o campo. Alternar `subtopicsEnabled` não apaga subtópicos (comportamento atual) nem o `checklistCompleted` da disciplina (que apenas deixa de ser exibido quando há subtópicos).

### 5) UI
- **Decisão:** nova tela `ChecklistScreen` acessível pela seção `Checklists` (`src/App.tsx` + `AppShell`), guardada por cronograma selecionado (mesmo padrão das outras seções). Lista cards por disciplina com nome, barra de progresso + `%`, e checkboxes dos itens. Item concluído: checkbox marcado e texto/realce em verde (tokens de sucesso), acessível (label do item). Estado vazio: sem disciplinas; e por disciplina sem itens, mensagem orientando a cadastrar no Planejamento.
- **Racional:** separa acompanhamento (Checklists) da edição (Planejamento), conforme confirmado; reaproveita componentes (`Card`, `ProgressBar`, `CheckboxInput`/input acessível).
- **Alternativa considerada:** aba dentro do Planejamento — rejeitada na exploração (polui a tela de edição).

## Risks / Trade-offs

- [Migração v2→v3 falhar em dados reais] → migração aditiva (coluna com default), normalização defensiva na leitura, manter backup/aviso existente para dados inválidos; cobrir com testes de migração (v1→v3, DB v2→v3, campos ausentes).
- [Estado “selfCompleted” ficar oculto ao reativar subtópicos] → aceitável e inofensivo (não exibido enquanto houver subtópicos); mantém simplicidade sem limpar dado.
- [Percentual com arredondamento] → usar cálculo consistente (ex.: `Math.round(completed/total*100)`), definido por teste; 0% quando total = 0.
- [Acessibilidade do checkbox/cores] → usar controle nativo/rotulado e não depender só de cor (checkbox marcado + texto/estilo), mantendo contraste nos temas claro/escuro.

## Migration Plan

1. Introduzir tipos/campo e função de derivação de progresso no domínio (com testes).
2. Bump para schema v3: atualizar leitura/escrita SQLite, normalização de `completed` e migração de DB v2→v3; ajustar `migrateV1State` para emitir estado v3 (com testes de migração/compatibilidade).
3. Adicionar ação de toggle no store (com testes).
4. Adicionar `ChecklistScreen`, seção de navegação e estilos de item concluído (com testes de UI).
5. Rodar `openspec validate --all --strict --no-interactive` e a suíte de testes do projeto.
6. Rollback: reverter o change; dados com campo extra permanecem legíveis se a leitura normalizar campos desconhecidos/ausentes (defensivo).

## Open Questions

- Nenhuma. (As decisões que afetariam escopo/comportamento foram confirmadas na exploração: item da disciplina sem subtópicos, seção dedicada, % por disciplina, independência e bordas.) 
