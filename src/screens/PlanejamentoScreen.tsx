import { useState, type FormEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  CheckboxInput,
  EmptyState,
  Modal,
  ProgressBar,
  SelectInput,
  Tabs,
  TextInput,
  type TabItem,
} from '../components/ui';
import { BookOpenIcon, CalendarDaysIcon, PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { disciplineHasSubtopics } from '../domain/planning';
import { getGoalProgress, goalStatusLabel, totalSecondsForDiscipline } from '../domain/records';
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
  validateScheduleEntry,
  validateSubtopicName,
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

function DisciplinesTab() {
  const { state, dispatch } = useAppStore();
  const [name, setName] = useState('');
  const [subtopicsEnabled, setSubtopicsEnabled] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Discipline | null>(null);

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
      state.disciplines,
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
        id: editingId,
        name,
        subtopicsEnabled,
        now: Date.now(),
      });
      setNotice('Disciplina atualizada.');
    } else {
      dispatch({
        type: 'discipline/add',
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
    dispatch({ type: 'discipline/remove', id: pendingDelete.id });
    if (editingId === pendingDelete.id) resetForm();
    setPendingDelete(null);
    setNotice('Disciplina removida. Os registros históricos foram preservados.');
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

      {state.disciplines.length === 0 ? (
        <EmptyState
          icon={<BookOpenIcon className="size-6" />}
          title="Nenhuma disciplina cadastrada"
          description="Cadastre sua primeira disciplina para montar a grade semanal, definir metas e usar o timer de estudos."
        />
      ) : (
        <div className="space-y-4">
          {state.disciplines.map((discipline) => (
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

      <Modal
        open={pendingDelete !== null}
        title="Remover disciplina"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmRemove}>
              Remover disciplina
            </Button>
          </>
        }
      >
        {pendingDelete ? (
          <p>
            Remover a disciplina <strong>{pendingDelete.name}</strong>? Seus subtópicos, horários na
            grade e meta serão excluídos. Os registros históricos serão preservados.
          </p>
        ) : null}
      </Modal>
    </div>
  );
}

function SubtopicManager({ discipline }: { discipline: Discipline }) {
  const { dispatch } = useAppStore();
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Subtopic | null>(null);

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const error = validateSubtopicName(newName, discipline);
    if (error) {
      setAddError(error);
      return;
    }
    dispatch({ type: 'subtopic/add', disciplineId: discipline.id, name: newName, now: Date.now() });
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
    dispatch({
      type: 'subtopic/remove',
      disciplineId: discipline.id,
      subtopicId: pendingDelete.id,
      now: Date.now(),
    });
    setPendingDelete(null);
    setNotice('Subtópico removido. Os registros históricos foram preservados.');
  };

  return (
    <section
      aria-label={`Subtópicos de ${discipline.name}`}
      className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700"
    >
      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Subtópicos</h4>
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
                  <span className="flex-1 text-gray-900 dark:text-gray-100">{subtopic.name}</span>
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

      <Modal
        open={pendingDelete !== null}
        title="Remover subtópico"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmRemove}>
              Remover subtópico
            </Button>
          </>
        }
      >
        {pendingDelete ? (
          <p>
            Remover o subtópico <strong>{pendingDelete.name}</strong> de {discipline.name}? Os
            registros históricos serão preservados.
          </p>
        ) : null}
      </Modal>
    </section>
  );
}

const DAY_OPTIONS = (Object.keys(DAY_OF_WEEK_LABELS) as unknown as string[]).map((value) => ({
  value,
  label: dayOfWeekLabel(Number(value)),
}));

function ScheduleTab() {
  const { state, dispatch } = useAppStore();
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:00');
  const [disciplineId, setDisciplineId] = useState('');
  const [subtopicId, setSubtopicId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ScheduleEntry | null>(null);

  const selectedDiscipline = state.disciplines.find((item) => item.id === disciplineId);
  const showSubtopic = selectedDiscipline ? disciplineHasSubtopics(selectedDiscipline) : false;

  const disciplineOptions = [
    { value: '', label: 'Selecione uma disciplina' },
    ...state.disciplines.map((item) => ({ value: item.id, label: item.name })),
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
    const validation = validateScheduleEntry(draft, state, editingId ?? undefined);
    if (!validation.valid || !validation.entry) {
      setError(validation.error ?? 'Entrada da grade inválida.');
      setNotice(null);
      return;
    }
    if (editingId) {
      dispatch({ type: 'schedule/update', id: editingId, draft });
      setNotice('Horário atualizado.');
    } else {
      dispatch({ type: 'schedule/add', draft });
      setNotice('Horário adicionado à grade.');
    }
    resetForm();
  };

  const confirmRemove = () => {
    if (!pendingDelete) return;
    dispatch({ type: 'schedule/remove', id: pendingDelete.id });
    if (editingId === pendingDelete.id) resetForm();
    setPendingDelete(null);
    setNotice('Horário removido da grade.');
  };

  const findDiscipline = (id: string) => state.disciplines.find((item) => item.id === id);
  const findSubtopic = (entry: ScheduleEntry) => {
    const discipline = findDiscipline(entry.disciplineId);
    if (!discipline || !entry.subtopicId) return undefined;
    return discipline.subtopics.find((item) => item.id === entry.subtopicId);
  };

  const pendingDiscipline = pendingDelete ? findDiscipline(pendingDelete.disciplineId) : undefined;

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
        <div className="p-5">
          {state.schedule.length === 0 ? (
            <EmptyState
              icon={<CalendarDaysIcon className="size-6" />}
              title="Grade semanal vazia"
              description="Adicione horários para organizar seus estudos ao longo da semana."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
              {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                const entries = state.schedule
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
                                <p className="text-gray-500 dark:text-gray-400">{subtopic.name}</p>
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

      <Modal
        open={pendingDelete !== null}
        title="Remover horário da grade"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmRemove}>
              Remover horário
            </Button>
          </>
        }
      >
        {pendingDelete ? (
          <p>
            Remover o horário de {dayOfWeekLabel(pendingDelete.dayOfWeek)} das{' '}
            {formatMinutesAsTime(pendingDelete.startMinutes)} às{' '}
            {formatMinutesAsTime(pendingDelete.endMinutes)} ({pendingDiscipline?.name ?? 'disciplina'})?
          </p>
        ) : null}
      </Modal>
    </div>
  );
}

function GoalsTab() {
  const { state, dispatch } = useAppStore();
  const [disciplineId, setDisciplineId] = useState('');
  const [hours, setHours] = useState('');
  const [deadline, setDeadline] = useState('');
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Goal | null>(null);

  const today = localDate();
  const disciplineOptions = [
    { value: '', label: 'Selecione uma disciplina' },
    ...state.disciplines.map((item) => ({ value: item.id, label: item.name })),
  ];

  const resetForm = () => {
    setDisciplineId('');
    setHours('');
    setDeadline('');
    setEditingGoal(null);
    setError(null);
  };

  const startEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setDisciplineId(goal.disciplineId);
    setHours(goal.targetMinutes ? String(goal.targetMinutes / 60) : '');
    setDeadline(goal.deadline ?? '');
    setError(null);
    setNotice(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!disciplineId) {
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
    dispatch({
      type: 'goal/save',
      disciplineId,
      targetMinutes: validation.goal.targetMinutes,
      deadline: validation.goal.deadline,
      id: editingGoal?.id,
    });
    setNotice(editingGoal ? 'Meta atualizada.' : 'Meta salva.');
    resetForm();
  };

  const confirmRemove = () => {
    if (!pendingDelete) return;
    dispatch({ type: 'goal/remove', goalId: pendingDelete.id });
    if (editingGoal?.id === pendingDelete.id) resetForm();
    setPendingDelete(null);
    setNotice('Meta removida.');
  };

  const pendingDiscipline = pendingDelete
    ? state.disciplines.find((item) => item.id === pendingDelete.disciplineId)
    : undefined;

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
              onChange={(event) => setDisciplineId(event.target.value)}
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

      {state.goals.length === 0 ? (
        <EmptyState
          icon={<BookOpenIcon className="size-6" />}
          title="Nenhuma meta definida"
          description="Defina uma carga horária e/ou um prazo para acompanhar seu progresso de estudos."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {state.goals.map((goal) => {
            const discipline = state.disciplines.find((item) => item.id === goal.disciplineId);
            const name = discipline?.name ?? 'Disciplina removida';
            const totalSeconds = totalSecondsForDiscipline(state, goal.disciplineId);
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
              <Card key={goal.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white">{name}</h3>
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
                      label={`Progresso da meta de ${name}`}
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
                    aria-label={`Editar meta de ${name}`}
                    onClick={() => startEdit(goal)}
                  >
                    <PencilIcon className="size-4" />
                    Editar
                  </Button>
                  <Button
                    variant="secondary"
                    aria-label={`Remover meta de ${name}`}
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

      <Modal
        open={pendingDelete !== null}
        title="Remover meta"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmRemove}>
              Remover meta
            </Button>
          </>
        }
      >
        {pendingDelete ? (
          <p>
            Remover a meta de <strong>{pendingDiscipline?.name ?? 'disciplina'}</strong>? O
            progresso acumulado da disciplina será mantido.
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
