import { createId } from './time';
import {
  DEFAULT_TIMER_PRESET,
  type AppState,
  type Discipline,
  type Goal,
  type ScheduleEntry,
  type Subtopic,
} from './types';
import {
  normalizeName,
  validateDisciplineName,
  validateGoalInput,
  validateScheduleEntry,
  validateSubtopicName,
  type GoalDraft,
  type ScheduleDraft,
} from './validation';

/** Resultado de uma operação de domínio com mensagem de erro em pt-BR. */
export type DomainResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Indica se a disciplina oferece subtópicos para escolha. */
export function disciplineHasSubtopics(discipline: Discipline): boolean {
  return discipline.subtopicsEnabled && discipline.subtopics.length > 0;
}

export function addDiscipline(
  state: AppState,
  input: { name: string; subtopicsEnabled?: boolean },
  now: number = Date.now(),
  id: string = createId('disc'),
): DomainResult<AppState> {
  const error = validateDisciplineName(input.name, state.disciplines);
  if (error) return { ok: false, error };

  const discipline: Discipline = {
    id,
    name: normalizeName(input.name),
    subtopicsEnabled: input.subtopicsEnabled ?? false,
    subtopics: [],
    timerPreset: { ...DEFAULT_TIMER_PRESET },
    createdAt: now,
    updatedAt: now,
  };
  return { ok: true, value: { ...state, disciplines: [...state.disciplines, discipline] } };
}

export function updateDiscipline(
  state: AppState,
  id: string,
  input: { name?: string; subtopicsEnabled?: boolean },
  now: number = Date.now(),
): DomainResult<AppState> {
  const current = state.disciplines.find((discipline) => discipline.id === id);
  if (!current) return { ok: false, error: 'Disciplina não encontrada.' };

  const nextName = input.name ?? current.name;
  const error = validateDisciplineName(nextName, state.disciplines, id);
  if (error) return { ok: false, error };

  const nextEnabled = input.subtopicsEnabled ?? current.subtopicsEnabled;
  const updated: Discipline = {
    ...current,
    name: normalizeName(nextName),
    subtopicsEnabled: nextEnabled,
    updatedAt: now,
  };
  const disciplines = state.disciplines.map((item) => (item.id === id ? updated : item));
  const schedule =
    current.subtopicsEnabled && !nextEnabled
      ? state.schedule.map((entry) =>
          entry.disciplineId === id && entry.subtopicId
            ? { ...entry, subtopicId: undefined }
            : entry,
        )
      : state.schedule;
  return { ok: true, value: { ...state, disciplines, schedule } };
}

export function removeDiscipline(state: AppState, id: string): DomainResult<AppState> {
  if (!state.disciplines.some((discipline) => discipline.id === id)) {
    return { ok: false, error: 'Disciplina não encontrada.' };
  }
  return {
    ok: true,
    value: {
      ...state,
      disciplines: state.disciplines.filter((discipline) => discipline.id !== id),
      schedule: state.schedule.filter((entry) => entry.disciplineId !== id),
      goals: state.goals.filter((goal) => goal.disciplineId !== id),
      // Registros são preservados como snapshots históricos.
      records: state.records,
    },
  };
}

export function setSubtopicsEnabled(
  state: AppState,
  disciplineId: string,
  enabled: boolean,
  now: number = Date.now(),
): DomainResult<AppState> {
  return updateDiscipline(state, disciplineId, { subtopicsEnabled: enabled }, now);
}

export function addSubtopic(
  state: AppState,
  disciplineId: string,
  name: string,
  now: number = Date.now(),
  id: string = createId('sub'),
): DomainResult<AppState> {
  const discipline = state.disciplines.find((item) => item.id === disciplineId);
  if (!discipline) return { ok: false, error: 'Disciplina não encontrada.' };
  const error = validateSubtopicName(name, discipline);
  if (error) return { ok: false, error };

  const subtopic: Subtopic = { id, name: normalizeName(name) };
  const updated: Discipline = {
    ...discipline,
    subtopics: [...discipline.subtopics, subtopic],
    updatedAt: now,
  };
  return {
    ok: true,
    value: {
      ...state,
      disciplines: state.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
    },
  };
}

