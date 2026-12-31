import { BookOpenIcon, CalendarDaysIcon, CheckCircleIcon } from '../components/icons';
import { Card, EmptyState, ProgressBar } from '../components/ui';
import { getDisciplineChecklistProgress } from '../domain/planning';
import { useAppStore } from '../state/store';

export function ChecklistScreen() {
  const { selectedCronograma, dispatch } = useAppStore();

  if (!selectedCronograma) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<CalendarDaysIcon className="size-6" />}
          title="Nenhum cronograma selecionado"
          description="Selecione ou crie um cronograma no Painel para acessar os checklists."
        />
      </Card>
    );
  }

  if (selectedCronograma.disciplines.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<BookOpenIcon className="size-6" />}
          title="Nenhuma disciplina cadastrada"
          description="Cadastre disciplinas e assuntos no Planejamento para acompanhar seu checklist."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {selectedCronograma.disciplines.map((discipline) => {
        const progress = getDisciplineChecklistProgress(discipline);
        const hasItems = progress.total > 0;
        const hasNoConfiguredSubtopics =
          discipline.subtopicsEnabled && discipline.subtopics.length === 0;

        return (
          <Card key={discipline.id} data-testid={`checklist-card-${discipline.id}`} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                  {discipline.name}
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {hasItems
                    ? `${progress.completed} de ${progress.total} ${progress.total === 1 ? 'item concluído' : 'itens concluídos'}`
                    : 'Nenhum item marcável'}
                </p>
              </div>
              <div className="min-w-24 text-right">
                <p
                  className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white"
                  aria-label={`Percentual de conclusão de ${discipline.name}`}
                >
                  {progress.percent}%
                </p>
              </div>
            </div>

            <div className="mt-4">
              <ProgressBar
                value={progress.completed}
                max={hasItems ? progress.total : 1}
                label={`Progresso do checklist de ${discipline.name}`}
                tone={hasItems && progress.percent === 100 ? 'success' : 'brand'}
              />
            </div>

            <div className="mt-4">
              {hasItems ? (
                <ul className="space-y-2" aria-label={`Itens do checklist de ${discipline.name}`}>
                  {progress.items.map((item) => (
                    <li key={item.id}>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-gray-200 px-3 py-2.5 text-sm transition-colors hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-white/[0.03]">
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 shrink-0 accent-green-600"
                          checked={item.completed}
                          onChange={() =>
                            dispatch({
                              type: 'checklist/toggle',
                              cronogramaId: selectedCronograma.id,
                              disciplineId: discipline.id,
                              subtopicId: item.subtopicId,
                            })
                          }
                          aria-label={`Marcar ${item.label} como concluído`}
                        />
                        <span
                          className={
                            item.completed
                              ? 'font-medium text-green-700 dark:text-green-400'
                              : 'text-gray-700 dark:text-gray-200'
                          }
                        >
                          {item.label}
                        </span>
                        {item.completed ? (
                          <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-400">
                            <CheckCircleIcon className="size-4" />
                            Concluído
                          </span>
                        ) : null}
                      </label>
                    </li>
                  ))}
                </ul>
              ) : hasNoConfiguredSubtopics ? (
                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/60 px-4 py-4 text-sm text-gray-600 dark:border-gray-700 dark:bg-white/[0.02] dark:text-gray-400">
                  Esta disciplina está configurada para usar subtópicos, mas ainda não há itens
                  cadastrados. Cadastre subtópicos no Planejamento para acompanhar o checklist.
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/60 px-4 py-4 text-sm text-gray-600 dark:border-gray-700 dark:bg-white/[0.02] dark:text-gray-400">
                  Nenhum item disponível para esta disciplina.
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
