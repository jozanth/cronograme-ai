import { createId } from './time';
import {
  DEFAULT_TIMER_PRESET,
  SCHEMA_VERSION,
  type AppState,
  type Cronograma,
  type Discipline,
  type Goal,
  type ScheduleEntry,
  type Subtopic,
} from './types';
import {
  normalizeName,
  validateCronogramaName,
  validateDisciplineName,
  validateGoalInput,
  validateGoalScope,
  validateScheduleEntry,
  validateSubtopicName,
  type GoalDraft,
  type GoalScopeDraft,
  type ScheduleDraft,
} from './validation';

/** Resultado de uma operação de domínio com mensagem de erro em pt-BR. */
export type DomainResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Indica se a disciplina oferece subtópicos para escolha. */
export function disciplineHasSubtopics(discipline: Discipline): boolean {
  return discipline.subtopicsEnabled && discipline.subtopics.length > 0;
}

export function findCronograma(state: AppState, id: string | undefined): Cronograma | undefined {
  if (!id) return undefined;
  return state.cronogramas.find((cronograma) => cronograma.id === id);
}

/** Cria um cronograma vazio com nome validado e único no estado. */
export function addCronograma(
  state: AppState,
  input: { name: string },
  now: number = Date.now(),
  id: string = createId('cron'),
): DomainResult<AppState> {
  const error = validateCronogramaName(input.name, state.cronogramas);
  if (error) return { ok: false, error };
  const timestamp = new Date(now).toISOString();
  const cronograma: Cronograma = {
    id,
    name: normalizeName(input.name),
    favorite: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    disciplines: [],
    scheduleEntries: [],
    goals: [],
    sessions: [],
  };
  return {
    ok: true,
    value: {
      ...state,
      schemaVersion: SCHEMA_VERSION,
      cronogramas: [...state.cronogramas, cronograma],
    },
  };
}

export function addDiscipline(
  cronograma: Cronograma,
  input: { name: string; subtopicsEnabled?: boolean },
  now: number = Date.now(),
  id: string = createId('disc'),
): DomainResult<Cronograma> {
  const error = validateDisciplineName(input.name, cronograma.disciplines);
  if (error) return { ok: false, error };

  const discipline: Discipline = {
    id,
    name: normalizeName(input.name),
    subtopicsEnabled: input.subtopicsEnabled ?? false,
    subtopics: [],
    checklistCompleted: false,
    timerPreset: { ...DEFAULT_TIMER_PRESET },
    createdAt: now,
    updatedAt: now,
  };
  return {
    ok: true,
    value: { ...cronograma, disciplines: [...cronograma.disciplines, discipline] },
  };
}

export function updateDiscipline(
  cronograma: Cronograma,
  id: string,
  input: { name?: string; subtopicsEnabled?: boolean },
  now: number = Date.now(),
): DomainResult<Cronograma> {
  const current = cronograma.disciplines.find((discipline) => discipline.id === id);
  if (!current) return { ok: false, error: 'Disciplina não encontrada.' };

  const nextName = input.name ?? current.name;
  const error = validateDisciplineName(nextName, cronograma.disciplines, id);
  if (error) return { ok: false, error };

  const nextEnabled = input.subtopicsEnabled ?? current.subtopicsEnabled;
  const updated: Discipline = {
    ...current,
    name: normalizeName(nextName),
    subtopicsEnabled: nextEnabled,
    updatedAt: now,
  };
  const disciplines = cronograma.disciplines.map((item) => (item.id === id ? updated : item));
  const scheduleEntries =
    current.subtopicsEnabled && !nextEnabled
      ? cronograma.scheduleEntries.map((entry) =>
          entry.disciplineId === id && entry.subtopicId
            ? { ...entry, subtopicId: undefined }
            : entry,
        )
      : cronograma.scheduleEntries;
  return { ok: true, value: { ...cronograma, disciplines, scheduleEntries } };
}

export function removeDiscipline(
  cronograma: Cronograma,
  id: string,
): DomainResult<Cronograma> {
  if (!cronograma.disciplines.some((discipline) => discipline.id === id)) {
    return { ok: false, error: 'Disciplina não encontrada.' };
  }
  return {
    ok: true,
    value: {
      ...cronograma,
      disciplines: cronograma.disciplines.filter((discipline) => discipline.id !== id),
      scheduleEntries: cronograma.scheduleEntries.filter((entry) => entry.disciplineId !== id),
      goals: cronograma.goals.filter((goal) => goal.disciplineId !== id),
      // Sessões registradas são preservadas como snapshots históricos.
      sessions: cronograma.sessions,
    },
  };
}

