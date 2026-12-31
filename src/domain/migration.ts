import { createId } from './time';
import {
  DEFAULT_BLOCK_TRANSITION_MODE,
  SCHEMA_VERSION,
  type AppState,
  type Cronograma,
  type Discipline,
  type Goal,
  type ScheduleEntry,
  type SessionPhaseKind,
  type SessionRecord,
  type SessionSnapshot,
  type Subtopic,
  type TimerPreset,
} from './types';

export const MIGRATION_NOTICE =
  'Seus dados da versão anterior foram organizados no cronograma "Meu cronograma".';

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidSubtopic(value: unknown): value is Subtopic {
  return isPlainRecord(value) && isString(value.id) && isString(value.name);
}

function isValidDiscipline(value: unknown): value is Discipline {
  if (!isPlainRecord(value)) return false;
  if (!isString(value.id) || !isString(value.name)) return false;
  if (typeof value.subtopicsEnabled !== 'boolean') return false;
  if (!Array.isArray(value.subtopics) || !value.subtopics.every(isValidSubtopic)) return false;
  if (!isPlainRecord(value.timerPreset)) return false;
  const preset = value.timerPreset;
  if (
    !isFiniteNumber(preset.focusMinutes) ||
    !isFiniteNumber(preset.breakMinutes) ||
    !isFiniteNumber(preset.pauses)
  ) {
    return false;
  }
  return true;
}

function isValidScheduleEntry(value: unknown): value is ScheduleEntry {
  return (
    isPlainRecord(value) &&
    isString(value.id) &&
    isFiniteNumber(value.dayOfWeek) &&
    isFiniteNumber(value.startMinutes) &&
    isFiniteNumber(value.endMinutes) &&
    isString(value.disciplineId)
  );
}

function isValidGoal(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  if (!isString(value.id) || !isString(value.disciplineId)) return false;
  if (
    value.targetMinutes !== undefined &&
    !isFiniteNumber(value.targetMinutes)
  ) {
    return false;
  }
  if (value.deadline !== undefined && !isString(value.deadline)) return false;
  return true;
}

function isValidRecord(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return (
    isString(value.id) &&
    isString(value.disciplineId) &&
    isString(value.disciplineName) &&
    isString(value.localDate) &&
    isFiniteNumber(value.startedAt) &&
    isFiniteNumber(value.endedAt) &&
    isFiniteNumber(value.focusSeconds) &&
    (value.status === 'concluida' || value.status === 'interrompida')
  );
}

interface V1Snapshot {
  id: string;
  disciplineId: string;
  disciplineName: string;
  subtopicId?: string;
  subtopicName?: string;
  localDate: string;
  startedAt: number;
  preset: TimerPreset;
  phases: SessionPhaseKind[];
  phaseIndex: number;
  phaseSeconds: number;
  phaseStartedAt: number;
  focusSeconds: number;
  frozenAt: number | null;
  heartbeatAt: number;
}

function isValidV1Snapshot(value: unknown): value is V1Snapshot {
  if (!isPlainRecord(value)) return false;
  if (
    !isString(value.id) ||
    !isString(value.disciplineId) ||
    !isString(value.disciplineName) ||
    !isString(value.localDate) ||
    !isFiniteNumber(value.startedAt) ||
    !isFiniteNumber(value.phaseIndex) ||
    !isFiniteNumber(value.phaseSeconds) ||
    !isFiniteNumber(value.phaseStartedAt) ||
    !isFiniteNumber(value.focusSeconds) ||
    !isFiniteNumber(value.heartbeatAt)
  ) {
    return false;
  }
  if (!isPlainRecord(value.preset)) return false;
  const preset = value.preset;
  if (
    !isFiniteNumber(preset.focusMinutes) ||
    !isFiniteNumber(preset.breakMinutes) ||
    !isFiniteNumber(preset.pauses)
  ) {
    return false;
  }
  if (
    !Array.isArray(value.phases) ||
    !value.phases.every((phase) => phase === 'foco' || phase === 'intervalo')
  ) {
    return false;
  }
  if (value.frozenAt !== null && !isFiniteNumber(value.frozenAt)) return false;
  return true;
}

/** Converte o snapshot de sessão ativa v1 para o formato de blocos da v2. */
export function migrateV1Snapshot(
  snapshot: V1Snapshot,
  cronogramaId: string,
  cronogramaName: string,
): SessionSnapshot {
  const preset: TimerPreset = {
    focusMinutes: snapshot.preset.focusMinutes,
    breakMinutes: snapshot.preset.breakMinutes,
    pauses: snapshot.preset.pauses,
  };
  const focusBlockCount = Math.max(
    1,
    snapshot.phases.filter((phase) => phase === 'foco').length,
  );
  const blockSeconds = preset.focusMinutes * 60;
  const blocks = Array.from({ length: focusBlockCount }, () => {
    const block: SessionSnapshot['blocks'][number] = {
      disciplineId: snapshot.disciplineId,
      disciplineName: snapshot.disciplineName,
      focusSeconds: blockSeconds,
    };
    if (snapshot.subtopicId && snapshot.subtopicName) {
      block.subtopicId = snapshot.subtopicId;
      block.subtopicName = snapshot.subtopicName;
    }
    return block;
  });

  const finished = snapshot.phaseIndex >= snapshot.phases.length;
  const currentPhase: SessionPhaseKind =
    snapshot.phases[snapshot.phaseIndex] === 'intervalo' ? 'intervalo' : 'foco';
  const blockIndex = finished
    ? focusBlockCount - 1
    : Math.max(0, Math.min(focusBlockCount - 1, Math.floor(snapshot.phaseIndex / 2)));

  return {
    id: snapshot.id,
    cronogramaId,
    cronogramaName,
    localDate: snapshot.localDate,
    startedAt: snapshot.startedAt,
    preset,
    blocks,
    breakSeconds: preset.breakMinutes * 60,
    phase: currentPhase,
    pendingPhase: null,
    blockIndex,
    phaseStartedAt: snapshot.phaseStartedAt,
    focusSeconds: snapshot.focusSeconds,
    frozenAt: snapshot.frozenAt,
    heartbeatAt: snapshot.heartbeatAt,
    finished,
  };
}

