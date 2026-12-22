import { createId, localDate } from './time';
import type {
  Discipline,
  SessionPhaseKind,
  SessionRecord,
  SessionSnapshot,
  SessionStatus,
  Subtopic,
  TimerPreset,
} from './types';

/** Gera a sequência de fases: N pausas produzem N intervalos e N + 1 focos. */
export function phaseSequence(pauses: number): SessionPhaseKind[] {
  if (!Number.isInteger(pauses) || pauses < 0) return [];
  const phases: SessionPhaseKind[] = [];
  for (let index = 0; index < pauses; index += 1) {
    phases.push('foco', 'intervalo');
  }
  phases.push('foco');
  return phases;
}

/** Duração em segundos de uma fase conforme o preset confirmado. */
export function phaseDurationSeconds(phase: SessionPhaseKind, preset: TimerPreset): number {
  return (phase === 'foco' ? preset.focusMinutes : preset.breakMinutes) * 60;
}

/** Fase em curso, ou null quando a sequência já terminou. */
export function currentPhase(snapshot: SessionSnapshot): SessionPhaseKind | null {
  return snapshot.phases[snapshot.phaseIndex] ?? null;
}

/** Progresso dos blocos de foco: bloco atual (1..total) e total de blocos. */
export function focusBlockProgress(snapshot: SessionSnapshot): { current: number; total: number } {
  const total = snapshot.phases.filter((phase) => phase === 'foco').length;
  const upToCurrent = snapshot.phases
    .slice(0, Math.min(snapshot.phaseIndex + 1, snapshot.phases.length))
    .filter((phase) => phase === 'foco').length;
  return { current: Math.max(1, Math.min(total, upToCurrent)), total };
}

export interface StartSessionInput {
  discipline: Discipline;
  subtopic?: Subtopic | null;
  preset: TimerPreset;
  now: number;
  id?: string;
  localDateValue?: string;
}

/** Cria o snapshot inicial de uma sessão ativa. */
export function createSessionSnapshot(input: StartSessionInput): SessionSnapshot {
  const { discipline, subtopic, preset, now } = input;
  const snapshot: SessionSnapshot = {
    id: input.id ?? createId('session'),
    disciplineId: discipline.id,
    disciplineName: discipline.name,
    localDate: input.localDateValue ?? localDate(now),
    startedAt: now,
    preset: { ...preset },
    phases: phaseSequence(preset.pauses),
    phaseIndex: 0,
    phaseSeconds: preset.focusMinutes * 60,
    phaseStartedAt: now,
    focusSeconds: 0,
    frozenAt: null,
    heartbeatAt: now,
  };
  if (subtopic) {
    snapshot.subtopicId = subtopic.id;
    snapshot.subtopicName = subtopic.name;
  }
  return snapshot;
}

export interface TimerAdvanceResult {
  snapshot: SessionSnapshot;
  /** Quantidade de fases concluídas neste avanço. */
  transitions: number;
  /** Verdadeiro quando o último bloco de foco terminou. */
  completed: boolean;
  /** Instante exato do término automático, quando concluído. */
  completedAt: number | null;
}

/**
 * Motor baseado em timestamps: avança automaticamente por quantas fases forem
 * necessárias até `now`, contabilizando apenas focos completos. Se o timer
 * estiver congelado, não avança.
 */
export function advanceSession(snapshot: SessionSnapshot, now: number): TimerAdvanceResult {
  const next: SessionSnapshot = {
    ...snapshot,
    preset: { ...snapshot.preset },
    phases: [...snapshot.phases],
  };

  if (next.frozenAt !== null) {
    next.heartbeatAt = now;
    return { snapshot: next, transitions: 0, completed: false, completedAt: null };
  }

  let transitions = 0;
  let completed = false;
  let completedAt: number | null = null;

  while (next.phaseIndex < next.phases.length) {
    const durationMs = next.phaseSeconds * 1000;
    const elapsedMs = now - next.phaseStartedAt;
    if (elapsedMs < durationMs) break;

    const phaseEnd = next.phaseStartedAt + durationMs;
    const phase = next.phases[next.phaseIndex];
    if (phase === 'foco') {
      next.focusSeconds += next.phaseSeconds;
    }
    transitions += 1;
    next.phaseIndex += 1;

    if (next.phaseIndex >= next.phases.length) {
      completed = true;
      completedAt = phaseEnd;
      next.phaseStartedAt = phaseEnd;
      next.phaseSeconds = 0;
      break;
    }

    next.phaseStartedAt = phaseEnd;
    next.phaseSeconds = phaseDurationSeconds(next.phases[next.phaseIndex], next.preset);
  }

  next.heartbeatAt = now;
  return { snapshot: next, transitions, completed, completedAt };
}

/** Segundos restantes arredondados para cima no bloco atual. */
export function getRemainingSeconds(snapshot: SessionSnapshot, now: number): number {
  if (snapshot.phaseIndex >= snapshot.phases.length) return 0;
  const effectiveNow = snapshot.frozenAt ?? now;
  const elapsedMs = Math.max(0, effectiveNow - snapshot.phaseStartedAt);
  const remainingMs = Math.max(0, snapshot.phaseSeconds * 1000 - elapsedMs);
  return Math.ceil(remainingMs / 1000);
}

export interface PhaseProgress {
  elapsedSeconds: number;
  totalSeconds: number;
  remainingSeconds: number;
}