export function updateSubtopic(
  state: AppState,
  disciplineId: string,
  subtopicId: string,
  name: string,
  now: number = Date.now(),
): DomainResult<AppState> {
  const discipline = state.disciplines.find((item) => item.id === disciplineId);
  if (!discipline) return { ok: false, error: 'Disciplina não encontrada.' };
  if (!discipline.subtopics.some((item) => item.id === subtopicId)) {
    return { ok: false, error: 'Subtópico não encontrado.' };
  }
  const error = validateSubtopicName(name, discipline, subtopicId);
  if (error) return { ok: false, error };

  const updated: Discipline = {
    ...discipline,
    subtopics: discipline.subtopics.map((item) =>
      item.id === subtopicId ? { ...item, name: normalizeName(name) } : item,
    ),
    updatedAt: now,
  };
  return {
    ok: true,
    value: {
      ...state,
      disciplines: state.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
    },
  };
}

export function removeSubtopic(
  state: AppState,
  disciplineId: string,
  subtopicId: string,
  now: number = Date.now(),
): DomainResult<AppState> {
  const discipline = state.disciplines.find((item) => item.id === disciplineId);
  if (!discipline) return { ok: false, error: 'Disciplina não encontrada.' };
  if (!discipline.subtopics.some((item) => item.id === subtopicId)) {
    return { ok: false, error: 'Subtópico não encontrado.' };
  }

  const updated: Discipline = {
    ...discipline,
    subtopics: discipline.subtopics.filter((item) => item.id !== subtopicId),
    updatedAt: now,
  };
  return {
    ok: true,
    value: {
      ...state,
      disciplines: state.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
      schedule: state.schedule.map((entry) =>
        entry.disciplineId === disciplineId && entry.subtopicId === subtopicId
          ? { ...entry, subtopicId: undefined }
          : entry,
      ),
      // Registros mantêm o snapshot do subtópico removido.
      records: state.records,
    },
  };
}

export function addScheduleEntry(
  state: AppState,
  draft: ScheduleDraft,
  id: string = createId('sched'),
): DomainResult<AppState> {
  const validation = validateScheduleEntry(draft, state);
  if (!validation.valid || !validation.entry) {
    return { ok: false, error: validation.error ?? 'Entrada da grade inválida.' };
  }
  const entry: ScheduleEntry = { id, ...validation.entry };
  return { ok: true, value: { ...state, schedule: [...state.schedule, entry] } };
}

export function updateScheduleEntry(
  state: AppState,
  id: string,
  draft: ScheduleDraft,
): DomainResult<AppState> {
  if (!state.schedule.some((entry) => entry.id === id)) {
    return { ok: false, error: 'Entrada da grade não encontrada.' };
  }
  const validation = validateScheduleEntry(draft, state, id);
  if (!validation.valid || !validation.entry) {
    return { ok: false, error: validation.error ?? 'Entrada da grade inválida.' };
  }
  const entry: ScheduleEntry = { id, ...validation.entry };
  return {
    ok: true,
    value: {
      ...state,
      schedule: state.schedule.map((item) => (item.id === id ? entry : item)),
    },
  };
}

export function removeScheduleEntry(state: AppState, id: string): DomainResult<AppState> {
  if (!state.schedule.some((entry) => entry.id === id)) {
    return { ok: false, error: 'Entrada da grade não encontrada.' };
  }
  return {
    ok: true,
    value: { ...state, schedule: state.schedule.filter((entry) => entry.id !== id) },
  };
}

export function saveGoal(
  state: AppState,
  input: { disciplineId: string } & GoalDraft,
  id: string = createId('goal'),
): DomainResult<AppState> {
  const discipline = state.disciplines.find((item) => item.id === input.disciplineId);
  if (!discipline) return { ok: false, error: 'Selecione uma disciplina.' };

  const validation = validateGoalInput(input);
  if (!validation.valid || !validation.goal) {
    return { ok: false, error: validation.error ?? 'Meta inválida.' };
  }

  const existing = state.goals.find((goal) => goal.disciplineId === input.disciplineId);
  const goal: Goal = {
    id: existing?.id ?? id,
    disciplineId: input.disciplineId,
    ...validation.goal,
  };
  const goals = existing
    ? state.goals.map((item) => (item.id === existing.id ? goal : item))
    : [...state.goals, goal];
  return { ok: true, value: { ...state, goals } };
}

export function removeGoal(state: AppState, goalId: string): DomainResult<AppState> {
  if (!state.goals.some((goal) => goal.id === goalId)) {
    return { ok: false, error: 'Meta não encontrada.' };
  }
  return { ok: true, value: { ...state, goals: state.goals.filter((goal) => goal.id !== goalId) } };
}