export interface MigrateV1Options {
  cronogramaId?: string;
  cronogramaName?: string;
  now?: number;
}

export type MigrateV1Result =
  | { ok: true; state: AppState; notice: string }
  | { ok: false; error: 'corrupted' };

/**
 * Migra o estado plano da versão 1 para o estado v2 com cronogramas aninhados,
 * criando o cronograma "Meu cronograma". Função pura e determinística (com IDs
 * e relógio injetáveis para testes).
 */
export function migrateV1State(
  parsed: unknown,
  options: MigrateV1Options = {},
): MigrateV1Result {
  if (!isPlainRecord(parsed) || parsed.schemaVersion !== 1) {
    return { ok: false, error: 'corrupted' };
  }
  if (
    !Array.isArray(parsed.disciplines) ||
    !parsed.disciplines.every(isValidDiscipline) ||
    !Array.isArray(parsed.schedule) ||
    !parsed.schedule.every(isValidScheduleEntry) ||
    !Array.isArray(parsed.goals) ||
    !parsed.goals.every(isValidGoal) ||
    !Array.isArray(parsed.records) ||
    !parsed.records.every(isValidRecord)
  ) {
    return { ok: false, error: 'corrupted' };
  }
  if (parsed.activeSession !== null && !isValidV1Snapshot(parsed.activeSession)) {
    return { ok: false, error: 'corrupted' };
  }

  const cronogramaId = options.cronogramaId ?? createId('cron');
  const cronogramaName = options.cronogramaName ?? 'Meu cronograma';
  const now = options.now ?? Date.now();
  const timestamp = new Date(now).toISOString();

  const disciplines = (parsed.disciplines as unknown as Array<Record<string, unknown>>).map((raw) => {
    const subtopics = Array.isArray(raw.subtopics)
      ? (raw.subtopics as Array<Record<string, unknown>>).map((sub) => ({
          id: sub.id as string,
          name: sub.name as string,
          completed: sub.completed === true,
        }))
      : [];
    const discipline: Discipline = {
      id: raw.id as string,
      name: raw.name as string,
      subtopicsEnabled: raw.subtopicsEnabled === true,
      subtopics,
      checklistCompleted: raw.checklistCompleted === true,
      timerPreset: raw.timerPreset as TimerPreset,
      createdAt: (raw.createdAt as number) ?? now,
      updatedAt: (raw.updatedAt as number) ?? now,
    };
    return discipline;
  });
  const scheduleEntries = parsed.schedule as ScheduleEntry[];
  const goals: Goal[] = (parsed.goals as Array<Record<string, unknown>>).map((raw) => {
    const goal: Goal = {
      id: raw.id as string,
      disciplineId: raw.disciplineId as string,
    };
    if (typeof raw.targetMinutes === 'number') goal.targetMinutes = raw.targetMinutes;
    if (typeof raw.deadline === 'string') goal.deadline = raw.deadline;
    // Metas v1 não têm escopo: passam a valer para a disciplina inteira.
    return goal;
  });
  const sessions: SessionRecord[] = (parsed.records as Array<Record<string, unknown>>).map(
    (raw) => {
      const record: SessionRecord = {
        id: raw.id as string,
        cronogramaId,
        cronogramaName,
        disciplineId: raw.disciplineId as string,
        disciplineName: raw.disciplineName as string,
        localDate: raw.localDate as string,
        startedAt: raw.startedAt as number,
        endedAt: raw.endedAt as number,
        focusSeconds: raw.focusSeconds as number,
        status: raw.status as SessionRecord['status'],
      };
      if (typeof raw.subtopicId === 'string') record.subtopicId = raw.subtopicId;
      if (typeof raw.subtopicName === 'string') record.subtopicName = raw.subtopicName;
      if (typeof raw.sessionId === 'string') record.sessionId = raw.sessionId;
      if (typeof raw.blockIndex === 'number') record.blockIndex = raw.blockIndex;
      return record;
    },
  );

  const cronograma: Cronograma = {
    id: cronogramaId,
    name: cronogramaName,
    favorite: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    disciplines,
    scheduleEntries,
    goals,
    sessions,
  };

  const activeSession =
    parsed.activeSession === null
      ? null
      : migrateV1Snapshot(
          parsed.activeSession as V1Snapshot,
          cronogramaId,
          cronogramaName,
        );

  return {
    ok: true,
    state: {
      schemaVersion: SCHEMA_VERSION,
      cronogramas: [cronograma],
      activeSession,
      blockTransitionMode: DEFAULT_BLOCK_TRANSITION_MODE,
    },
    notice: MIGRATION_NOTICE,
  };
}
