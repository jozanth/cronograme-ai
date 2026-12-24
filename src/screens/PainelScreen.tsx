import { useEffect, useReducer, useState, type FormEvent } from 'react';
import { ConfirmDialog, Dialog, SuccessDialog } from '../components/Dialog';
import {
  PencilIcon,
  PlusIcon,
  Squares2x2Icon,
  StarIcon,
  TrashIcon,
} from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  SelectInput,
  TextInput,
  cn,
} from '../components/ui';
import {
  sortCronogramas,
  type CronogramaFilter,
  type CronogramaSort,
} from '../domain/planning';
import { combinedDayTotal, panelSummary } from '../domain/records';
import { formatDuration, formatLocalDate, localDate } from '../domain/time';
import type { Cronograma } from '../domain/types';
import { useAppStore } from '../state/store';

const SORT_OPTIONS: Array<{ value: CronogramaSort; label: string }> = [
  { value: 'created-desc', label: 'Data de criação (mais recentes)' },
  { value: 'created-asc', label: 'Data de criação (mais antigos)' },
  { value: 'name-asc', label: 'Nome (A–Z)' },
  { value: 'name-desc', label: 'Nome (Z–A)' },
];

export function PainelScreen() {
  const {
    state,
    panelAlert,
    selectCronograma,
    requestCreateCronograma,
    createCronograma,
    requestRenameCronograma,
    requestRemoveCronograma,
    renameCronograma,
    setCronogramaFavorite,
    removeCronograma,
    resumeActiveSession,
  } = useAppStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<CronogramaFilter>('todos');
  const [sort, setSort] = useState<CronogramaSort>('created-desc');

  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const [removedName, setRemovedName] = useState<string | null>(null);

  // "Hoje" é recalculado ao renderizar, em foco/visibilidade e em um único
  // timeout para a próxima meia-noite local (sem tick por segundo).
  const today = localDate();
  const [, refreshToday] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    let timerId: number | undefined;
    const scheduleMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        0,
      ).getTime();
      timerId = window.setTimeout(
        () => {
          refreshToday();
          scheduleMidnight();
        },
        Math.max(0, nextMidnight - now.getTime()),
      );
    };
    scheduleMidnight();

    const onFocus = () => refreshToday();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshToday();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const closeCreate = () => {
    setCreateOpen(false);
    setName('');
    setError(null);
  };

  const openCreate = () => {
    if (!requestCreateCronograma()) return;
    setName('');
    setError(null);
    setCreateOpen(true);
  };

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = createCronograma(name);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível criar o cronograma.');
      return;
    }
    closeCreate();
  };

  const openRename = (cronograma: Cronograma) => {
    if (!requestRenameCronograma(cronograma.id)) return;
    setRenameTargetId(cronograma.id);
    setRenameName(cronograma.name);
    setRenameError(null);
  };

  const closeRename = () => {
    setRenameTargetId(null);
    setRenameName('');
    setRenameError(null);
  };

  const handleRename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!renameTargetId) return;
    const result = renameCronograma(renameTargetId, renameName);
    if (!result.ok) {
      setRenameError(result.error ?? 'Não foi possível renomear o cronograma.');
      return;
    }
    closeRename();
  };

  const openRemove = (cronograma: Cronograma) => {
    if (!requestRemoveCronograma(cronograma.id)) return;
    setRemoveTargetId(cronograma.id);
  };

  const closeRemove = () => {
    setRemoveTargetId(null);
  };

  const removeTarget =
    state.cronogramas.find((item) => item.id === removeTargetId) ?? null;

  const confirmRemove = () => {
    if (!removeTarget) {
      closeRemove();
      return;
    }
    const targetName = removeTarget.name;
    const result = removeCronograma(removeTarget.id);
    closeRemove();
    if (result.ok) setRemovedName(targetName);
  };

  const focusPanelFallback = () =>
    document.querySelector<HTMLElement>('[data-testid="new-cronograma-button"]');

  const totalToday = combinedDayTotal(state, today);
  const activeSession = state.activeSession;
  const sortedCronogramas = sortCronogramas(state.cronogramas, sort, filter);
  const hasCronogramas = state.cronogramas.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          Seus cronogramas
        </h2>
        <Button data-testid="new-cronograma-button" onClick={openCreate}>
          <PlusIcon className="size-4" />
          Novo cronograma
        </Button>
      </div>

      <div aria-live="polite">
        {panelAlert ? (
          <Alert tone="warning" data-testid="panel-alert">
            {panelAlert}
          </Alert>
        ) : null}
      </div>

      {activeSession ? (
        <Alert
          tone="warning"
          title="Sessão ativa"
          data-testid="active-session-banner"
        >
          <p>
            Há uma sessão em andamento no cronograma{' '}
            <strong>{activeSession.cronogramaName}</strong>.
          </p>
          <div className="mt-3">
            <Button variant="warning" onClick={resumeActiveSession}>
              Retomar estudo
            </Button>
          </div>
        </Alert>
      ) : null}

      <Card className="border-brand-200 bg-brand-50/60 p-5 dark:border-brand-500/30 dark:bg-brand-500/10">
        <p className="text-sm font-medium text-brand-700 dark:text-brand-300">
          Total estudado hoje - todos os cronogramas
        </p>
        <p
          data-testid="combined-day-total"
          className="mt-1 text-3xl font-semibold tabular-nums text-gray-900 dark:text-white"
        >
          {formatDuration(totalToday)}
        </p>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {formatLocalDate(today)} · inclui sessões concluídas e interrompidas de todos os
          cronogramas
        </p>
      </Card>

      {!hasCronogramas ? (
        <EmptyState
          icon={<Squares2x2Icon className="size-6" />}
          title="Nenhum cronograma cadastrado"
          description="Crie seu primeiro cronograma para organizar disciplinas, grade semanal, metas e sessões de estudo."
          action={
            <Button onClick={openCreate}>
              <PlusIcon className="size-4" />
              Criar primeiro cronograma
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <span
                id="cronograma-filter-label"
                className="text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Filtrar
              </span>
              <div
                role="group"
                aria-labelledby="cronograma-filter-label"
                className="flex flex-wrap gap-2"
              >
                <Button
                  variant={filter === 'todos' ? 'primary' : 'secondary'}
                  aria-pressed={filter === 'todos'}
                  onClick={() => setFilter('todos')}
                >
                  Todos
                </Button>
                <Button
                  variant={filter === 'favoritos' ? 'primary' : 'secondary'}
                  aria-pressed={filter === 'favoritos'}
                  onClick={() => setFilter('favoritos')}
                >
                  Favoritos
                </Button>
              </div>
            </div>
            <SelectInput
              label="Ordenar por"
              id="cronograma-sort"
              containerClassName="w-full sm:w-72"
              value={sort}
              options={SORT_OPTIONS}
              onChange={(event) => setSort(event.target.value as CronogramaSort)}
            />
          </div>

          {sortedCronogramas.length === 0 ? (
            <EmptyState
              icon={<StarIcon className="size-6" />}
              title="Nenhum cronograma favoritado"
              description="Marque cronogramas com a estrela para encontrá-los rapidamente aqui."
              action={
                <Button variant="secondary" onClick={() => setFilter('todos')}>
                  Ver todos
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {sortedCronogramas.map((cronograma) => {
                const summary = panelSummary(cronograma, today);
                const hasGoals = summary.goalsWithTarget > 0;
                const goalsText = hasGoals
                  ? `${summary.achievedGoals} de ${summary.goalsWithTarget} metas com carga horária`
                  : 'Sem metas com carga horária';
                return (
                  <Card
                    key={cronograma.id}
                    data-testid={`cronograma-card-${cronograma.id}`}
                    className="flex flex-col p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                          {cronograma.name}
                        </h3>
                        {cronograma.favorite ? (
                          <div className="mt-1.5">
                            <Badge tone="warning">Favorito</Badge>
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        aria-label={`Favoritar cronograma ${cronograma.name}`}
                        aria-pressed={cronograma.favorite}
                        onClick={() =>
                          setCronogramaFavorite(
                            cronograma.id,
                            !cronograma.favorite,
                          )
                        }
                        className={cn(
                          'inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] border transition-colors',
                          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
                          cronograma.favorite
                            ? 'border-warning-300 bg-warning-50 text-warning-600 hover:bg-warning-100 dark:border-warning-500/40 dark:bg-warning-500/15 dark:text-warning-300 dark:hover:bg-warning-500/25'
                            : 'border-gray-200 bg-white text-gray-400 hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-400 dark:hover:bg-white/10',
                        )}
                      >
                        <StarIcon
                          className="size-5"
                          fill={cronograma.favorite ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-white/[0.02]">
                        <dt className="text-xs text-gray-500 dark:text-gray-400">Hoje</dt>
                        <dd className="mt-1 font-semibold tabular-nums text-gray-900 dark:text-white">
                          {formatDuration(summary.todaySeconds)}
                        </dd>
                      </div>
                      <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-white/[0.02]">
                        <dt className="text-xs text-gray-500 dark:text-gray-400">
                          Total acumulado
                        </dt>
                        <dd className="mt-1 font-semibold tabular-nums text-gray-900 dark:text-white">
                          {formatDuration(summary.totalSeconds)}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 space-y-2">
                      <ProgressBar
                        value={hasGoals ? summary.achievedGoals : 0}
                        max={hasGoals ? summary.goalsWithTarget : 1}
                        label={`Progresso das metas de ${cronograma.name}`}
                        tone={
                          hasGoals && summary.achievedGoals >= summary.goalsWithTarget
                            ? 'success'
                            : 'brand'
                        }
                      />
                      <p className="text-xs text-gray-500 dark:text-gray-400">{goalsText}</p>
                    </div>
                    <div className="mt-4 flex flex-1 flex-col justify-end gap-2">
                      <Button
                        variant="secondary"
                        className="w-full"
                        aria-label={`Selecionar cronograma ${cronograma.name}`}
                        onClick={() => selectCronograma(cronograma.id)}
                      >
                        Selecionar
                      </Button>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="secondary"
                          aria-label={`Renomear cronograma ${cronograma.name}`}
                          onClick={() => openRename(cronograma)}
                        >
                          <PencilIcon className="size-4" />
                          Renomear
                        </Button>
                        <Button
                          variant="danger"
                          aria-label={`Excluir cronograma ${cronograma.name}`}
                          onClick={() => openRemove(cronograma)}
                        >
                          <TrashIcon className="size-4" />
                          Excluir
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog
        open={createOpen}
        title="Novo cronograma"
        onClose={closeCreate}
        footer={
          <>
            <Button variant="secondary" onClick={closeCreate}>
              Cancelar
            </Button>
            <Button type="submit" form="create-cronograma-form">
              Criar
            </Button>
          </>
        }
      >
        <form id="create-cronograma-form" onSubmit={handleCreate} noValidate>
          <TextInput
            label="Nome do cronograma"
            id="new-cronograma-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
            error={error}
            placeholder="Ex.: Faculdade"
            autoComplete="off"
            data-autofocus
          />
        </form>
      </Dialog>

      <Dialog
        open={renameTargetId !== null}
        title="Renomear cronograma"
        onClose={closeRename}
        footer={
          <>
            <Button variant="secondary" onClick={closeRename}>
              Cancelar
            </Button>
            <Button type="submit" form="rename-cronograma-form">
              Salvar
            </Button>
          </>
        }
      >
        <form id="rename-cronograma-form" onSubmit={handleRename} noValidate>
          <TextInput
            label="Nome do cronograma"
            id="rename-cronograma-name"
            value={renameName}
            onChange={(event) => {
              setRenameName(event.target.value);
              if (renameError) setRenameError(null);
            }}
            error={renameError}
            autoComplete="off"
            data-autofocus
          />
        </form>
      </Dialog>

      <ConfirmDialog
        open={removeTarget !== null}
        title="Excluir cronograma"
        confirmLabel="Excluir"
        onConfirm={confirmRemove}
        onCancel={closeRemove}
        returnFocusTo={focusPanelFallback}
      >
        <p>
          Tem certeza de que deseja excluir o cronograma{' '}
          <strong>{removeTarget?.name}</strong>?
        </p>
        <p className="mt-2">
          Todos os dados do cronograma serão excluídos permanentemente: disciplinas,
          subtópicos, grade semanal, metas, presets e registros de estudo. Esta ação não
          pode ser desfeita.
        </p>
      </ConfirmDialog>

      <SuccessDialog
        open={removedName !== null}
        title="Cronograma excluído"
        onClose={() => setRemovedName(null)}
        returnFocusTo={focusPanelFallback}
      >
        <p>
          O cronograma <strong>{removedName}</strong> e todos os seus dados foram
          excluídos permanentemente.
        </p>
        <p className="mt-2">
          O painel já foi atualizado com os cronogramas e o total consolidado restantes.
        </p>
      </SuccessDialog>
    </div>
  );
}
