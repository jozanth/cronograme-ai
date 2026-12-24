import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ConfirmDialog, SuccessDialog } from '../components/Dialog';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  CheckboxInput,
  EmptyState,
  ProgressBar,
  SelectInput,
  Tabs,
  TextInput,
  type TabItem,
} from '../components/ui';
import {
  BookOpenIcon,
  CalendarDaysIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from '../components/icons';
import { disciplineHasSubtopics } from '../domain/planning';
import {
  getGoalProgress,
  goalScopeSeconds,
  goalStatusLabel,
} from '../domain/records';
import {
  DAY_OF_WEEK_LABELS,
  dayOfWeekLabel,
  formatDuration,
  formatLocalDate,
  formatMinutesAsTime,
  localDate,
  parseTimeToMinutes,
} from '../domain/time';
import type { Discipline, Goal, ScheduleEntry, Subtopic } from '../domain/types';
import {
  validateDisciplineName,
  validateGoalInput,
  validateGoalScope,
  validateScheduleEntry,
  validateSubtopicName,
  type GoalScopeDraft,
  type ScheduleDraft,
} from '../domain/validation';
import { useAppStore } from '../state/store';

type PlanningTab = 'disciplinas' | 'grade' | 'metas';

const TABS: TabItem[] = [
  { id: 'disciplinas', label: 'Disciplinas' },
  { id: 'grade', label: 'Grade semanal' },
  { id: 'metas', label: 'Metas' },
];

export function PlanejamentoScreen() {
  const [tab, setTab] = useState<PlanningTab>('disciplinas');
  const { selectedCronograma } = useAppStore();

  if (!selectedCronograma) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<CalendarDaysIcon className="size-6" />}
          title="Nenhum cronograma selecionado"
          description="Selecione ou crie um cronograma no Painel para acessar o planejamento."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Tabs
        tabs={TABS}
        active={tab}
        onChange={(id) => setTab(id as PlanningTab)}
        ariaLabel="Seções do planejamento"
      />
      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="space-y-6"
      >
        {tab === 'disciplinas' ? (
          <DisciplinesTab />
        ) : tab === 'grade' ? (
          <ScheduleTab />
        ) : (
          <GoalsTab />
        )}
      </div>
    </div>
  );
}

interface SuccessFeedback {
  title: string;
  message: ReactNode;
}

