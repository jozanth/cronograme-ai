import { saveState } from '../domain/storage';
import { createSessionSnapshot } from '../domain/timer';
import {
  DEFAULT_BLOCK_TRANSITION_MODE,
  DEFAULT_TIMER_PRESET,
  SCHEMA_VERSION,
  type AppState,
  type BlockTransitionMode,
  type Cronograma,
  type Discipline,
  type Goal,
  type ScheduleEntry,
  type SessionBlockPlan,
  type SessionRecord,
  type SessionSnapshot,
  type Subtopic,
  type TimerPreset,
} from '../domain/types';

export function makeSubtopic(
  id: string,
  name: string,
  overrides: Partial<Subtopic> = {},
): Subtopic {
  return { id, name, completed: false, ...overrides };
}

export function makeDiscipline(
  id: string,
  name: string,
  overrides: Partial<Discipline> = {},
): Discipline {
  return {
    id,
    name,
    subtopicsEnabled: false,
    subtopics: [],
    checklistCompleted: false,
    timerPreset: { ...DEFAULT_TIMER_PRESET },
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

export function makeCronograma(
  id: string,
  name: string,
  overrides: Partial<Cronograma> = {},
): Cronograma {
  return {
    id,
    name,
    favorite: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    disciplines: [],
    scheduleEntries: [],
    goals: [],
    sessions: [],
    ...overrides,
  };
}

export function makeGoal(
  id: string,
  disciplineId: string,
  overrides: Partial<Goal> = {},
): Goal {
  return { id, disciplineId, ...overrides };
}

export function makeScheduleEntry(
  id: string,
  overrides: Partial<ScheduleEntry> & Pick<ScheduleEntry, 'disciplineId'>,
): ScheduleEntry {
  return {
    id,
    dayOfWeek: 1,
    startMinutes: 8 * 60,
    endMinutes: 9 * 60,
    ...overrides,
  };
}

export function makeState(
  cronogramas: Cronograma[] = [],
  activeSession: SessionSnapshot | null = null,
  blockTransitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): AppState {
  return { schemaVersion: SCHEMA_VERSION, cronogramas, activeSession, blockTransitionMode };
}

export interface RecordFixtureInput {
  id: string;
  cronograma: Pick<Cronograma, 'id' | 'name'>;
  disciplineId: string;
  disciplineName: string;
  localDate: string;
  startedAt: number;
  focusSeconds: number;
  status?: SessionRecord['status'];
  endedAt?: number;
  subtopicId?: string;
  subtopicName?: string;
  sessionId?: string;
  blockIndex?: number;
}

export function makeRecord(input: RecordFixtureInput): SessionRecord {
  const record: SessionRecord = {
    id: input.id,
    cronogramaId: input.cronograma.id,
    cronogramaName: input.cronograma.name,
    disciplineId: input.disciplineId,
    disciplineName: input.disciplineName,
    localDate: input.localDate,
    startedAt: input.startedAt,
    endedAt: input.endedAt ?? input.startedAt + input.focusSeconds * 1000,
    focusSeconds: input.focusSeconds,
    status: input.status ?? 'concluida',
  };
  if (input.subtopicId) record.subtopicId = input.subtopicId;
  if (input.subtopicName) record.subtopicName = input.subtopicName;
  if (input.sessionId) record.sessionId = input.sessionId;
  if (typeof input.blockIndex === 'number') record.blockIndex = input.blockIndex;
  return record;
}

export function makeSnapshot(
  cronograma: Pick<Cronograma, 'id' | 'name'>,
  blocks: SessionBlockPlan[],
  now: number,
  options: {
    id?: string;
    preset?: TimerPreset;
    breakSeconds?: number;
    localDateValue?: string;
  } = {},
): SessionSnapshot {
  const preset = options.preset ?? { focusMinutes: 1, breakMinutes: 1, pauses: 1 };
  return createSessionSnapshot({
    cronograma,
    blocks,
    preset,
    breakSeconds: options.breakSeconds ?? preset.breakMinutes * 60,
    now,
    id: options.id ?? 'session_test',
    localDateValue: options.localDateValue,
  });
}

/** Grava o estado no SQLite em memória/fallback local usado pelo store. */
export function seedState(state: AppState): void {
  saveState(state);
}

export { DEFAULT_TIMER_PRESET };