/** Progresso do bloco atual para a barra de progresso. */
export function getPhaseProgress(snapshot: SessionSnapshot, now: number): PhaseProgress {
  if (snapshot.phaseIndex >= snapshot.phases.length) {
    return { elapsedSeconds: 0, totalSeconds: 0, remainingSeconds: 0 };
  }
  const effectiveNow = snapshot.frozenAt ?? now;
  const elapsedMs = Math.max(0, Math.min(snapshot.phaseSeconds * 1000, effectiveNow - snapshot.phaseStartedAt));
  return {
    elapsedSeconds: Math.floor(elapsedMs / 1000),
    totalSeconds: snapshot.phaseSeconds,
    remainingSeconds: getRemainingSeconds(snapshot, now),
  };
}

/**
 * Segundos de foco líquido acumulados até `at`: apenas blocos de foco e o
 * trecho já decorrido do foco atual; intervalos e tempo congelado não contam.
 */
export function calculateFocusSeconds(snapshot: SessionSnapshot, at: number): number {
  const effectiveAt =
    snapshot.frozenAt !== null ? Math.min(at, snapshot.frozenAt) : at;
  const advanced = advanceSession(snapshot, effectiveAt);
  if (advanced.completed || advanced.snapshot.phaseIndex >= advanced.snapshot.phases.length) {
    return advanced.snapshot.focusSeconds;
  }
  const phase = currentPhase(advanced.snapshot);
  if (phase !== 'foco') return advanced.snapshot.focusSeconds;
  const elapsedMs = Math.max(0, effectiveAt - advanced.snapshot.phaseStartedAt);
  const cappedMs = Math.min(elapsedMs, advanced.snapshot.phaseSeconds * 1000);
  return advanced.snapshot.focusSeconds + Math.floor(cappedMs / 1000);
}

export interface FreezeResult {
  snapshot: SessionSnapshot;
  transitions: number;
  completed: boolean;
  completedAt: number | null;
}

/** Congela o timer no instante atual (pausa de emergência). */
export function freezeSession(snapshot: SessionSnapshot, now: number): FreezeResult {
  if (snapshot.frozenAt !== null) {
    return { snapshot, transitions: 0, completed: false, completedAt: null };
  }
  const advanced = advanceSession(snapshot, now);
  if (advanced.completed) return advanced;
  return {
    ...advanced,
    snapshot: { ...advanced.snapshot, frozenAt: now, heartbeatAt: now },
  };
}

/** Retoma o timer congelado deslocando o início da fase pelo tempo congelado. */
export function resumeSession(snapshot: SessionSnapshot, now: number): SessionSnapshot {
  if (snapshot.frozenAt === null) return snapshot;
  const frozenDuration = Math.max(0, now - snapshot.frozenAt);
  return {
    ...snapshot,
    phaseStartedAt: snapshot.phaseStartedAt + frozenDuration,
    frozenAt: null,
    heartbeatAt: now,
  };
}

/** Cria o registro histórico de uma sessão finalizada. */
export function createRecordFromSnapshot(
  snapshot: SessionSnapshot,
  status: SessionStatus,
  endedAt: number,
  focusAt: number,
  id: string = createId('record'),
): SessionRecord {
  const record: SessionRecord = {
    id,
    disciplineId: snapshot.disciplineId,
    disciplineName: snapshot.disciplineName,
    localDate: snapshot.localDate,
    startedAt: snapshot.startedAt,
    endedAt,
    focusSeconds: calculateFocusSeconds(snapshot, focusAt),
    status,
  };
  if (snapshot.subtopicId && snapshot.subtopicName) {
    record.subtopicId = snapshot.subtopicId;
    record.subtopicName = snapshot.subtopicName;
  }
  return record;
}

export interface FinishSessionResult {
  record: SessionRecord;
  transitions: number;
  completed: boolean;
}

/**
 * Encerramento manual: gera registro interrompido com o foco parcial já
 * decorrido. Se o último bloco terminou no mesmo instante, conclui.
 */
export function finishSessionManually(
  snapshot: SessionSnapshot,
  now: number,
  id?: string,
): FinishSessionResult {
  const isFrozen = snapshot.frozenAt !== null;
  const effectiveNow = isFrozen ? (snapshot.frozenAt as number) : now;
  const advanced = advanceSession(snapshot, effectiveNow);
  if (advanced.completed && advanced.completedAt !== null && !isFrozen) {
    return {
      record: createRecordFromSnapshot(advanced.snapshot, 'concluida', advanced.completedAt, advanced.completedAt, id),
      transitions: advanced.transitions,
      completed: true,
    };
  }
  return {
    record: createRecordFromSnapshot(advanced.snapshot, 'interrompida', now, effectiveNow, id),
    transitions: advanced.transitions,
    completed: false,
  };
}

/** Cria o registro concluído a partir de um avanço automático que terminou. */
export function completeSessionFromAdvance(
  advanced: TimerAdvanceResult,
  now: number,
  id?: string,
): SessionRecord {
  const completedAt = advanced.completedAt ?? now;
  return createRecordFromSnapshot(advanced.snapshot, 'concluida', completedAt, completedAt, id);
}

/**
 * Recuperação após recarregar: um snapshot ativo vira sessão interrompida,
 * usando o foco acumulado até o último heartbeat salvo.
 */
export function recoverInterruptedSession(
  snapshot: SessionSnapshot,
  id?: string,
): SessionRecord {
  const at = Math.max(snapshot.startedAt, snapshot.heartbeatAt);
  return createRecordFromSnapshot(snapshot, 'interrompida', at, at, id);
}
