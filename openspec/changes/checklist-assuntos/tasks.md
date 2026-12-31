# Tasks

## 1. Domínio e modelo do checklist

- [x] 1.1 Estender os tipos de domínio para suportar conclusão do checklist (`completed` no subtópico e estado de conclusão da disciplina sem subtópicos, com default `false`) e garantir que criação/normalização de subtópico novo inicie como pendente; verificar com testes de domínio/tipos cobrindo os defaults.
- [x] 1.2 Implementar função pura de derivação dos itens e do progresso por disciplina (casos: com subtópicos, sem subtópicos, subtópicos habilitados porém lista vazia) calculando `total`, `concluídos` e percentual (0% quando total = 0); verificar com testes unitários dos três casos e do cálculo (ex.: 2/5 = 40%, 100% completo).

## 2. Persistência e migração (schema v3)

- [x] 2.1 Atualizar persistência SQLite para ler/escrever o estado de conclusão do checklist (incluindo disciplina sem subtópicos e `completed` dos subtópicos em JSON), normalizando campo ausente para `false`; verificar com testes de storage que salvam e recarregam o estado.
- [x] 2.2 Implementar migração de schema para incluir o estado do checklist preservando dados existentes (DB v2 → v3 e legado v1 → estado atual), com itens existentes iniciando como não concluídos e sem reexecutar migração após persistir; verificar com testes de migração/compatibilidade cobrindo v1, v2 sem campo e preservação de marcações após recarga.

## 3. Store e ação de marcação

- [x] 3.1 Adicionar ação de toggle do checklist no reducer/store (por cronograma + disciplina + subtópico opcional), atualizando apenas o item alvo e mantendo metas/sessões/registros intactos; verificar com testes do store para marcar, desmarcar, isolamento por cronograma e ausência de efeitos colaterais.
- [x] 3.2 Garantir integração com o ciclo de vida do planejamento (novo subtópico nasce desmarcado; renomear preserva conclusão; remover subtópico/disciplina remove o estado correspondente) reaproveitando as operações existentes; verificar com testes de domínio/store para esses cenários.

## 4. UI de Checklists e navegação

- [x] 4.1 Adicionar a seção `Checklists` na navegação/AppShell e registrar a tela no `App.tsx`, com guarda de cronograma selecionado (mensagem em pt-BR orientando ir ao Painel quando não houver seleção); verificar com teste de UI/renderização da navegação e do estado sem cronograma.
- [x] 4.2 Implementar `ChecklistScreen` listando disciplinas do cronograma com medidor de percentual e itens marcáveis (checkbox), exibindo item concluído com destaque verde e estado “sem itens / cadastre no Planejamento” para disciplina com subtópicos habilitados e lista vazia; verificar com testes de UI cobrindo os três casos, a marcação/desmarcação visual e o cálculo exibido.
- [x] 4.3 Garantir acessibilidade e textos em pt-BR (labels dos checkboxes por nome do item, controle focável, contraste nos temas claro/escuro) sem alterar outras telas; verificar com testes de UI (consulta por role/name) e revisão manual do texto exibido.

## 5. Verificação integrada

- [x] 5.1 Executar a suíte de testes do projeto e corrigir regressões relacionadas ao change; verificar com o comando de testes passando.
- [x] 5.2 Validar os artefatos OpenSpec do change; verificar com `node "C:\Users\Joels\AppData\Roaming\npm\node_modules\@fission-ai\openspec\bin\openspec.js" validate --all --strict --no-interactive` sem erros.

## Workflow follow-up

- Implementar as tarefas deste change após a aprovação do planejamento.
- Arquivar o change quando a implementação e a revisão estiverem concluídas, e então validar o resultado arquivado.
