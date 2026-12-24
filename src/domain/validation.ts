import { isValidLocalDate } from './time';
import type { DayOfWeek, Discipline, ScheduleEntry, TimerPreset } from './types';

/** Remove espaços nas pontas e colapsa espaços internos. */
export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function sameName(a: string, b: string): boolean {
  return normalizeName(a).toLocaleLowerCase('pt-BR') === normalizeName(b).toLocaleLowerCase('pt-BR');
}

/** Valida o nome de uma disciplina (obrigatório e único). */
export function validateDisciplineName(
  name: string,
  disciplines: Discipline[],
  excludeId?: string,
): string | null {
  if (normalizeName(name).length === 0) {
    return 'Informe o nome da disciplina.';
  }
  const duplicated = disciplines.some(
    (discipline) =>
      discipline.id !== excludeId && sameName(discipline.name, name),
  );
  if (duplicated) {
    return 'Já existe uma disciplina com esse nome.';
  }
  return null;
}

/** Valida o nome de um subtópico dentro de uma disciplina (obrigatório e único nela). */
export function validateSubtopicName(
  name: string,
  discipline: Discipline,
  excludeId?: string,
): string | null {
  if (normalizeName(name).length === 0) {
    return 'Informe o nome do subtópico.';
  }
  const duplicated = discipline.subtopics.some(
    (subtopic) =>
      subtopic.id !== excludeId && sameName(subtopic.name, name),
  );
  if (duplicated) {
    return 'Já existe um subtópico com esse nome nesta disciplina.';
  }
  return null;
}

export interface TimerPresetInput {
  focusMinutes: number | string;
  breakMinutes: number | string;
  pauses: number | string;
}

export interface TimerPresetErrors {
  focusMinutes?: string;
  breakMinutes?: string;
  pauses?: string;
}

export interface TimerPresetValidation {
  valid: boolean;
  errors: TimerPresetErrors;
  preset: TimerPreset | null;
}

function parseInteger(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Number.isInteger(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) ? parsed : null;
  }
  return null;
}

/** Valida o preset do timer: foco/intervalo inteiros >= 1 e pausas inteiras >= 0. */
export function validateTimerPreset(input: TimerPresetInput | TimerPreset): TimerPresetValidation {
  const errors: TimerPresetErrors = {};
  const focusMinutes = parseInteger(input.focusMinutes);
  const breakMinutes = parseInteger(input.breakMinutes);
  const pauses = parseInteger(input.pauses);

  if (focusMinutes === null || focusMinutes < 1) {
    errors.focusMinutes = 'Informe uma duração de foco inteira de pelo menos 1 minuto.';
  }
  if (breakMinutes === null || breakMinutes < 1) {
    errors.breakMinutes = 'Informe uma duração de intervalo inteira de pelo menos 1 minuto.';
  }
  if (pauses === null || pauses < 0) {
    errors.pauses = 'Informe uma quantidade de pausas inteira maior ou igual a zero.';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    preset:
      valid && focusMinutes !== null && breakMinutes !== null && pauses !== null
        ? { focusMinutes, breakMinutes, pauses }
        : null,
  };
}

/** Valida o nome de um cronograma (obrigatório e único, ignorando caixa e espaços). */
export function validateCronogramaName(
  name: string,
  cronogramas: Array<{ id: string; name: string }>,
  excludeId?: string,
): string | null {
  if (normalizeName(name).length === 0) {
    return 'Informe o nome do cronograma.';
  }
  const duplicated = cronogramas.some(
    (cronograma) =>
      cronograma.id !== excludeId && sameName(cronograma.name, name),
  );
  if (duplicated) {
    return 'Já existe um cronograma com esse nome.';
  }
  return null;
}

export interface GoalDraft {
  targetMinutes?: number | null;
  deadline?: string | null;
}

export interface GoalScopeDraft {
  /** Escopo escolhido no formulário: disciplina inteira ou subtópicos. */
  scope?: 'all' | 'subtopics';
  subtopicIds?: string[] | null;
}

export interface GoalScopeValidation {
  valid: boolean;
  error: string | null;
  /** Ausente quando o escopo é a disciplina inteira. */
  subtopicIds?: string[];
}

/**
 * Valida o escopo da meta contra os subtópicos existentes da disciplina.
 * Sem escopo ou com escopo de disciplina inteira, `subtopicIds` fica ausente.
 */
export function validateGoalScope(
  discipline: Discipline,
  draft: GoalScopeDraft = {},
): GoalScopeValidation {
  if (draft.scope === 'all') {
    return { valid: true, error: null };
  }
  const rawIds = (draft.subtopicIds ?? []).filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0,
  );
  if (rawIds.length === 0) {
    if (draft.scope === 'subtopics') {
      return {
        valid: false,
        error: 'Selecione ao menos um subtópico para o escopo da meta.',
      };
    }
    return { valid: true, error: null };
  }
  const uniqueIds = Array.from(new Set(rawIds));
  const available = new Set(discipline.subtopics.map((subtopic) => subtopic.id));
  if (uniqueIds.some((id) => !available.has(id))) {
    return {
      valid: false,
      error: 'Selecione apenas subtópicos existentes da disciplina escolhida.',
    };
  }
  return { valid: true, error: null, subtopicIds: uniqueIds };
}

export interface ValidGoalFields {
  targetMinutes?: number;
  deadline?: string;
}

export interface GoalValidation {
  valid: boolean;
  error: string | null;
  goal: ValidGoalFields | null;
}