function DisciplinesTab() {
  const { selectedCronograma, dispatch } = useAppStore();
  const [name, setName] = useState('');
  const [subtopicsEnabled, setSubtopicsEnabled] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Discipline | null>(null);
  const [success, setSuccess] = useState<SuccessFeedback | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const cronograma = selectedCronograma;
  if (!cronograma) return null;

  const resetForm = () => {
    setName('');
    setSubtopicsEnabled(false);
    setEditingId(null);
    setError(null);
  };

  const startEdit = (discipline: Discipline) => {
    setName(discipline.name);
    setSubtopicsEnabled(discipline.subtopicsEnabled);
    setEditingId(discipline.id);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validateDisciplineName(
      name,
      cronograma.disciplines,
      editingId ?? undefined,
    );
    if (validationError) {
      setError(validationError);
      setNotice(null);
      return;
    }
    if (editingId) {
      dispatch({
        type: 'discipline/update',
        cronogramaId: cronograma.id,
        id: editingId,
        name,
        subtopicsEnabled,
        now: Date.now(),
      });
      setNotice('Disciplina atualizada.');
    } else {
      dispatch({
        type: 'discipline/add',
        cronogramaId: cronograma.id,
        name,
        subtopicsEnabled,
        now: Date.now(),
      });
      setNotice('Disciplina cadastrada.');
    }
    resetForm();
  };

  const confirmRemove = () => {
    if (!pendingDelete) return;
    const removedName = pendingDelete.name;
    dispatch({
      type: 'discipline/remove',
      cronogramaId: cronograma.id,
      id: pendingDelete.id,
    });
    if (editingId === pendingDelete.id) resetForm();
    setPendingDelete(null);
    setSuccess({
      title: 'Disciplina removida',
      message: (
        <p>
          A disciplina <strong>{removedName}</strong> foi removida. Seus subtópicos,
          horários na grade e metas foram excluídos, e os registros históricos foram
          preservados.
        </p>
      ),
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={editingId ? 'Editar disciplina' : 'Nova disciplina'} />
        <form onSubmit={handleSubmit} className="space-y-4 p-5" noValidate>
          <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
            <TextInput
              label="Nome da disciplina"
              id="discipline-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={error}
              placeholder="Ex.: Matemática"
              autoComplete="off"
            />
          </div>
          <CheckboxInput
            label="Habilitar subtópicos nesta disciplina"
            checked={subtopicsEnabled}
            onChange={(event) => setSubtopicsEnabled(event.target.checked)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              {editingId ? 'Salvar alterações' : 'Adicionar disciplina'}
            </Button>
            {editingId ? (
              <Button variant="secondary" onClick={resetForm}>
                Cancelar
              </Button>
            ) : null}
          </div>
          {notice ? <Alert tone="success">{notice}</Alert> : null}
        </form>
      </Card>

      <div ref={listRef} tabIndex={-1} className="space-y-4 focus:outline-none">
        {cronograma.disciplines.length === 0 ? (
          <EmptyState
            icon={<BookOpenIcon className="size-6" />}
            title="Nenhuma disciplina cadastrada"
            description="Cadastre sua primeira disciplina para montar a grade semanal, definir metas e usar o timer de estudos."
          />
        ) : (
          <div className="space-y-4">
            {cronograma.disciplines.map((discipline) => (
              <Card key={discipline.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                        {discipline.name}
                      </h3>
                      <Badge tone={discipline.subtopicsEnabled ? 'info' : 'neutral'}>
                        {discipline.subtopicsEnabled ? 'Com subtópicos' : 'Sem subtópicos'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Timer padrão: {discipline.timerPreset.focusMinutes} min de foco ·{' '}
                      {discipline.timerPreset.breakMinutes} min de intervalo ·{' '}
                      {discipline.timerPreset.pauses}{' '}
                      {discipline.timerPreset.pauses === 1 ? 'pausa' : 'pausas'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      aria-label={`Editar disciplina ${discipline.name}`}
                      onClick={() => startEdit(discipline)}
                    >
                      <PencilIcon className="size-4" />
                      Editar
                    </Button>
                    <Button
                      variant="secondary"
                      aria-label={`Remover disciplina ${discipline.name}`}
                      onClick={() => setPendingDelete(discipline)}
                    >
                      <TrashIcon className="size-4" />
                      Remover
                    </Button>
                  </div>
                </div>
                {discipline.subtopicsEnabled ? (
                  <SubtopicManager discipline={discipline} />
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remover disciplina"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
        returnFocusTo={() => listRef.current}
      >
        {pendingDelete ? (
          <p>
            Remover a disciplina <strong>{pendingDelete.name}</strong>? Seus subtópicos,
            horários na grade e metas serão excluídos. Os registros históricos serão
            preservados.
          </p>
        ) : null}
      </ConfirmDialog>

      <SuccessDialog
        open={success !== null}
        title={success?.title ?? ''}
        onClose={() => setSuccess(null)}
        returnFocusTo={() => listRef.current}
      >
        {success?.message}
      </SuccessDialog>
    </div>
  );
}

function SubtopicManager({ discipline }: { discipline: Discipline }) {
  const { selectedCronograma, dispatch } = useAppStore();
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Subtopic | null>(null);
  const [success, setSuccess] = useState<SuccessFeedback | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const cronograma = selectedCronograma;
  if (!cronograma) return null;

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const error = validateSubtopicName(newName, discipline);
    if (error) {
      setAddError(error);
      return;
    }
    dispatch({
      type: 'subtopic/add',
      cronogramaId: cronograma.id,
      disciplineId: discipline.id,
      name: newName,
      now: Date.now(),
    });
    setNewName('');
    setAddError(null);
    setNotice('Subtópico adicionado.');
  };

  const startEdit = (subtopic: Subtopic) => {
    setEditingId(subtopic.id);
    setEditName(subtopic.name);
    setEditError(null);
    setNotice(null);
  };

  const handleEdit = (event: FormEvent<HTMLFormElement>, subtopic: Subtopic) => {
    event.preventDefault();
    const error = validateSubtopicName(editName, discipline, subtopic.id);
    if (error) {
      setEditError(error);
      return;
    }
    dispatch({
      type: 'subtopic/update',
      cronogramaId: cronograma.id,
      disciplineId: discipline.id,
      subtopicId: subtopic.id,
      name: editName,
      now: Date.now(),
    });
    setEditingId(null);
    setEditError(null);
    setNotice('Subtópico atualizado.');
  };

  const confirmRemove = () => {
    if (!pendingDelete) return;
    const removedName = pendingDelete.name;
    dispatch({
      type: 'subtopic/remove',
      cronogramaId: cronograma.id,
      disciplineId: discipline.id,
      subtopicId: pendingDelete.id,
      now: Date.now(),
    });
    setPendingDelete(null);
    setSuccess({
      title: 'Subtópico removido',
      message: (
        <p>
          O subtópico <strong>{removedName}</strong> de {discipline.name} foi removido.
          Metas que ficaram sem subtópicos foram excluídas e os registros históricos
          foram preservados.
        </p>
      ),
    });
  };

  return (
    <section
      aria-label={`Subtópicos de ${discipline.name}`}
      className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700"
    >
      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Subtópicos</h4>
      <div ref={listRef} tabIndex={-1} className="focus:outline-none">
        {discipline.subtopics.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            Nenhum subtópico cadastrado ainda.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {discipline.subtopics.map((subtopic) => (
              <li
                key={subtopic.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm dark:border-gray-700"
              >
                {editingId === subtopic.id ? (
                  <form
                    onSubmit={(event) => handleEdit(event, subtopic)}
                    className="flex flex-1 flex-wrap items-end gap-2"
                    noValidate
                  >
                    <TextInput
                      label={`Editar subtópico ${subtopic.name}`}
                      id={`subtopic-edit-${subtopic.id}`}
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      error={editError}
                      containerClassName="min-w-48 flex-1"
                    />
                    <Button type="submit">Salvar subtópico</Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEditingId(null);
                        setEditError(null);
                      }}
                    >
                      Cancelar
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 text-gray-900 dark:text-gray-100">
                      {subtopic.name}
                    </span>
                    <Button
                      variant="secondary"
                      aria-label={`Editar subtópico ${subtopic.name}`}
                      onClick={() => startEdit(subtopic)}
                    >
                      <PencilIcon className="size-4" />
                      Editar
                    </Button>
                    <Button
                      variant="secondary"
                      aria-label={`Remover subtópico ${subtopic.name}`}
                      onClick={() => setPendingDelete(subtopic)}
                    >
                      <TrashIcon className="size-4" />
                      Remover
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={handleAdd} className="mt-4 flex flex-wrap items-end gap-2" noValidate>
        <TextInput
          label="Novo subtópico"
          id={`subtopic-new-${discipline.id}`}
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          error={addError}
          placeholder="Ex.: Álgebra"
          containerClassName="min-w-56 flex-1"
        />
        <Button type="submit">
          <PlusIcon className="size-4" />
          Adicionar subtópico
        </Button>
      </form>
      {notice ? (
        <Alert tone="success" className="mt-3">
          {notice}
        </Alert>
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remover subtópico"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
        returnFocusTo={() => listRef.current}
      >
        {pendingDelete ? (
          <p>
            Remover o subtópico <strong>{pendingDelete.name}</strong> de {discipline.name}?
            Ele será retirado do escopo das metas; metas de subtópicos que ficarem sem
            subtópicos serão excluídas. Os registros históricos serão preservados.
          </p>
        ) : null}
      </ConfirmDialog>

      <SuccessDialog
        open={success !== null}
        title={success?.title ?? ''}
        onClose={() => setSuccess(null)}
        returnFocusTo={() => listRef.current}
      >
        {success?.message}
      </SuccessDialog>
    </section>
  );
}

const DAY_OPTIONS = DAY_OF_WEEK_LABELS.map((label, value) => ({
  value: String(value),
  label,
}));

function ScheduleTab() {
  const { selectedCronograma, dispatch } = useAppStore();
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:00');
  const [disciplineId, setDisciplineId] = useState('');
  const [subtopicId, setSubtopicId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ScheduleEntry | null>(null);
  const [success, setSuccess] = useState<SuccessFeedback | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const cronograma = selectedCronograma;
  if (!cronograma) return null;

  const selectedDiscipline = cronograma.disciplines.find((item) => item.id === disciplineId);
  const showSubtopic = selectedDiscipline ? disciplineHasSubtopics(selectedDiscipline) : false;

  const disciplineOptions = [
    { value: '', label: 'Selecione uma disciplina' },
    ...cronograma.disciplines.map((item) => ({ value: item.id, label: item.name })),
  ];
  const subtopicOptions = [
    { value: '', label: 'Selecione um subtópico' },
    ...(selectedDiscipline?.subtopics ?? []).map((item) => ({
      value: item.id,
      label: item.name,
    })),
  ];

  const resetForm = () => {
    setDayOfWeek('1');
    setStartTime('08:00');
    setEndTime('09:00');
    setDisciplineId('');
    setSubtopicId('');
    setEditingId(null);
    setError(null);
  };

  const startEdit = (entry: ScheduleEntry) => {
    setDayOfWeek(String(entry.dayOfWeek));
    setStartTime(formatMinutesAsTime(entry.startMinutes));
    setEndTime(formatMinutesAsTime(entry.endMinutes));
    setDisciplineId(entry.disciplineId);
    setSubtopicId(entry.subtopicId ?? '');
    setEditingId(entry.id);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const draft: ScheduleDraft = {
      dayOfWeek: dayOfWeek === '' ? -1 : Number(dayOfWeek),
      startMinutes: parseTimeToMinutes(startTime),
      endMinutes: parseTimeToMinutes(endTime),
      disciplineId,
      subtopicId: subtopicId || undefined,
    };
    const validation = validateScheduleEntry(
      draft,
      cronograma,
      editingId ?? undefined,
    );
    if (!validation.valid || !validation.entry) {
      setError(validation.error ?? 'Entrada da grade inválida.');
      setNotice(null);
      return;
    }
    if (editingId) {
      dispatch({
        type: 'schedule/update',
        cronogramaId: cronograma.id,
        id: editingId,
        draft,
      });
      setNotice('Horário atualizado.');
    } else {
      dispatch({ type: 'schedule/add', cronogramaId: cronograma.id, draft });
      setNotice('Horário adicionado à grade.');
    }
    resetForm();
  };

  const confirmRemove = () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    const discipline = cronograma.disciplines.find(
      (item) => item.id === removed.disciplineId,
    );
    dispatch({
      type: 'schedule/remove',
      cronogramaId: cronograma.id,
      id: removed.id,
    });
    if (editingId === removed.id) resetForm();
    setPendingDelete(null);
    setSuccess({
      title: 'Horário removido',
      message: (
        <p>
          O horário de {dayOfWeekLabel(removed.dayOfWeek)} das{' '}
          {formatMinutesAsTime(removed.startMinutes)} às{' '}
          {formatMinutesAsTime(removed.endMinutes)} (
          {discipline?.name ?? 'disciplina'}) foi removido da grade semanal.
        </p>
      ),
    });
  };

  const findDiscipline = (id: string) =>
    cronograma.disciplines.find((item) => item.id === id);
  const findSubtopic = (entry: ScheduleEntry) => {
    const discipline = findDiscipline(entry.disciplineId);
    if (!discipline || !entry.subtopicId) return undefined;
    return discipline.subtopics.find((item) => item.id === entry.subtopicId);
  };

  const pendingDiscipline = pendingDelete
    ? findDiscipline(pendingDelete.disciplineId)
    : undefined;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={editingId ? 'Editar horário' : 'Novo horário'} />
        <form onSubmit={handleSubmit} className="space-y-4 p-5" noValidate>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <SelectInput
              label="Dia da semana"
              id="schedule-day"
              value={dayOfWeek}
              onChange={(event) => setDayOfWeek(event.target.value)}
              options={DAY_OPTIONS}
            />
            <TextInput
              label="Horário de início"
              id="schedule-start"
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            />
            <TextInput
              label="Horário de fim"
              id="schedule-end"
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
            />
            <SelectInput
              label="Disciplina"
              id="schedule-discipline"
              value={disciplineId}
              onChange={(event) => {
                setDisciplineId(event.target.value);
                setSubtopicId('');
              }}
              options={disciplineOptions}
            />
            {showSubtopic ? (
              <SelectInput
                label="Subtópico"
                id="schedule-subtopic"
                value={subtopicId}
                onChange={(event) => setSubtopicId(event.target.value)}
                options={subtopicOptions}
              />
            ) : null}
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              {editingId ? 'Salvar horário' : 'Adicionar horário'}
            </Button>
            {editingId ? (
              <Button variant="secondary" onClick={resetForm}>
                Cancelar
              </Button>
            ) : null}
          </div>
          {notice ? <Alert tone="success">{notice}</Alert> : null}
        </form>
      </Card>

      <Card>
        <CardHeader title="Grade semanal" />
        <div
          ref={listRef}
          tabIndex={-1}
          className="p-5 focus:outline-none"
        >
          {cronograma.scheduleEntries.length === 0 ? (
            <EmptyState
              icon={<CalendarDaysIcon className="size-6" />}
              title="Grade semanal vazia"
              description="Adicione horários para organizar seus estudos ao longo da semana."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
              {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                const entries = cronograma.scheduleEntries
                  .filter((entry) => entry.dayOfWeek === day)
                  .sort((a, b) => a.startMinutes - b.startMinutes);
                return (
                  <section
                    key={day}
                    aria-label={dayOfWeekLabel(day)}
                    className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-white/[0.02]"
                  >
                    <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {dayOfWeekLabel(day)}
                    </h3>
                    {entries.length === 0 ? (
                      <p className="text-xs text-gray-400 dark:text-gray-500">Sem horários</p>
                    ) : (
                      <ul className="space-y-2">
                        {entries.map((entry) => {
                          const discipline = findDiscipline(entry.disciplineId);
                          const subtopic = findSubtopic(entry);
                          const disciplineName = discipline?.name ?? 'Disciplina removida';
                          const timeRange = `${formatMinutesAsTime(entry.startMinutes)}–${formatMinutesAsTime(entry.endMinutes)}`;
                          return (
                            <li
                              key={entry.id}
                              className="rounded-lg border border-gray-200 bg-white p-3 text-xs shadow-sm dark:border-gray-700 dark:bg-gray-800"
                            >
                              <p className="font-semibold tabular-nums text-brand-600 dark:text-brand-400">
                                {timeRange}
                              </p>
                              <p className="mt-1 font-medium text-gray-900 dark:text-gray-100">
                                {disciplineName}
                              </p>
                              {subtopic ? (
                                <p className="text-gray-500 dark:text-gray-400">
                                  {subtopic.name}
                                </p>
                              ) : null}
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                <Button
                                  variant="secondary"
                                  className="px-2.5 py-1.5 text-xs"
                                  aria-label={`Editar horário de ${disciplineName} em ${dayOfWeekLabel(entry.dayOfWeek)} às ${formatMinutesAsTime(entry.startMinutes)}`}
                                  onClick={() => startEdit(entry)}
                                >
                                  Editar
                                </Button>
                                <Button
                                  variant="secondary"
                                  className="px-2.5 py-1.5 text-xs"
                                  aria-label={`Remover horário de ${disciplineName} em ${dayOfWeekLabel(entry.dayOfWeek)} às ${formatMinutesAsTime(entry.startMinutes)}`}
                                  onClick={() => setPendingDelete(entry)}
                                >
                                  Remover
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remover horário da grade"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
        returnFocusTo={() => listRef.current}
      >
        {pendingDelete ? (
          <p>
            Remover o horário de {dayOfWeekLabel(pendingDelete.dayOfWeek)} das{' '}
            {formatMinutesAsTime(pendingDelete.startMinutes)} às{' '}
            {formatMinutesAsTime(pendingDelete.endMinutes)} (
            {pendingDiscipline?.name ?? 'disciplina'})? Os registros históricos serão
            preservados.
          </p>
        ) : null}
      </ConfirmDialog>

      <SuccessDialog
        open={success !== null}
        title={success?.title ?? ''}
        onClose={() => setSuccess(null)}
        returnFocusTo={() => listRef.current}
      >
        {success?.message}
      </SuccessDialog>
    </div>
  );
}

function goalScopeLabel(goal: Goal, discipline: Discipline | undefined): string {
  if (!goal.subtopicIds || goal.subtopicIds.length === 0) {
    return 'Disciplina inteira';
  }
  return goal.subtopicIds
    .map(
      (id) =>
        discipline?.subtopics.find((subtopic) => subtopic.id === id)?.name ??
        'Subtópico removido',
    )
    .join(', ');
}

function GoalsTab() {
  const { selectedCronograma, dispatch } = useAppStore();
  const [disciplineId, setDisciplineId] = useState('');
  const [scope, setScope] = useState<GoalScopeDraft['scope']>('all');
  const [selectedSubtopicIds, setSelectedSubtopicIds] = useState<string[]>([]);
  const [hours, setHours] = useState('');
  const [deadline, setDeadline] = useState('');
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Goal | null>(null);
  const [success, setSuccess] = useState<SuccessFeedback | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const cronograma = selectedCronograma;
  if (!cronograma) return null;

  const today = localDate();
  const disciplineOptions = [
    { value: '', label: 'Selecione uma disciplina' },
    ...cronograma.disciplines.map((item) => ({ value: item.id, label: item.name })),
  ];
  const selectedDiscipline = cronograma.disciplines.find(
    (item) => item.id === disciplineId,
  );
  const showScope = selectedDiscipline
    ? disciplineHasSubtopics(selectedDiscipline)
    : false;

  const resetForm = () => {
    setDisciplineId('');
    setScope('all');
    setSelectedSubtopicIds([]);
    setHours('');
    setDeadline('');
    setEditingGoal(null);
    setError(null);
  };

  const startEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setDisciplineId(goal.disciplineId);
    const hasScope = Array.isArray(goal.subtopicIds) && goal.subtopicIds.length > 0;
    setScope(hasScope ? 'subtopics' : 'all');
    setSelectedSubtopicIds(goal.subtopicIds ?? []);
    setHours(goal.targetMinutes ? String(goal.targetMinutes / 60) : '');
    setDeadline(goal.deadline ?? '');
    setError(null);
    setNotice(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDiscipline) {
      setError('Selecione uma disciplina.');
      setNotice(null);
      return;
    }
    let targetMinutes: number | undefined;
    const rawHours = hours.trim().replace(',', '.');
    if (rawHours.length > 0) {
      const parsedHours = Number(rawHours);
      if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
        setError('Informe uma carga horária maior que zero.');
        setNotice(null);
        return;
      }
      targetMinutes = Math.round(parsedHours * 60);
      if (targetMinutes <= 0) {
        setError('Informe uma carga horária maior que zero.');
        setNotice(null);
        return;
      }
    }
    const draftDeadline = deadline.trim();
    const validation = validateGoalInput({
      targetMinutes,
      deadline: draftDeadline.length > 0 ? draftDeadline : null,
    });
    if (!validation.valid || !validation.goal) {
      setError(validation.error ?? 'Meta inválida.');
      setNotice(null);
      return;
    }

    const effectiveScope: 'all' | 'subtopics' =
      showScope && scope === 'subtopics' ? 'subtopics' : 'all';
    const scopeDraft: GoalScopeDraft =
      effectiveScope === 'subtopics'
        ? { scope: 'subtopics', subtopicIds: selectedSubtopicIds }
        : { scope: 'all' };
    const scopeValidation = validateGoalScope(selectedDiscipline, scopeDraft);
    if (!scopeValidation.valid) {
      setError(scopeValidation.error ?? 'Escopo da meta inválido.');
      setNotice(null);
      return;
    }

    dispatch({
      type: 'goal/save',
      cronogramaId: cronograma.id,
      disciplineId: selectedDiscipline.id,
      targetMinutes: validation.goal.targetMinutes,
      deadline: validation.goal.deadline,
      scope: effectiveScope,
      subtopicIds: scopeValidation.subtopicIds,
      id: editingGoal?.id,
    });
    setNotice(editingGoal ? 'Meta atualizada.' : 'Meta salva.');
    resetForm();
  };

  const confirmRemove = () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    const discipline = cronograma.disciplines.find(
      (item) => item.id === removed.disciplineId,
    );
    const name = discipline?.name ?? 'Disciplina removida';
    const scopeLabel = goalScopeLabel(removed, discipline);
    dispatch({
      type: 'goal/remove',
      cronogramaId: cronograma.id,
      goalId: removed.id,
    });
    if (editingGoal?.id === removed.id) resetForm();
    setPendingDelete(null);
    setSuccess({
      title: 'Meta removida',
      message: (
        <p>
          A meta de {name} ({scopeLabel}) foi removida. O progresso acumulado da
          disciplina foi mantido.
        </p>
      ),
    });
  };

  const pendingDiscipline = pendingDelete
    ? cronograma.disciplines.find((item) => item.id === pendingDelete.disciplineId)
    : undefined;
  const pendingName = pendingDiscipline?.name ?? 'Disciplina removida';
  const pendingScopeLabel = pendingDelete
    ? goalScopeLabel(pendingDelete, pendingDiscipline)
    : '';

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={editingGoal ? 'Editar meta' : 'Nova meta'} />
        <form onSubmit={handleSubmit} className="space-y-4 p-5" noValidate>
          <div className="grid gap-4 md:grid-cols-3">
            <SelectInput
              label="Disciplina"
              id="goal-discipline"
              value={disciplineId}
              onChange={(event) => {
                setDisciplineId(event.target.value);
                setScope('all');
                setSelectedSubtopicIds([]);
                setError(null);
              }}
              options={disciplineOptions}
              disabled={editingGoal !== null}
            />
            <TextInput
              label="Carga horária (horas)"
              id="goal-hours"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={hours}
              onChange={(event) => setHours(event.target.value)}
              placeholder="Ex.: 10"
              hint="Opcional se houver prazo."
            />
            <TextInput
              label="Prazo"
              id="goal-deadline"
              type="date"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              hint="Opcional se houver carga horária."
            />
          </div>

          {showScope && selectedDiscipline ? (
            <fieldset className="space-y-2 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <legend className="px-1 text-sm font-semibold text-gray-900 dark:text-gray-100">
                Escopo da meta
              </legend>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="radio"
                    name="goal-scope"
                    value="all"
                    checked={scope !== 'subtopics'}
                    onChange={() => setScope('all')}
                    className="size-4 accent-brand-500"
                  />
                  Disciplina inteira
                </label>
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="radio"
                    name="goal-scope"
                    value="subtopics"
                    checked={scope === 'subtopics'}
                    onChange={() => setScope('subtopics')}
                    className="size-4 accent-brand-500"
                  />
                  Subtópicos
                </label>
              </div>
              {scope === 'subtopics' ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {selectedDiscipline.subtopics.map((subtopic) => (
                    <CheckboxInput
                      key={subtopic.id}
                      label={subtopic.name}
                      checked={selectedSubtopicIds.includes(subtopic.id)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSelectedSubtopicIds((previous) =>
                          checked
                            ? Array.from(new Set([...previous, subtopic.id]))
                            : previous.filter((id) => id !== subtopic.id),
                        );
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </fieldset>
          ) : null}

          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{editingGoal ? 'Salvar meta' : 'Adicionar meta'}</Button>
            {editingGoal ? (
              <Button variant="secondary" onClick={resetForm}>
                Cancelar
              </Button>
            ) : null}
          </div>
          {notice ? <Alert tone="success">{notice}</Alert> : null}
        </form>
      </Card>

      <div ref={listRef} tabIndex={-1} className="focus:outline-none">
        {cronograma.goals.length === 0 ? (
          <EmptyState
            icon={<BookOpenIcon className="size-6" />}
            title="Nenhuma meta definida"
            description="Defina uma carga horária e/ou um prazo para acompanhar seu progresso de estudos."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {cronograma.goals.map((goal) => {
              const discipline = cronograma.disciplines.find(
                (item) => item.id === goal.disciplineId,
              );
              const name = discipline?.name ?? 'Disciplina removida';
              const scopeLabel = goalScopeLabel(goal, discipline);
              const totalSeconds = goalScopeSeconds(goal, cronograma.sessions);
              const progress = getGoalProgress(goal, totalSeconds, today);
              const badgeTone =
                progress.status === 'atingida'
                  ? 'success'
                  : progress.status === 'vencida'
                    ? 'warning'
                    : progress.status === 'em-andamento'
                      ? 'info'
                      : 'neutral';
              return (
                <Card key={goal.id} data-testid={`goal-card-${goal.id}`} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                        {name}
                      </h3>
                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        Escopo: {scopeLabel}
                      </p>
                      {goal.targetMinutes ? (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          Carga horária alvo:{' '}
                          {formatDuration(goal.targetMinutes * 60)}
                        </p>
                      ) : null}
                      {goal.deadline ? (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          Prazo: {formatLocalDate(goal.deadline)}
                        </p>
                      ) : null}
                    </div>
                    <Badge tone={badgeTone}>{goalStatusLabel(progress.status)}</Badge>
                  </div>

                  {progress.targetSeconds !== null ? (
                    <div className="mt-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600 dark:text-gray-300">
                        <span className="tabular-nums">
                          {formatDuration(progress.totalSeconds)} de{' '}
                          {formatDuration(progress.targetSeconds)}
                        </span>
                        <span className="tabular-nums text-gray-500 dark:text-gray-400">
                          {Math.round(progress.percent)}%
                        </span>
                      </div>
                      <ProgressBar
                        value={Math.min(progress.totalSeconds, progress.targetSeconds)}
                        max={progress.targetSeconds}
                        label={`Progresso da meta de ${name} (${scopeLabel})`}
                        tone={progress.achieved ? 'success' : 'brand'}
                      />
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
                      Meta somente com prazo, sem carga horária alvo.
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      aria-label={`Editar meta de ${name} (${scopeLabel})`}
                      onClick={() => startEdit(goal)}
                    >
                      <PencilIcon className="size-4" />
                      Editar
                    </Button>
                    <Button
                      variant="secondary"
                      aria-label={`Remover meta de ${name} (${scopeLabel})`}
                      onClick={() => setPendingDelete(goal)}
                    >
                      <TrashIcon className="size-4" />
                      Remover
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remover meta"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
        returnFocusTo={() => listRef.current}
      >
        {pendingDelete ? (
          <p>
            Remover a meta de <strong>{pendingName}</strong> ({pendingScopeLabel})? O
            progresso acumulado da disciplina será mantido.
          </p>
        ) : null}
      </ConfirmDialog>

      <SuccessDialog
        open={success !== null}
        title={success?.title ?? ''}
        onClose={() => setSuccess(null)}
        returnFocusTo={() => listRef.current}
      >
        {success?.message}
      </SuccessDialog>
    </div>
  );
}