export function setSubtopicsEnabled(
  cronograma: Cronograma,
  disciplineId: string,
  enabled: boolean,
  now: number = Date.now(),
): DomainResult<Cronograma> {
  return updateDiscipline(cronograma, disciplineId, { subtopicsEnabled: enabled }, now);
}

export function addSubtopic(
  cronograma: Cronograma,
  disciplineId: string,
  name: string,
  now: number = Date.now(),
  id: string = createId('sub'),
): DomainResult<Cronograma> {
  const discipline = cronograma.disciplines.find((item) => item.id === disciplineId);
  if (!discipline) return { ok: false, error: 'Disciplina não encontrada.' };
  const error = validateSubtopicName(name, discipline);
  if (error) return { ok: false, error };

  const subtopic: Subtopic = { id, name: normalizeName(name), completed: false };
  const updated: Discipline = {
    ...discipline,
    subtopics: [...discipline.subtopics, subtopic],
    updatedAt: now,
  };
  return {
    ok: true,
    value: {
      ...cronograma,
      disciplines: cronograma.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
    },
  };
}

export function updateSubtopic(
  cronograma: Cronograma,
  disciplineId: string,
  subtopicId: string,
  name: string,
  now: number = Date.now(),
): DomainResult<Cronograma> {
  const discipline = cronograma.disciplines.find((item) => item.id === disciplineId);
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
      ...cronograma,
      disciplines: cronograma.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
    },
  };
}

export function removeSubtopic(
  cronograma: Cronograma,
  disciplineId: string,
  subtopicId: string,
  now: number = Date.now(),
): DomainResult<Cronograma> {
  const discipline = cronograma.disciplines.find((item) => item.id === disciplineId);
  if (!discipline) return { ok: false, error: 'Disciplina não encontrada.' };
  if (!discipline.subtopics.some((item) => item.id === subtopicId)) {
    return { ok: false, error: 'Subtópico não encontrado.' };
  }

  const updated: Discipline = {
    ...discipline,
    subtopics: discipline.subtopics.filter((item) => item.id !== subtopicId),
    updatedAt: now,
  };

  // Cascata de metas: tira o subtópico do escopo; metas de subtópicos que
  // ficarem vazias são removidas e metas de disciplina inteira permanecem.
  const goals: Goal[] = [];
  for (const goal of cronograma.goals) {
    if (goal.disciplineId !== disciplineId) {
      goals.push(goal);
      continue;
    }
    if (!goal.subtopicIds || goal.subtopicIds.length === 0) {
      goals.push(goal);
      continue;
    }
    const remaining = goal.subtopicIds.filter((id) => id !== subtopicId);
    if (remaining.length > 0) {
      goals.push({ ...goal, subtopicIds: remaining });
    }
  }

  return {
    ok: true,
    value: {
      ...cronograma,
      disciplines: cronograma.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
      scheduleEntries: cronograma.scheduleEntries.map((entry) =>
        entry.disciplineId === disciplineId && entry.subtopicId === subtopicId
          ? { ...entry, subtopicId: undefined }
          : entry,
      ),
      goals,
      // Sessões mantêm o snapshot do subtópico removido.
      sessions: cronograma.sessions,
    },
  };
}

export function addScheduleEntry(
  cronograma: Cronograma,
  draft: ScheduleDraft,
  id: string = createId('sched'),
): DomainResult<Cronograma> {
  const validation = validateScheduleEntry(draft, cronograma);
  if (!validation.valid || !validation.entry) {
    return { ok: false, error: validation.error ?? 'Entrada da grade inválida.' };
  }
  const entry: ScheduleEntry = { id, ...validation.entry };
  return {
    ok: true,
    value: { ...cronograma, scheduleEntries: [...cronograma.scheduleEntries, entry] },
  };
}

export function updateScheduleEntry(
  cronograma: Cronograma,
  id: string,
  draft: ScheduleDraft,
): DomainResult<Cronograma> {
  if (!cronograma.scheduleEntries.some((entry) => entry.id === id)) {
    return { ok: false, error: 'Entrada da grade não encontrada.' };
  }
  const validation = validateScheduleEntry(draft, cronograma, id);
  if (!validation.valid || !validation.entry) {
    return { ok: false, error: validation.error ?? 'Entrada da grade inválida.' };
  }
  const entry: ScheduleEntry = { id, ...validation.entry };
  return {
    ok: true,
    value: {
      ...cronograma,
      scheduleEntries: cronograma.scheduleEntries.map((item) =>
        item.id === id ? entry : item,
      ),
    },
  };
}

