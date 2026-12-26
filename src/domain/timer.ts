import { createId, localDate } from './time';
import {
  DEFAULT_BLOCK_TRANSITION_MODE,
  type BlockTransitionMode,
  type Cronograma,
  type SessionBlockPlan,
  type SessionPhaseKind,
  type SessionRecord,
  type SessionSnapshot,
  type SessionStatus,
  type TimerPreset,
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

/**
 * Próxima fase aguardando início manual, ou null quando a fase atual está em
 * andamento (ou a sessão já terminou). Tolera snapshots antigos sem o campo.
 */
export function getPendingPhase(snapshot: SessionSnapshot): SessionPhaseKind | null {
  if (snapshot.finished) return null;
  return snapshot.pendingPhase === 'foco' || snapshot.pendingPhase === 'intervalo'
    ? snapshot.pendingPhase
    : null;
}

/** Verdadeiro quando o snapshot aguarda o usuário iniciar o próximo bloco. */
export function isWaitingForNextBlock(snapshot: SessionSnapshot): boolean {
  return getPendingPhase(snapshot) !== null;
}

/** Fase em curso, ou null quando a sessão já terminou ou aguarda início manual. */
export function currentPhase(snapshot: SessionSnapshot): SessionPhaseKind | null {
  if (snapshot.finished || getPendingPhase(snapshot) !== null) return null;
  return snapshot.phase;
}

/** Bloco exibido no momento: o atual em foco ou o próximo durante o intervalo. */
export function currentDisplayBlock(snapshot: SessionSnapshot): SessionBlockPlan | null {
  if (snapshot.finished) return null;
  if (snapshot.phase === 'foco') {
    return snapshot.blocks[snapshot.blockIndex] ?? null;
  }
  return (
    snapshot.blocks[snapshot.blockIndex + 1] ??
    snapshot.blocks[snapshot.blockIndex] ??
    null
  );
}

/** Índice do bloco exibido (em foco ou o próximo durante o intervalo). */
export function displayBlockIndex(snapshot: SessionSnapshot): number {
  if (snapshot.phase === 'intervalo') {
    return Math.min(snapshot.blockIndex + 1, Math.max(0, snapshot.blocks.length - 1));
  }
  return snapshot.blockIndex;
}

/** Progresso dos blocos de foco: bloco atual/próximo (1..total) e total de blocos. */
export function focusBlockProgress(snapshot: SessionSnapshot): {
  current: number;
  total: number;
} {
  const total = snapshot.blocks.length;
  if (total === 0) return { current: 0, total: 0 };
  const rawCurrent = snapshot.phase === 'intervalo' ? snapshot.blockIndex + 2 : snapshot.blockIndex + 1;
  return { current: Math.max(1, Math.min(total, rawCurrent)), total };
}

/** Duração em segundos da fase em curso (ou da próxima fase em espera). */
export function currentPhaseSeconds(snapshot: SessionSnapshot): number {
  if (snapshot.finished) return 0;
  if (snapshot.phase === 'foco') {
    return snapshot.blocks[snapshot.blockIndex]?.focusSeconds ?? 0;
  }
  return snapshot.breakSeconds;
}

export interface StartSessionInput {
  cronograma: Pick<Cronograma, 'id' | 'name'>;
  blocks: SessionBlockPlan[];
  preset: TimerPreset;
  /** Duração em segundos dos intervalos entre blocos. */
  breakSeconds: number;
  now: number;
  id?: string;
  localDateValue?: string;
}

/** Cria o snapshot inicial de uma sessão ativa com seus blocos de foco. */
export function createSessionSnapshot(input: StartSessionInput): SessionSnapshot {
  const { cronograma, blocks, preset, breakSeconds, now } = input;
  return {
    id: input.id ?? createId('session'),
    cronogramaId: cronograma.id,
    cronogramaName: cronograma.name,
    localDate: input.localDateValue ?? localDate(now),
    startedAt: now,
    preset: { ...preset },
    blocks: blocks.map((block) => ({ ...block })),
    breakSeconds,
    phase: 'foco',
    pendingPhase: null,
    blockIndex: 0,
    phaseStartedAt: now,
    focusSeconds: 0,
    frozenAt: null,
    heartbeatAt: now,
    finished: false,
  };
}

/**
 * Inicia manualmente o próximo bloco que estava aguardando confirmação do
 * usuário, zerando a contagem a partir de `now`. Sem espera pendente retorna o
 * próprio snapshot (idempotente).
 */
export function startPendingPhase(snapshot: SessionSnapshot, now: number): SessionSnapshot {
  const pending = getPendingPhase(snapshot);
  if (pending === null) return snapshot;
  return {
    ...snapshot,
    phase: pending,
    pendingPhase: null,
    phaseStartedAt: now,
    heartbeatAt: now,
  };
}

interface CoreAdvanceResult {
  snapshot: SessionSnapshot;
  transitions: number;
  completed: boolean;
  completedAt: number | null;
  completedBlocks: Array<{
    blockIndex: number;
    startedAt: number;
    endedAt: number;
    focusSeconds: number;
  }>;
}

/**
 * Motor baseado em timestamps, sem gerar registros (núcleo puro). No modo
 * Manual avança no máximo até o próximo término de bloco e entra em espera
 * (`pendingPhase`); no modo Automático percorre todas as fases já vencidas até
 * encontrar uma em andamento ou concluir o último foco.
 */
function advanceCore(
  snapshot: SessionSnapshot,
  now: number,
  transitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): CoreAdvanceResult {
  const automatic = transitionMode === 'automatic';
  const next: SessionSnapshot = {
    ...snapshot,
    preset: { ...snapshot.preset },
    blocks: snapshot.blocks.map((block) => ({ ...block })),
  };

  if (next.finished) {
    next.heartbeatAt = now;
    return {
      snapshot: next,
      transitions: 0,
      completed: true,
      completedAt: next.phaseStartedAt,
      completedBlocks: [],
    };
  }

  if (getPendingPhase(next) !== null || next.frozenAt !== null) {
    next.heartbeatAt = now;
    return {
      snapshot: next,
      transitions: 0,
      completed: false,
      completedAt: null,
      completedBlocks: [],
    };
  }

  let transitions = 0;
  let completed = false;
  let completedAt: number | null = null;
  const completedBlocks: CoreAdvanceResult['completedBlocks'] = [];

  while (true) {
    const block = next.blocks[next.blockIndex];
    if (next.phase === 'foco' && !block) break;
    const durationSeconds =
      next.phase === 'foco' ? (block as SessionBlockPlan).focusSeconds : next.breakSeconds;
    const durationMs = durationSeconds * 1000;
    const elapsedMs = now - next.phaseStartedAt;
    if (elapsedMs < durationMs) break;

    const phaseEnd = next.phaseStartedAt + durationMs;
    transitions += 1;

    if (next.phase === 'foco') {
      const focusBlock = block as SessionBlockPlan;
      completedBlocks.push({
        blockIndex: next.blockIndex,
        startedAt: next.phaseStartedAt,
        endedAt: phaseEnd,
        focusSeconds: focusBlock.focusSeconds,
      });
      next.focusSeconds += focusBlock.focusSeconds;

      if (next.blockIndex >= next.blocks.length - 1) {
        next.finished = true;
        next.phase = 'foco';
        next.pendingPhase = null;
        next.phaseStartedAt = phaseEnd;
        completed = true;
        completedAt = phaseEnd;
        break;
      }

      next.phase = 'intervalo';
      next.pendingPhase = automatic ? null : 'intervalo';
      next.phaseStartedAt = phaseEnd;
      if (!automatic) break;
    } else {
      next.phase = 'foco';
      next.blockIndex += 1;
      next.pendingPhase = automatic ? null : 'foco';
      next.phaseStartedAt = phaseEnd;
      if (!automatic) break;
    }
  }

  next.heartbeatAt = now;
  return { snapshot: next, transitions, completed, completedAt, completedBlocks };
}

/** Cria o registro de um bloco de foco a partir do snapshot da sessão. */
export function createBlockRecord(
  snapshot: SessionSnapshot,
  blockIndex: number,
  status: SessionStatus,
  startedAt: number,
  endedAt: number,
  focusSeconds: number,
): SessionRecord {
  const block = snapshot.blocks[blockIndex];
  const record: SessionRecord = {
    id: `record_${snapshot.id}_${blockIndex}`,
    cronogramaId: snapshot.cronogramaId,
    cronogramaName: snapshot.cronogramaName,
    disciplineId: block.disciplineId,
    disciplineName: block.disciplineName,
    localDate: snapshot.localDate,
    startedAt,
    endedAt,
    focusSeconds: Math.max(0, Math.floor(focusSeconds)),
    status,
    sessionId: snapshot.id,
    blockIndex,
  };
  if (block.subtopicId && block.subtopicName) {
    record.subtopicId = block.subtopicId;
    record.subtopicName = block.subtopicName;
  }
  return record;
}

export interface TimerAdvanceResult {
  snapshot: SessionSnapshot;
  /** Quantidade de fases concluídas neste avanço (pode ser > 1 no modo Automático). */
  transitions: number;
  /** Verdadeiro quando o último bloco de foco terminou. */
  completed: boolean;
  /** Instante exato do término automático, quando concluído. */
  completedAt: number | null;
  /** Registros `concluida` dos blocos de foco concluídos neste avanço. */
  completedRecords: SessionRecord[];
}

/**
 * Motor baseado em timestamps. No modo Manual avança até o próximo término de
 * bloco e entra em espera (`pendingPhase`); no modo Automático percorre as
 * fases vencidas até uma em andamento ou a conclusão. O último foco conclui
 * automaticamente em ambos os modos. Produz um registro `concluida` por bloco
 * de foco concluído. Se congelado ou aguardando início, não avança.
 */
export function advanceSession(
  snapshot: SessionSnapshot,
  now: number,
  transitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): TimerAdvanceResult {
  const advanced = advanceCore(snapshot, now, transitionMode);
  const completedRecords = advanced.completedBlocks.map((block) =>
    createBlockRecord(
      advanced.snapshot,
      block.blockIndex,
      'concluida',
      block.startedAt,
      block.endedAt,
      block.focusSeconds,
    ),
  );
  return {
    snapshot: advanced.snapshot,
    transitions: advanced.transitions,
    completed: advanced.completed,
    completedAt: advanced.completedAt,
    completedRecords,
  };
}

/** Segundos restantes arredondados para cima da fase atual. */
export function getRemainingSeconds(snapshot: SessionSnapshot, now: number): number {
  if (snapshot.finished) return 0;
  const durationSeconds = currentPhaseSeconds(snapshot);
  if (getPendingPhase(snapshot) !== null) return durationSeconds;
  const effectiveNow = snapshot.frozenAt ?? now;
  const elapsedMs = Math.max(0, effectiveNow - snapshot.phaseStartedAt);
  const remainingMs = Math.max(0, durationSeconds * 1000 - elapsedMs);
  return Math.ceil(remainingMs / 1000);
}

export interface PhaseProgress {
  elapsedSeconds: number;
  totalSeconds: number;
  remainingSeconds: number;
}

/** Progresso da fase atual para a barra de progresso. */
export function getPhaseProgress(snapshot: SessionSnapshot, now: number): PhaseProgress {
  if (snapshot.finished) {
    return { elapsedSeconds: 0, totalSeconds: 0, remainingSeconds: 0 };
  }
  const totalSeconds = currentPhaseSeconds(snapshot);
  if (getPendingPhase(snapshot) !== null) {
    return { elapsedSeconds: 0, totalSeconds, remainingSeconds: totalSeconds };
  }
  const effectiveNow = snapshot.frozenAt ?? now;
  const elapsedMs = Math.max(
    0,
    Math.min(totalSeconds * 1000, effectiveNow - snapshot.phaseStartedAt),
  );
  return {
    elapsedSeconds: Math.floor(elapsedMs / 1000),
    totalSeconds,
    remainingSeconds: getRemainingSeconds(snapshot, now),
  };
}

/**
 * Segundos de foco líquido acumulados até `at`: blocos concluídos mais o
 * trecho já decorrido do foco atual; intervalos, espera e tempo congelado não
 * contam.
 */
export function calculateFocusSeconds(
  snapshot: SessionSnapshot,
  at: number,
  transitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): number {
  const effectiveAt =
    snapshot.frozenAt !== null ? Math.min(at, snapshot.frozenAt) : at;
  const advanced = advanceCore(snapshot, effectiveAt, transitionMode);
  if (advanced.snapshot.finished) {
    return advanced.snapshot.focusSeconds;
  }
  if (getPendingPhase(advanced.snapshot) !== null) {
    return advanced.snapshot.focusSeconds;
  }
  if (advanced.snapshot.phase !== 'foco') {
    return advanced.snapshot.focusSeconds;
  }
  const blockSeconds = currentPhaseSeconds(advanced.snapshot);
  const elapsedMs = Math.max(0, effectiveAt - advanced.snapshot.phaseStartedAt);
  const cappedMs = Math.min(elapsedMs, blockSeconds * 1000);
  return advanced.snapshot.focusSeconds + Math.floor(cappedMs / 1000);
}

export interface FreezeResult {
  snapshot: SessionSnapshot;
  transitions: number;
  completed: boolean;
  completedAt: number | null;
  completedRecords: SessionRecord[];
}

/**
 * Congela o timer no instante atual (pausa de emergência). Indisponível
 * enquanto a sessão aguarda o início do próximo bloco; se o bloco terminar ao
 * acionar, registra a transição (espera no Manual ou avanço automático) sem
 * congelar.
 */
export function freezeSession(
  snapshot: SessionSnapshot,
  now: number,
  transitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): FreezeResult {
  if (snapshot.frozenAt !== null || getPendingPhase(snapshot) !== null) {
    return {
      snapshot,
      transitions: 0,
      completed: false,
      completedAt: null,
      completedRecords: [],
    };
  }
  const advanced = advanceSession(snapshot, now, transitionMode);
  if (advanced.completed || isWaitingForNextBlock(advanced.snapshot)) return advanced;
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

function partialFocusSeconds(snapshot: SessionSnapshot, effectiveNow: number): number {
  if (snapshot.phase !== 'foco' || getPendingPhase(snapshot) !== null) return 0;
  const blockSeconds = currentPhaseSeconds(snapshot);
  const elapsedMs = Math.max(0, effectiveNow - snapshot.phaseStartedAt);
  const cappedMs = Math.min(elapsedMs, blockSeconds * 1000);
  return Math.floor(cappedMs / 1000);
}

function buildInterruptionRecords(
  snapshot: SessionSnapshot,
  effectiveNow: number,
  endedAt: number,
): { records: SessionRecord[]; partialSeconds: number } {
  if (
    snapshot.finished ||
    getPendingPhase(snapshot) !== null ||
    snapshot.phase !== 'foco'
  ) {
    return { records: [], partialSeconds: 0 };
  }
  const partial = partialFocusSeconds(snapshot, effectiveNow);
  return {
    records: [
      createBlockRecord(
        snapshot,
        snapshot.blockIndex,
        'interrompida',
        snapshot.phaseStartedAt,
        endedAt,
        partial,
      ),
    ],
    partialSeconds: partial,
  };
}

export interface FinishSessionResult {
  /** Snapshot avançado até o encerramento (para exibição/testes). */
  snapshot: SessionSnapshot;
  /** Registros gerados na finalização (blocos concluídos no avanço + bloco interrompido). */
  records: SessionRecord[];
  transitions: number;
  completed: boolean;
  completedAt: number | null;
  /** Foco líquido total da sessão até o encerramento. */
  focusSeconds: number;
}

/**
 * Encerramento manual: conclui se o último bloco já terminou; caso contrário
 * gera um registro `interrompida` para o bloco de foco em curso (inclusive zero
 * segundos). Durante intervalo ou espera de próximo bloco não gera registro.
 */
export function finishSessionManually(
  snapshot: SessionSnapshot,
  now: number,
  transitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): FinishSessionResult {
  const isFrozen = snapshot.frozenAt !== null;
  const effectiveNow = isFrozen ? (snapshot.frozenAt as number) : now;
  const advanced = advanceSession(snapshot, effectiveNow, transitionMode);
  if (advanced.completed) {
    return {
      snapshot: advanced.snapshot,
      records: [...advanced.completedRecords],
      transitions: advanced.transitions,
      completed: true,
      completedAt: advanced.completedAt,
      focusSeconds: advanced.snapshot.focusSeconds,
    };
  }
  const interruption = buildInterruptionRecords(advanced.snapshot, effectiveNow, now);
  return {
    snapshot: { ...advanced.snapshot, heartbeatAt: now },
    records: [...advanced.completedRecords, ...interruption.records],
    transitions: advanced.transitions,
    completed: false,
    completedAt: null,
    focusSeconds: advanced.snapshot.focusSeconds + interruption.partialSeconds,
  };
}

export interface RecoverSessionResult {
  snapshot: SessionSnapshot;
  records: SessionRecord[];
  completed: boolean;
  focusSeconds: number;
}

/**
 * Recuperação após recarregar: o snapshot ativo vira sessão interrompida usando
 * o último heartbeat salvo. Blocos concluídos geram/preservam registros
 * `concluida`; o bloco de foco em curso gera `interrompida` com foco parcial.
 * Em espera (`pendingPhase`) ou em intervalo não há registro adicional nem
 * contagem do bloco não iniciado.
 */
export function recoverInterruptedSession(
  snapshot: SessionSnapshot,
  transitionMode: BlockTransitionMode = DEFAULT_BLOCK_TRANSITION_MODE,
): RecoverSessionResult {
  const effectiveNow =
    snapshot.frozenAt !== null
      ? snapshot.frozenAt
      : Math.max(snapshot.startedAt, snapshot.heartbeatAt);
  const advanced = advanceSession(snapshot, effectiveNow, transitionMode);
  if (advanced.completed) {
    return {
      snapshot: advanced.snapshot,
      records: [...advanced.completedRecords],
      completed: true,
      focusSeconds: advanced.snapshot.focusSeconds,
    };
  }
  const interruption = buildInterruptionRecords(advanced.snapshot, effectiveNow, effectiveNow);
  return {
    snapshot: { ...advanced.snapshot, heartbeatAt: effectiveNow },
    records: [...advanced.completedRecords, ...interruption.records],
    completed: false,
    focusSeconds: advanced.snapshot.focusSeconds + interruption.partialSeconds,
  };
}
