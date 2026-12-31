# Proposal

## Why

O usuário cadastra assuntos/subtópicos no planejamento, mas não tem uma forma simples de marcar o que já estudou e visualizar o progresso por disciplina. Um checklist por disciplina torna esse acompanhamento explícito, local e independente das sessões registradas.

## What Changes

- Adicionar uma nova seção `Checklists` na navegação (no contexto do cronograma selecionado), exibindo um checklist por disciplina.
- Definir o item marcável do checklist: cada subtópico da disciplina vira um item; quando a disciplina não possui subtópicos, a própria disciplina vira um único item marcável.
- Permitir marcar/desmarcar itens como concluídos (checkbox). Item desmarcado = pendente; item marcado = concluído, com destaque visual em verde.
- Exibir, em cada disciplina, um medidor com a porcentagem de itens concluídos (`concluídos / total` dentro da disciplina).
- Tratar disciplina com subtópicos habilitados, porém sem subtópicos cadastrados, como “sem itens” (0%, nada marcável), com orientação para cadastrar subtópicos no Planejamento.
- Persistir o estado de conclusão localmente no navegador, isolado por cronograma, e migrar dados existentes preservando-os (itens existentes passam a iniciar como não concluídos).
- Refletir automaticamente no checklist as mudanças de planejamento: novo subtópico entra desmarcado; renomear preserva o estado; remover subtópico/disciplina remove o item correspondente.

## Fora de escopo

- Criar, editar, renomear, reordenar ou remover disciplinas/subtópicos pela tela de Checklists (a fonte continua sendo o Planejamento).
- Vincular a marcação a sessões de estudo, metas, carga horária ou registros; a marcação é manual e independente.
- Notas, prazos, datas, anexos ou ordenação manual por item de checklist.
- Filtro/busca além do contexto do cronograma já selecionado.
- Sincronização, backend, conta de usuário ou compartilhamento entre dispositivos.

## Capabilities

### New Capabilities
- `checklist-assuntos`: checklist de assuntos por disciplina, com marcação manual de conclusão e percentual de itens concluídos dentro de cada disciplina.

### Modified Capabilities
- `cronograma-planejamento`: o ciclo de vida dos subtópicos/disciplinas passa a definir o estado inicial e a preservação/remoção do estado de conclusão do checklist (novo item desmarcado; renomear preserva; remover limpa estado).
- `execucao-local-docker`: a persistência local passa a incluir o estado de conclusão do checklist e a migração de schema passa a preservar esse estado para dados existentes.

## Impact

- Domínio/tipos: `src/domain/types.ts` (estado de conclusão por subtópico e por disciplina-sem-subtópicos), possivelmente `src/domain/planning.ts`/validação para normalização.
- Persistência/migração: `src/domain/storage.ts`, `src/domain/migration.ts` (novo schema/migração v2→v3, preservando dados e default desmarcado) e testes relacionados.
- Estado da aplicação: `src/state/store.tsx` (ação de marcar/desmarcar item).
- UI/navegação: `src/App.tsx` (nova seção `Checklists`), `src/components/AppShell.tsx` (item de navegação/ícone), nova tela `src/screens/ChecklistScreen.tsx` (+ testes).
- Specs/deltas OpenSpec: `openspec/changes/checklist-assuntos/specs/checklist-assuntos/spec.md`, deltas para `cronograma-planejamento` e `execucao-local-docker`.
- Sem novas dependências externas, sem backend e sem mudança de infraestrutura Docker.