export function removeScheduleEntry(
  cronograma: Cronograma,
  id: string,
): DomainResult<Cronograma> {
  if (!cronograma.scheduleEntries.some((entry) => entry.id === id)) {
    return { ok: false, error: 'Entrada da grade não encontrada.' };
  }
  return {
    ok: true,
    value: {
      ...cronograma,
      scheduleEntries: cronograma.scheduleEntries.filter((entry) => entry.id !== id),
    },
  };
}

export interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  /** Quando definido, o item é um subtópico; quando ausente, a disciplina é o item. */
  subtopicId?: string;
}

export interface DisciplineChecklistProgress {
  items: ChecklistItem[];
  total: number;
  completed: number;
  percent: number;
}

/**
 * Deriva os itens do checklist e o progresso de uma disciplina.
 * - com subtópicos: item por subtópico
 * - sem subtópicos: a própria disciplina é 1 item
 * - subtópicos habilitados mas lista vazia: sem itens marcáveis (0%)
 */
export function getDisciplineChecklistProgress(
  discipline: Discipline,
): DisciplineChecklistProgress {
  let items: ChecklistItem[];
  if (disciplineHasSubtopics(discipline)) {
    items = discipline.subtopics.map((subtopic) => ({
      id: subtopic.id,
      label: subtopic.name,
      completed: subtopic.completed === true,
      subtopicId: subtopic.id,
    }));
  } else if (!discipline.subtopicsEnabled) {
    items = [
      {
        id: discipline.id,
        label: discipline.name,
        completed: discipline.checklistCompleted === true,
      },
    ];
  } else {
    items = [];
  }
  const total = items.length;
  const completed = items.filter((item) => item.completed).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { items, total, completed, percent };
}

export interface SaveGoalInput extends GoalDraft, GoalScopeDraft {
  disciplineId: string;
  /** ID existente para edição; ausente cria uma nova meta (várias por disciplina). */
  id?: string;
}

export function saveGoal(
  cronograma: Cronograma,
  input: SaveGoalInput,
  id: string = createId('goal'),
): DomainResult<Cronograma> {
  const discipline = cronograma.disciplines.find((item) => item.id === input.disciplineId);
  if (!discipline) return { ok: false, error: 'Selecione uma disciplina.' };

  if (input.id && !cronograma.goals.some((goal) => goal.id === input.id)) {
    return { ok: false, error: 'Meta não encontrada.' };
  }

  const validation = validateGoalInput(input);
  if (!validation.valid || !validation.goal) {
    return { ok: false, error: validation.error ?? 'Meta inválida.' };
  }

  const scopeValidation = validateGoalScope(discipline, input);
  if (!scopeValidation.valid) {
    return { ok: false, error: scopeValidation.error ?? 'Escopo da meta inválido.' };
  }

  const goal: Goal = {
    id: input.id ?? id,
    disciplineId: input.disciplineId,
    ...validation.goal,
  };
  if (scopeValidation.subtopicIds && scopeValidation.subtopicIds.length > 0) {
    goal.subtopicIds = scopeValidation.subtopicIds;
  }

  const goals = input.id
    ? cronograma.goals.map((item) => (item.id === goal.id ? goal : item))
    : [...cronograma.goals, goal];
  return { ok: true, value: { ...cronograma, goals } };
}

export function removeGoal(cronograma: Cronograma, goalId: string): DomainResult<Cronograma> {
  if (!cronograma.goals.some((goal) => goal.id === goalId)) {
    return { ok: false, error: 'Meta não encontrada.' };
  }
  return {
    ok: true,
    value: {
      ...cronograma,
      goals: cronograma.goals.filter((goal) => goal.id !== goalId),
    },
  };
}

/**
 * Renomeia um cronograma validando nome obrigatório e único (ignorando o
 * próprio cronograma), preservando createdAt e todos os dados aninhados.
 */
export function renameCronograma(
  state: AppState,
  id: string,
  name: string,
  now: number = Date.now(),
): DomainResult<AppState> {
  if (!state.cronogramas.some((cronograma) => cronograma.id === id)) {
    return { ok: false, error: 'Cronograma não encontrado.' };
  }
  const error = validateCronogramaName(name, state.cronogramas, id);
  if (error) return { ok: false, error };
  const updatedAt = new Date(now).toISOString();
  return {
    ok: true,
    value: {
      ...state,
      cronogramas: state.cronogramas.map((cronograma) =>
        cronograma.id === id
          ? { ...cronograma, name: normalizeName(name), updatedAt }
          : cronograma,
      ),
    },
  };
}