/** Valida a meta: carga horária (minutos inteiros > 0) e/ou prazo (`YYYY-MM-DD` válido). */
export function validateGoalInput(draft: GoalDraft): GoalValidation {
  const hasTargetInput = draft.targetMinutes !== undefined && draft.targetMinutes !== null;
  const hasDeadlineInput = draft.deadline !== undefined && draft.deadline !== null;

  let targetMinutes: number | undefined;
  if (hasTargetInput) {
    const target = draft.targetMinutes as number;
    if (
      typeof target !== 'number' ||
      !Number.isFinite(target) ||
      !Number.isInteger(target) ||
      target <= 0
    ) {
      return { valid: false, error: 'A carga horária deve ser um número inteiro de minutos maior que zero.', goal: null };
    }
    targetMinutes = target;
  }

  let deadline: string | undefined;
  const rawDeadline = hasDeadlineInput ? String(draft.deadline).trim() : '';
  if (rawDeadline.length > 0) {
    if (!isValidLocalDate(rawDeadline)) {
      return { valid: false, error: 'Informe um prazo válido.', goal: null };
    }
    deadline = rawDeadline;
  }

  if (targetMinutes === undefined && deadline === undefined) {
    return { valid: false, error: 'Informe uma carga horária maior que zero ou um prazo.', goal: null };
  }

  const goal: ValidGoalFields = {};
  if (targetMinutes !== undefined) goal.targetMinutes = targetMinutes;
  if (deadline !== undefined) goal.deadline = deadline;
  return { valid: true, error: null, goal };
}

export interface ScheduleDraft {
  dayOfWeek: number;
  startMinutes: number | null;
  endMinutes: number | null;
  disciplineId: string;
  subtopicId?: string | null;
}

export interface ValidScheduleFields {
  dayOfWeek: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
  disciplineId: string;
  subtopicId?: string;
}

export interface ScheduleValidation {
  valid: boolean;
  error: string | null;
  entry: ValidScheduleFields | null;
}

/**
 * Valida uma entrada da grade semanal: disciplina (e subtópico quando houver),
 * dia válido, fim posterior ao início e ausência de sobreposição no mesmo dia.
 */
export function validateScheduleEntry(
  draft: ScheduleDraft,
  state: { disciplines: Discipline[]; scheduleEntries: ScheduleEntry[] },
  excludeId?: string,
): ScheduleValidation {
  const discipline = state.disciplines.find((item) => item.id === draft.disciplineId);
  if (!discipline) {
    return { valid: false, error: 'Selecione uma disciplina do cronograma.', entry: null };
  }
  if (
    typeof draft.dayOfWeek !== 'number' ||
    !Number.isInteger(draft.dayOfWeek) ||
    draft.dayOfWeek < 0 ||
    draft.dayOfWeek > 6
  ) {
    return { valid: false, error: 'Selecione um dia da semana válido.', entry: null };
  }
  if (
    draft.startMinutes === null ||
    !Number.isFinite(draft.startMinutes) ||
    !Number.isInteger(draft.startMinutes) ||
    draft.startMinutes < 0 ||
    draft.startMinutes > 24 * 60 - 1
  ) {
    return { valid: false, error: 'Informe um horário de início válido.', entry: null };
  }
  if (
    draft.endMinutes === null ||
    !Number.isFinite(draft.endMinutes) ||
    !Number.isInteger(draft.endMinutes) ||
    draft.endMinutes < 0 ||
    draft.endMinutes > 24 * 60
  ) {
    return { valid: false, error: 'Informe um horário de fim válido.', entry: null };
  }
  if (draft.endMinutes <= draft.startMinutes) {
    return {
      valid: false,
      error: 'O horário de fim deve ser posterior ao horário de início.',
      entry: null,
    };
  }

  let subtopicId: string | undefined;
  const hasSubtopics = discipline.subtopicsEnabled && discipline.subtopics.length > 0;
  const requestedSubtopicId = draft.subtopicId ?? '';
  if (hasSubtopics) {
    if (!requestedSubtopicId) {
      return { valid: false, error: 'Selecione um subtópico da disciplina.', entry: null };
    }
    const subtopic = discipline.subtopics.find((item) => item.id === requestedSubtopicId);
    if (!subtopic) {
      return { valid: false, error: 'Selecione um subtópico válido da disciplina.', entry: null };
    }
    subtopicId = subtopic.id;
  } else if (requestedSubtopicId) {
    const subtopic = discipline.subtopics.find((item) => item.id === requestedSubtopicId);
    if (!subtopic) {
      return { valid: false, error: 'Selecione um subtópico válido da disciplina.', entry: null };
    }
    subtopicId = subtopic.id;
  }

  const overlaps = state.scheduleEntries.some((other) => {
    if (other.id === excludeId) return false;
    if (other.dayOfWeek !== draft.dayOfWeek) return false;
    return (
      (draft.startMinutes as number) < other.endMinutes &&
      other.startMinutes < (draft.endMinutes as number)
    );
  });
  if (overlaps) {
    return {
      valid: false,
      error: 'Já existe uma entrada da grade nesse dia e horário.',
      entry: null,
    };
  }

  const entry: ValidScheduleFields = {
    dayOfWeek: draft.dayOfWeek as DayOfWeek,
    startMinutes: draft.startMinutes,
    endMinutes: draft.endMinutes,
    disciplineId: discipline.id,
  };
  if (subtopicId) entry.subtopicId = subtopicId;
  return { valid: true, error: null, entry };
}
