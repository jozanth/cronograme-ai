import { useEffect, useReducer, useState, type FormEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { PlusIcon, Squares2x2Icon } from '../components/icons';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  TextInput,
} from '../components/ui';
import { combinedDayTotal, panelSummary } from '../domain/records';
import { formatDuration, formatLocalDate, localDate } from '../domain/time';
import { useAppStore } from '../state/store';

export function PainelScreen() {
  const {
    state,
    panelAlert,
    selectCronograma,
    requestCreateCronograma,
    createCronograma,
    resumeActiveSession,
  } = useAppStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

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

  const totalToday = combinedDayTotal(state, today);
  const activeSession = state.activeSession;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          Seus cronogramas
        </h2>
        <Button onClick={openCreate}>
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

      {state.cronogramas.length === 0 ? (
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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {state.cronogramas.map((cronograma) => {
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
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  {cronograma.name}
                </h3>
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
                <div className="mt-4 flex flex-1 items-end">
                  <Button
                    variant="secondary"
                    className="w-full"
                    aria-label={`Selecionar cronograma ${cronograma.name}`}
                    onClick={() => selectCronograma(cronograma.id)}
                  >
                    Selecionar
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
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
    </div>
  );
}