/** Altera apenas o indicador de favorito do cronograma, sem tocar no restante. */
export function setCronogramaFavorite(
  state: AppState,
  id: string,
  favorite: boolean,
): DomainResult<AppState> {
  if (!state.cronogramas.some((cronograma) => cronograma.id === id)) {
    return { ok: false, error: 'Cronograma não encontrado.' };
  }
  return {
    ok: true,
    value: {
      ...state,
      cronogramas: state.cronogramas.map((cronograma) =>
        cronograma.id === id ? { ...cronograma, favorite } : cronograma,
      ),
    },
  };
}

/** Remove um cronograma e todos os seus dados aninhados. */
export function removeCronograma(state: AppState, id: string): DomainResult<AppState> {
  if (!state.cronogramas.some((cronograma) => cronograma.id === id)) {
    return { ok: false, error: 'Cronograma não encontrado.' };
  }
  return {
    ok: true,
    value: {
      ...state,
      cronogramas: state.cronogramas.filter((cronograma) => cronograma.id !== id),
    },
  };
}

export type CronogramaSort = 'created-desc' | 'created-asc' | 'name-asc' | 'name-desc';
export type CronogramaFilter = 'todos' | 'favoritos';

function compareCronogramaNameText(a: Cronograma, b: Cronograma): number {
  return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
}

function compareCronogramaId(a: Cronograma, b: Cronograma): number {
  return a.id.localeCompare(b.id);
}

function compareCronogramaNames(a: Cronograma, b: Cronograma): number {
  const byName = compareCronogramaNameText(a, b);
  return byName !== 0 ? byName : compareCronogramaId(a, b);
}

function compareCreatedAt(a: Cronograma, b: Cronograma): number {
  const aTime = Date.parse(a.createdAt);
  const bTime = Date.parse(b.createdAt);
  const safeATime = Number.isNaN(aTime) ? 0 : aTime;
  const safeBTime = Number.isNaN(bTime) ? 0 : bTime;
  return safeATime - safeBTime;
}

/**
 * Filtra (Todos/Favoritos) e ordena cronogramas mantendo favoritos sempre
 * primeiro e aplicando o critério escolhido dentro de cada grupo, com
 * desempate estável por nome (pt-BR) e id.
 */
export function sortCronogramas(
  cronogramas: Cronograma[],
  sort: CronogramaSort = 'created-desc',
  filter: CronogramaFilter = 'todos',
): Cronograma[] {
  const visible =
    filter === 'favoritos'
      ? cronogramas.filter((cronograma) => cronograma.favorite)
      : [...cronogramas];
  return visible.sort((a, b) => {
    const favoriteDiff = Number(b.favorite) - Number(a.favorite);
    if (favoriteDiff !== 0) return favoriteDiff;
    let primary = 0;
    switch (sort) {
      case 'created-asc':
        primary = compareCreatedAt(a, b);
        break;
      case 'name-asc':
        primary = compareCronogramaNameText(a, b);
        break;
      case 'name-desc':
        primary = -compareCronogramaNameText(a, b);
        break;
      case 'created-desc':
      default:
        primary = compareCreatedAt(b, a);
        break;
    }
    if (primary !== 0) return primary;
    return compareCronogramaNames(a, b);
  });
}

/**
 * Indica se é possível selecionar/criar o cronograma alvo sem interromper uma
 * sessão ativa: só é permitido quando não há sessão ativa ou quando o alvo é o
 * cronograma de origem da sessão.
 */
export function canSwitchCronograma(
  state: Pick<AppState, 'activeSession'>,
  targetId: string,
): boolean {
  if (!state.activeSession) return true;
  return state.activeSession.cronogramaId === targetId;
}

/**
 * Alterna a conclusão de um item do checklist.
 * - com `subtopicId`: alterna o subtópico
 * - sem `subtopicId`: alterna o estado da disciplina (item = própria disciplina)
 */
export function toggleChecklistItem(
  cronograma: Cronograma,
  disciplineId: string,
  subtopicId?: string,
): DomainResult<Cronograma> {
  const discipline = cronograma.disciplines.find((item) => item.id === disciplineId);
  if (!discipline) return { ok: false, error: 'Disciplina não encontrada.' };

  let updated: Discipline;
  if (subtopicId) {
    const subtopic = discipline.subtopics.find((item) => item.id === subtopicId);
    if (!subtopic) return { ok: false, error: 'Subtópico não encontrado.' };
    updated = {
      ...discipline,
      subtopics: discipline.subtopics.map((item) =>
        item.id === subtopicId ? { ...item, completed: !item.completed } : item,
      ),
    };
  } else {
    updated = { ...discipline, checklistCompleted: !discipline.checklistCompleted };
  }

  return {
    ok: true,
    value: {
      ...cronograma,
      disciplines: cronograma.disciplines.map((item) =>
        item.id === disciplineId ? updated : item,
      ),
    },
  };
}
