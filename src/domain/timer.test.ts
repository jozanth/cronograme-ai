import { describe, expect, it } from 'vitest';
import {
  advanceSession,
  calculateFocusSeconds,
  createBlockRecord,
  createSessionSnapshot,
  currentDisplayBlock,
  currentPhase,
  currentPhaseSeconds,
  displayBlockIndex,
  finishSessionManually,
  focusBlockProgress,
  freezeSession,
  getPendingPhase,
  getPhaseProgress,
  getRemainingSeconds,
  isWaitingForNextBlock,
  phaseSequence,
  recoverInterruptedSession,
  resumeSession,
  startPendingPhase,
} from './timer';
import type { SessionBlockPlan, TimerPreset } from './types';

const NOW = new Date(2026, 11, 22, 10, 0, 0).getTime();
const CRONOGRAMA = { id: 'c1', name: 'Faculdade' };

function plan(
  disciplineId: string,
  disciplineName: string,
  focusSeconds: number,
  subtopic?: { id: string; name: string },
): SessionBlockPlan {
  const block: SessionBlockPlan = { disciplineId, disciplineName, focusSeconds };
  if (subtopic) {
    block.subtopicId = subtopic.id;
    block.subtopicName = subtopic.name;
  }
  return block;
}

function snapshotWith(
  blocks: SessionBlockPlan[],
  options: {
    breakSeconds?: number;
    preset?: TimerPreset;
    now?: number;
    id?: string;
  } = {},
) {
  return createSessionSnapshot({
    cronograma: CRONOGRAMA,
    blocks,
    preset: options.preset ?? { focusMinutes: 2, breakMinutes: 1, pauses: Math.max(0, blocks.length - 1) },
    breakSeconds: options.breakSeconds ?? 60,
    now: options.now ?? NOW,
    id: options.id ?? 'session-1',
  });
}

const twoBlocks = () => [
  plan('d1', 'Matemática', 120),
  plan('d2', 'Física', 120),
];

describe('sequência de fases e snapshot inicial', () => {
  it('gera N intervalos e N + 1 focos para 0, 1 e 2 pausas', () => {
    expect(phaseSequence(0)).toEqual(['foco']);
    expect(phaseSequence(1)).toEqual(['foco', 'intervalo', 'foco']);
    expect(phaseSequence(2)).toEqual(['foco', 'intervalo', 'foco', 'intervalo', 'foco']);
  });

  it('não gera fases para quantidade de pausas inválida', () => {
    expect(phaseSequence(-1)).toEqual([]);
    expect(phaseSequence(1.5)).toEqual([]);
    expect(phaseSequence(Number.NaN)).toEqual([]);
  });

  it('cria o snapshot inicial com cronograma, blocos, fase de foco e preset confirmado', () => {
    const blocks = twoBlocks();
    const preset = { focusMinutes: 2, breakMinutes: 1, pauses: 1 };
    const snapshot = snapshotWith(blocks, { preset });
    expect(snapshot).toMatchObject({
      id: 'session-1',
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      localDate: '2026-12-22',
      startedAt: NOW,
      preset,
      breakSeconds: 60,
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 0,
      phaseStartedAt: NOW,
      focusSeconds: 0,
      frozenAt: null,
      heartbeatAt: NOW,
      finished: false,
    });
    expect(snapshot.blocks).toEqual(blocks);
    expect(snapshot.blocks).not.toBe(blocks);
    expect(snapshot.blocks[0]).not.toBe(blocks[0]);
  });
});

describe('motor de timer baseado em timestamps', () => {
  it('conta foco, intervalo e foco com espera manual e conclui automaticamente no último bloco', () => {
    const blocks = twoBlocks();
    const snapshot = snapshotWith(blocks);

    const beforeEnd = advanceSession(snapshot, NOW + 119_000);
    expect(beforeEnd.transitions).toBe(0);
    expect(beforeEnd.completed).toBe(false);
    expect(beforeEnd.completedRecords).toEqual([]);
    expect(getRemainingSeconds(beforeEnd.snapshot, NOW + 119_000)).toBe(1);
    expect(getPhaseProgress(beforeEnd.snapshot, NOW + 119_000)).toEqual({
      elapsedSeconds: 119,
      totalSeconds: 120,
      remainingSeconds: 1,
    });

    const focusEnd = advanceSession(snapshot, NOW + 120_000);
    expect(focusEnd.transitions).toBe(1);
    expect(focusEnd.completed).toBe(false);
    expect(focusEnd.snapshot.phase).toBe('intervalo');
    expect(focusEnd.snapshot.pendingPhase).toBe('intervalo');
    expect(getPendingPhase(focusEnd.snapshot)).toBe('intervalo');
    expect(isWaitingForNextBlock(focusEnd.snapshot)).toBe(true);
    expect(currentPhase(focusEnd.snapshot)).toBeNull();
    expect(focusEnd.snapshot.blockIndex).toBe(0);
    expect(focusEnd.snapshot.focusSeconds).toBe(120);
    expect(getRemainingSeconds(focusEnd.snapshot, NOW + 120_000)).toBe(60);
    expect(currentPhaseSeconds(focusEnd.snapshot)).toBe(60);
    expect(focusBlockProgress(focusEnd.snapshot)).toEqual({ current: 2, total: 2 });
    expect(currentDisplayBlock(focusEnd.snapshot)).toEqual(blocks[1]);
    expect(displayBlockIndex(focusEnd.snapshot)).toBe(1);
    expect(focusEnd.completedRecords).toEqual([
      {
        id: 'record_session-1_0',
        cronogramaId: 'c1',
        cronogramaName: 'Faculdade',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: '2026-12-22',
        startedAt: NOW,
        endedAt: NOW + 120_000,
        focusSeconds: 120,
        status: 'concluida',
        sessionId: 'session-1',
        blockIndex: 0,
      },
    ]);

    // Enquanto aguarda o início manual, o tempo não corre nem gera registros.
    const waiting = advanceSession(focusEnd.snapshot, NOW + 10_000_000);
    expect(waiting.transitions).toBe(0);
    expect(waiting.completed).toBe(false);
    expect(waiting.completedRecords).toEqual([]);
    expect(waiting.snapshot.pendingPhase).toBe('intervalo');
    expect(waiting.snapshot.focusSeconds).toBe(120);
    expect(getRemainingSeconds(waiting.snapshot, NOW + 10_000_000)).toBe(60);
    expect(currentPhase(waiting.snapshot)).toBeNull();

    const breakStarted = startPendingPhase(focusEnd.snapshot, NOW + 500_000);
    expect(breakStarted).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      blockIndex: 0,
      phaseStartedAt: NOW + 500_000,
      heartbeatAt: NOW + 500_000,
      focusSeconds: 120,
    });
    expect(currentPhase(breakStarted)).toBe('intervalo');
    expect(getRemainingSeconds(breakStarted, NOW + 500_000)).toBe(60);

    const breakEnd = advanceSession(breakStarted, NOW + 560_000);
    expect(breakEnd.transitions).toBe(1);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.completedRecords).toEqual([]);
    expect(breakEnd.snapshot.phase).toBe('foco');
    expect(breakEnd.snapshot.pendingPhase).toBe('foco');
    expect(breakEnd.snapshot.blockIndex).toBe(1);
    expect(breakEnd.snapshot.focusSeconds).toBe(120);
    expect(breakEnd.snapshot.phaseStartedAt).toBe(NOW + 560_000);
    expect(currentPhase(breakEnd.snapshot)).toBeNull();
    expect(getRemainingSeconds(breakEnd.snapshot, NOW + 560_000)).toBe(120);
    expect(currentPhaseSeconds(breakEnd.snapshot)).toBe(120);
    expect(currentDisplayBlock(breakEnd.snapshot)).toEqual(blocks[1]);
    expect(displayBlockIndex(breakEnd.snapshot)).toBe(1);
    expect(focusBlockProgress(breakEnd.snapshot)).toEqual({ current: 2, total: 2 });

    const focus2Started = startPendingPhase(breakEnd.snapshot, NOW + 700_000);
    expect(focus2Started).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 1,
      phaseStartedAt: NOW + 700_000,
      heartbeatAt: NOW + 700_000,
    });
    expect(currentPhase(focus2Started)).toBe('foco');

    const finished = advanceSession(focus2Started, NOW + 820_000);
    expect(finished.completed).toBe(true);
    expect(finished.transitions).toBe(1);
    expect(finished.completedAt).toBe(NOW + 820_000);
    expect(finished.snapshot.finished).toBe(true);
    expect(finished.snapshot.pendingPhase).toBeNull();
    expect(finished.snapshot.focusSeconds).toBe(240);
    expect(currentPhase(finished.snapshot)).toBeNull();
    expect(currentDisplayBlock(finished.snapshot)).toBeNull();
    expect(getRemainingSeconds(finished.snapshot, NOW + 820_000)).toBe(0);
    expect(finished.completedRecords).toHaveLength(1);
    expect(finished.completedRecords[0]).toMatchObject({
      id: 'record_session-1_1',
      blockIndex: 1,
      disciplineId: 'd2',
      disciplineName: 'Física',
      startedAt: NOW + 700_000,
      endedAt: NOW + 820_000,
      focusSeconds: 120,
      status: 'concluida',
    });
  });

  it('não avança além do próximo ponto de espera ao retomar de uma suspensão longa', () => {
    const snapshot = snapshotWith(twoBlocks());
    const result = advanceSession(snapshot, NOW + 10_000_000);
    expect(result.completed).toBe(false);
    expect(result.completedAt).toBeNull();
    expect(result.transitions).toBe(1);
    expect(result.snapshot.pendingPhase).toBe('intervalo');
    expect(result.snapshot.focusSeconds).toBe(120);
    expect(result.completedRecords).toHaveLength(1);
    expect(result.completedRecords[0]).toMatchObject({
      blockIndex: 0,
      focusSeconds: 120,
      endedAt: NOW + 120_000,
    });

    const intervalStarted = startPendingPhase(result.snapshot, NOW + 120_000);
    const breakResult = advanceSession(intervalStarted, NOW + 10_000_000);
    expect(breakResult.completed).toBe(false);
    expect(breakResult.transitions).toBe(1);
    expect(breakResult.completedRecords).toEqual([]);
    expect(breakResult.snapshot.pendingPhase).toBe('foco');
    expect(breakResult.snapshot.blockIndex).toBe(1);
    expect(breakResult.snapshot.focusSeconds).toBe(120);
  });

  it('aceita blocos com durações variáveis e intervalo próprio', () => {
    const snapshot = snapshotWith(
      [plan('d1', 'Matemática', 3600), plan('d2', 'Física', 1800)],
      { breakSeconds: 300 },
    );

    const firstEnd = advanceSession(snapshot, NOW + 3_600_000);
    expect(firstEnd.transitions).toBe(1);
    expect(firstEnd.completed).toBe(false);
    expect(firstEnd.snapshot.phase).toBe('intervalo');
    expect(firstEnd.snapshot.pendingPhase).toBe('intervalo');
    expect(getRemainingSeconds(firstEnd.snapshot, NOW + 3_600_000)).toBe(300);
    expect(currentPhaseSeconds(firstEnd.snapshot)).toBe(300);
    expect(firstEnd.completedRecords).toHaveLength(1);
    expect(firstEnd.completedRecords[0].focusSeconds).toBe(3600);

    const breakStarted = startPendingPhase(firstEnd.snapshot, NOW + 3_600_000);
    const breakEnd = advanceSession(breakStarted, NOW + 3_900_000);
    expect(breakEnd.transitions).toBe(1);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.completedRecords).toEqual([]);
    expect(breakEnd.snapshot.phase).toBe('foco');
    expect(breakEnd.snapshot.pendingPhase).toBe('foco');
    expect(breakEnd.snapshot.blockIndex).toBe(1);
    expect(getRemainingSeconds(breakEnd.snapshot, NOW + 3_900_000)).toBe(1800);
    expect(currentPhaseSeconds(breakEnd.snapshot)).toBe(1800);

    const secondFocus = startPendingPhase(breakEnd.snapshot, NOW + 3_900_000);
    const finished = advanceSession(secondFocus, NOW + 5_700_000);
    expect(finished.completed).toBe(true);
    expect(finished.completedAt).toBe(NOW + 5_700_000);
    expect(finished.snapshot.focusSeconds).toBe(5400);
    expect(finished.completedRecords).toHaveLength(1);
    expect(finished.completedRecords[0].focusSeconds).toBe(1800);
    expect(finished.completedRecords[0].disciplineId).toBe('d2');
    expect([...firstEnd.completedRecords, ...finished.completedRecords].map((record) => record.focusSeconds)).toEqual([
      3600, 1800,
    ]);
  });

  it('inicia o próximo bloco manualmente apenas quando há espera pendente', () => {
    const snapshot = snapshotWith(twoBlocks());
    expect(startPendingPhase(snapshot, NOW + 5_000)).toBe(snapshot);
    expect(getPendingPhase(snapshot)).toBeNull();
    expect(isWaitingForNextBlock(snapshot)).toBe(false);
  });

  it('aceita sessão com um único bloco de foco', () => {
    const single = snapshotWith([plan('d1', 'Matemática', 60)], { breakSeconds: 60 });
    expect(currentDisplayBlock(single)).toEqual(plan('d1', 'Matemática', 60));
    expect(focusBlockProgress(single)).toEqual({ current: 1, total: 1 });
    const result = advanceSession(single, NOW + 60_000);
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 60_000);
    expect(result.transitions).toBe(1);
    expect(result.snapshot.focusSeconds).toBe(60);
    expect(result.completedRecords).toHaveLength(1);
  });

  it('identifica bloco exibido e progresso durante foco e intervalo com três blocos', () => {
    const three = [
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
      plan('d3', 'Química', 60),
    ];
    const snapshot = snapshotWith(three, { breakSeconds: 60 });
    expect(focusBlockProgress(snapshot)).toEqual({ current: 1, total: 3 });
    expect(displayBlockIndex(snapshot)).toBe(0);

    const atFirstBreak = advanceSession(snapshot, NOW + 60_000).snapshot;
    expect(atFirstBreak.phase).toBe('intervalo');
    expect(displayBlockIndex(atFirstBreak)).toBe(1);
    expect(focusBlockProgress(atFirstBreak)).toEqual({ current: 2, total: 3 });
    expect(currentDisplayBlock(atFirstBreak)).toEqual(three[1]);

    const atSecondBreak = { ...atFirstBreak, phase: 'intervalo' as const, blockIndex: 1 };
    expect(displayBlockIndex(atSecondBreak)).toBe(2);
    expect(focusBlockProgress(atSecondBreak)).toEqual({ current: 3, total: 3 });
    expect(currentDisplayBlock(atSecondBreak)).toEqual(three[2]);
  });

  it('calcula o tempo líquido parcial e total excluindo intervalos, espera e tempo não iniciado', () => {
    const snapshot = snapshotWith(twoBlocks());
    expect(calculateFocusSeconds(snapshot, NOW + 59_999)).toBe(59);
    expect(calculateFocusSeconds(snapshot, NOW + 120_000)).toBe(120);
    expect(calculateFocusSeconds(snapshot, NOW + 170_000)).toBe(120);
    expect(calculateFocusSeconds(snapshot, NOW + 10_000_000)).toBe(120);

    const breakStarted = startPendingPhase(
      advanceSession(snapshot, NOW + 120_000).snapshot,
      NOW + 120_000,
    );
    expect(calculateFocusSeconds(breakStarted, NOW + 170_000)).toBe(120);
    const breakEnd = advanceSession(breakStarted, NOW + 180_000).snapshot;
    expect(breakEnd.pendingPhase).toBe('foco');
    expect(calculateFocusSeconds(breakEnd, NOW + 400_000)).toBe(120);

    const focusStarted = startPendingPhase(breakEnd, NOW + 180_000);
    expect(calculateFocusSeconds(focusStarted, NOW + 200_000)).toBe(140);
    expect(calculateFocusSeconds(focusStarted, NOW + 300_000)).toBe(240);
  });
});

describe('pausa de emergência (congelar e retomar)', () => {
  it('congela a contagem e exclui o período congelado do tempo líquido', () => {
    const snapshot = snapshotWith(twoBlocks());
    const frozen = freezeSession(snapshot, NOW + 30_000);
    expect(frozen.completed).toBe(false);
    expect(frozen.snapshot.frozenAt).toBe(NOW + 30_000);
    expect(frozen.snapshot.heartbeatAt).toBe(NOW + 30_000);
    expect(frozen.completedRecords).toEqual([]);

    const whileFrozen = advanceSession(frozen.snapshot, NOW + 300_000);
    expect(whileFrozen.transitions).toBe(0);
    expect(whileFrozen.completed).toBe(false);
    expect(whileFrozen.completedRecords).toEqual([]);
    expect(getRemainingSeconds(frozen.snapshot, NOW + 300_000)).toBe(90);
    expect(calculateFocusSeconds(frozen.snapshot, NOW + 300_000)).toBe(30);

    const resumed = resumeSession(frozen.snapshot, NOW + 120_000);
    expect(resumed.frozenAt).toBeNull();
    expect(resumed.phaseStartedAt).toBe(NOW + 90_000);
    expect(resumed.heartbeatAt).toBe(NOW + 120_000);
    expect(getRemainingSeconds(resumed, NOW + 120_000)).toBe(90);
    expect(calculateFocusSeconds(resumed, NOW + 120_000)).toBe(30);

    const atBoundary = advanceSession(resumed, NOW + 210_000);
    expect(atBoundary.transitions).toBe(1);
    expect(atBoundary.completed).toBe(false);
    expect(atBoundary.snapshot.phase).toBe('intervalo');
    expect(atBoundary.snapshot.focusSeconds).toBe(120);
    expect(atBoundary.completedRecords).toHaveLength(1);
    expect(atBoundary.completedRecords[0].focusSeconds).toBe(120);
  });

  it('não congela enquanto aguarda o início do próximo bloco', () => {
    const snapshot = snapshotWith(twoBlocks());
    const atBreakEnd = advanceSession(snapshot, NOW + 120_000).snapshot;
    const frozen = freezeSession(atBreakEnd, NOW + 130_000);
    expect(frozen.transitions).toBe(0);
    expect(frozen.completed).toBe(false);
    expect(frozen.completedRecords).toEqual([]);
    expect(frozen.snapshot).toBe(atBreakEnd);
    expect(frozen.snapshot.pendingPhase).toBe('intervalo');
    expect(frozen.snapshot.frozenAt).toBeNull();
  });

  it('congela durante intervalo e não congela duas vezes', () => {
    const snapshot = snapshotWith(twoBlocks());
    const atBreakEnd = advanceSession(snapshot, NOW + 120_000).snapshot;
    const breakStarted = startPendingPhase(atBreakEnd, NOW + 120_000);
    const frozenAtBreak = freezeSession(breakStarted, NOW + 130_000);
    expect(frozenAtBreak.transitions).toBe(0);
    expect(frozenAtBreak.completed).toBe(false);
    expect(frozenAtBreak.completedRecords).toEqual([]);
    expect(frozenAtBreak.snapshot.phase).toBe('intervalo');
    expect(frozenAtBreak.snapshot.pendingPhase).toBeNull();
    expect(frozenAtBreak.snapshot.blockIndex).toBe(0);
    expect(frozenAtBreak.snapshot.focusSeconds).toBe(120);
    expect(frozenAtBreak.snapshot.frozenAt).toBe(NOW + 130_000);
    expect(getRemainingSeconds(frozenAtBreak.snapshot, NOW + 500_000)).toBe(50);

    const again = freezeSession(frozenAtBreak.snapshot, NOW + 200_000);
    expect(again.snapshot.frozenAt).toBe(NOW + 130_000);
    expect(again.transitions).toBe(0);
    expect(again.completedRecords).toEqual([]);

    const resumed = resumeSession(frozenAtBreak.snapshot, NOW + 210_000);
    expect(resumed.phaseStartedAt).toBe(NOW + 200_000);
    expect(getRemainingSeconds(resumed, NOW + 210_000)).toBe(50);
    const breakEnd = advanceSession(resumed, NOW + 260_000);
    expect(breakEnd.transitions).toBe(1);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.completedRecords).toEqual([]);
    expect(breakEnd.snapshot.pendingPhase).toBe('foco');
    expect(breakEnd.snapshot.blockIndex).toBe(1);
  });

  it('não congela quando o último bloco acabou de terminar', () => {
    const single = snapshotWith([plan('d1', 'Matemática', 60)], { breakSeconds: 60 });
    const atEnd = freezeSession(single, NOW + 60_000);
    expect(atEnd.completed).toBe(true);
    expect(atEnd.snapshot.finished).toBe(true);
    expect(atEnd.snapshot.frozenAt).toBeNull();
    expect(atEnd.completedRecords).toHaveLength(1);
  });

  it('ignora retomada quando não está congelado', () => {
    const snapshot = snapshotWith(twoBlocks());
    expect(resumeSession(snapshot, NOW + 1000)).toBe(snapshot);
  });
});

describe('encerramento manual', () => {
  it('marca como interrompida e contabiliza o foco parcial do bloco em curso', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 120, { id: 's1', name: 'Álgebra' }),
      plan('d2', 'Física', 120),
    ]);
    const result = finishSessionManually(snapshot, NOW + 45_000);
    expect(result.completed).toBe(false);
    expect(result.transitions).toBe(0);
    expect(result.completedAt).toBeNull();
    expect(result.focusSeconds).toBe(45);
    expect(result.snapshot.heartbeatAt).toBe(NOW + 45_000);
    expect(result.records).toEqual([
      {
        id: 'record_session-1_0',
        cronogramaId: 'c1',
        cronogramaName: 'Faculdade',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        subtopicId: 's1',
        subtopicName: 'Álgebra',
        localDate: '2026-12-22',
        startedAt: NOW,
        endedAt: NOW + 45_000,
        focusSeconds: 45,
        status: 'interrompida',
        sessionId: 'session-1',
        blockIndex: 0,
      },
    ]);
  });

  it('cria registro com tempo zero ao interromper antes de qualquer foco', () => {
    const snapshot = snapshotWith(twoBlocks());
    const result = finishSessionManually(snapshot, NOW);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(0);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].focusSeconds).toBe(0);
    expect(result.records[0].status).toBe('interrompida');
    expect(result.records[0].endedAt).toBe(NOW);
  });

  it('não soma intervalo ao interromper durante uma pausa', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
    ]);
    const result = finishSessionManually(snapshot, NOW + 75_000);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(60);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
      startedAt: NOW,
      endedAt: NOW + 60_000,
    });
  });

  it('preserva blocos concluídos como concluída e interrompe apenas o bloco atual', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
      plan('d3', 'Química', 60),
    ]);
    const firstFocusEnd = advanceSession(snapshot, NOW + 60_000);
    expect(firstFocusEnd.snapshot.pendingPhase).toBe('intervalo');
    const breakStarted = startPendingPhase(firstFocusEnd.snapshot, NOW + 60_000);
    const breakEnd = advanceSession(breakStarted, NOW + 120_000);
    expect(breakEnd.snapshot.pendingPhase).toBe('foco');
    const secondFocus = startPendingPhase(breakEnd.snapshot, NOW + 120_000);

    const result = finishSessionManually(secondFocus, NOW + 150_000);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(90);
    // O bloco já concluído foi registrado na transição; o encerramento gera só o bloco em curso.
    expect(result.records.map((record) => record.blockIndex)).toEqual([1]);
    expect(result.records[0]).toMatchObject({
      status: 'interrompida',
      focusSeconds: 30,
      disciplineId: 'd2',
      startedAt: NOW + 120_000,
      endedAt: NOW + 150_000,
    });
    const allRecords = [...firstFocusEnd.completedRecords, ...result.records];
    expect(allRecords.map((record) => record.status)).toEqual(['concluida', 'interrompida']);
    expect(allRecords.map((record) => record.focusSeconds)).toEqual([60, 30]);
  });

  it('interrompe com foco zero ao encerrar exatamente no início do segundo bloco', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
    ]);
    const firstFocusEnd = advanceSession(snapshot, NOW + 60_000);
    const breakStarted = startPendingPhase(firstFocusEnd.snapshot, NOW + 60_000);
    const breakEnd = advanceSession(breakStarted, NOW + 120_000);
    const secondFocus = startPendingPhase(breakEnd.snapshot, NOW + 120_000);

    const result = finishSessionManually(secondFocus, NOW + 120_000);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(60);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      blockIndex: 1,
      status: 'interrompida',
      focusSeconds: 0,
      startedAt: NOW + 120_000,
      endedAt: NOW + 120_000,
    });
    expect(firstFocusEnd.completedRecords[0].status).toBe('concluida');
  });

  it('não cria registro ao encerrar enquanto aguarda o início do próximo bloco', () => {
    const snapshot = snapshotWith(twoBlocks());
    const atBreakStart = advanceSession(snapshot, NOW + 120_000).snapshot;
    expect(atBreakStart.pendingPhase).toBe('intervalo');

    const result = finishSessionManually(atBreakStart, NOW + 500_000);
    expect(result.completed).toBe(false);
    expect(result.transitions).toBe(0);
    expect(result.focusSeconds).toBe(120);
    expect(result.records).toEqual([]);
    expect(result.snapshot.pendingPhase).toBe('intervalo');
    expect(result.snapshot.heartbeatAt).toBe(NOW + 500_000);
  });

  it('conclui automaticamente quando o último bloco já terminou', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
    ]);
    const firstFocusEnd = advanceSession(snapshot, NOW + 60_000);
    const breakStarted = startPendingPhase(firstFocusEnd.snapshot, NOW + 60_000);
    const breakEnd = advanceSession(breakStarted, NOW + 120_000);
    const secondFocus = startPendingPhase(breakEnd.snapshot, NOW + 120_000);

    const result = finishSessionManually(secondFocus, NOW + 300_000);
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 180_000);
    expect(result.focusSeconds).toBe(120);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      blockIndex: 1,
      status: 'concluida',
      focusSeconds: 60,
      endedAt: NOW + 180_000,
    });
    expect(firstFocusEnd.completedRecords).toHaveLength(1);
  });

  it('não contabiliza tempo congelado ao encerrar durante a pausa de emergência', () => {
    const snapshot = snapshotWith(twoBlocks());
    const frozen = freezeSession(snapshot, NOW + 30_000).snapshot;
    const result = finishSessionManually(frozen, NOW + 200_000);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(30);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      focusSeconds: 30,
      endedAt: NOW + 200_000,
      status: 'interrompida',
    });
    expect(result.snapshot.heartbeatAt).toBe(NOW + 200_000);
  });

  it('atribui sesão que atravessa a meia-noite ao dia local de início', () => {
    const start = new Date(2026, 11, 22, 23, 50, 0).getTime();
    const snapshot = snapshotWith([plan('d1', 'Matemática', 3600)], {
      now: start,
      breakSeconds: 300,
    });
    expect(snapshot.localDate).toBe('2026-12-22');
    const result = advanceSession(snapshot, start + 60 * 60 * 1000);
    expect(result.completed).toBe(true);
    expect(result.completedRecords[0].localDate).toBe('2026-12-22');
    expect(new Date(result.completedRecords[0].endedAt).getDate()).toBe(23);
    expect(result.completedRecords[0].focusSeconds).toBe(3600);
  });
});

describe('recuperação de sessão ativa', () => {
  it('finaliza como interrompida no bloco em curso usando o último heartbeat', () => {
    const snapshot = snapshotWith(
      [plan('d1', 'Matemática', 60), plan('d2', 'Física', 60)],
      { breakSeconds: 30 },
    );
    const firstFocusEnd = advanceSession(snapshot, NOW + 60_000);
    const breakStarted = startPendingPhase(firstFocusEnd.snapshot, NOW + 60_000);
    const breakEnd = advanceSession(breakStarted, NOW + 90_000);
    const secondFocus = startPendingPhase(breakEnd.snapshot, NOW + 90_000);
    const withHeartbeat = { ...secondFocus, heartbeatAt: NOW + 105_000 };

    const result = recoverInterruptedSession(withHeartbeat);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(75);
    expect(result.snapshot.heartbeatAt).toBe(NOW + 105_000);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      blockIndex: 1,
      status: 'interrompida',
      focusSeconds: 15,
      disciplineId: 'd2',
      startedAt: NOW + 90_000,
      endedAt: NOW + 105_000,
    });
    const previousRecord = firstFocusEnd.completedRecords[0];
    expect(previousRecord).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
      endedAt: NOW + 60_000,
    });
  });

  it('finaliza durante a espera sem registrar o bloco ainda não iniciado', () => {
    const snapshot = snapshotWith(twoBlocks());
    const waiting = advanceSession(snapshot, NOW + 120_000).snapshot;
    expect(waiting.pendingPhase).toBe('intervalo');
    const withHeartbeat = { ...waiting, heartbeatAt: NOW + 500_000 };

    const result = recoverInterruptedSession(withHeartbeat);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(120);
    expect(result.records).toEqual([]);
    expect(result.snapshot.pendingPhase).toBe('intervalo');
    expect(result.snapshot.heartbeatAt).toBe(NOW + 500_000);
  });

  it('finaliza como interrompida durante o primeiro bloco de foco', () => {
    const snapshot = snapshotWith(twoBlocks());
    const result = recoverInterruptedSession({ ...snapshot, heartbeatAt: NOW + 20_000 });
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(20);
    expect(result.records).toEqual([
      expect.objectContaining({
        blockIndex: 0,
        status: 'interrompida',
        focusSeconds: 20,
        startedAt: NOW,
        endedAt: NOW + 20_000,
      }),
    ]);
  });

  it('não cria registro de intervalo ao recuperar durante uma pausa', () => {
    const snapshot = snapshotWith(
      [plan('d1', 'Matemática', 60), plan('d2', 'Física', 60)],
      { breakSeconds: 60 },
    );
    const firstFocusEnd = advanceSession(snapshot, NOW + 60_000);
    const breakStarted = startPendingPhase(firstFocusEnd.snapshot, NOW + 60_000);
    const result = recoverInterruptedSession({ ...breakStarted, heartbeatAt: NOW + 75_000 });
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(60);
    expect(result.records).toEqual([]);
    expect(firstFocusEnd.completedRecords[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
    });
  });

  it('recupera snapshot congelado sem contar o tempo congelado', () => {
    const snapshot = snapshotWith(twoBlocks());
    const frozen = freezeSession(snapshot, NOW + 30_000).snapshot;
    const withHeartbeat = { ...frozen, heartbeatAt: NOW + 90_000 };
    const result = recoverInterruptedSession(withHeartbeat);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(30);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      status: 'interrompida',
      focusSeconds: 30,
      endedAt: NOW + 30_000,
    });
  });

  it('conclui sessão cujo heartbeat já passou do fim do último bloco', () => {
    const snapshot = snapshotWith([plan('d1', 'Matemática', 60)], { breakSeconds: 60 });
    const result = recoverInterruptedSession({ ...snapshot, heartbeatAt: NOW + 120_000 });
    expect(result.completed).toBe(true);
    expect(result.focusSeconds).toBe(60);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      status: 'concluida',
      focusSeconds: 60,
      endedAt: NOW + 60_000,
    });
  });

  it('gera registros determinísticos e únicos por bloco', () => {
    const snapshot = snapshotWith(twoBlocks());
    const input = { ...snapshot, heartbeatAt: NOW + 150_000 };
    const first = recoverInterruptedSession(input);
    const second = recoverInterruptedSession(input);
    expect(second.records).toEqual(first.records);
    const keys = new Set(
      first.records.map((record) => `${record.sessionId}:${record.blockIndex}`),
    );
    expect(keys.size).toBe(first.records.length);
  });
});

describe('preferência global de transição Manual/Automático', () => {
  it('no modo Automático percorre foco, intervalo e próximo foco sem espera', () => {
    const blocks = twoBlocks();
    const snapshot = snapshotWith(blocks);

    const atFocusEnd = advanceSession(snapshot, NOW + 120_000, 'automatic');
    expect(atFocusEnd.transitions).toBe(1);
    expect(atFocusEnd.completed).toBe(false);
    expect(atFocusEnd.snapshot).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      blockIndex: 0,
      phaseStartedAt: NOW + 120_000,
      focusSeconds: 120,
    });
    expect(getPendingPhase(atFocusEnd.snapshot)).toBeNull();
    expect(isWaitingForNextBlock(atFocusEnd.snapshot)).toBe(false);
    expect(currentPhase(atFocusEnd.snapshot)).toBe('intervalo');
    expect(getRemainingSeconds(atFocusEnd.snapshot, NOW + 150_000)).toBe(30);
    expect(atFocusEnd.completedRecords).toHaveLength(1);
    expect(atFocusEnd.completedRecords[0]).toMatchObject({
      blockIndex: 0,
      focusSeconds: 120,
      status: 'concluida',
      endedAt: NOW + 120_000,
    });

    const atBreakEnd = advanceSession(snapshot, NOW + 180_000, 'automatic');
    expect(atBreakEnd.transitions).toBe(2);
    expect(atBreakEnd.completed).toBe(false);
    expect(atBreakEnd.snapshot).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 1,
      phaseStartedAt: NOW + 180_000,
      focusSeconds: 120,
    });
    expect(isWaitingForNextBlock(atBreakEnd.snapshot)).toBe(false);
    expect(currentPhase(atBreakEnd.snapshot)).toBe('foco');
    expect(currentDisplayBlock(atBreakEnd.snapshot)).toEqual(blocks[1]);
    expect(focusBlockProgress(atBreakEnd.snapshot)).toEqual({ current: 2, total: 2 });
    expect(getRemainingSeconds(atBreakEnd.snapshot, NOW + 180_000)).toBe(120);
    expect(atBreakEnd.completedRecords).toHaveLength(1);
    expect(atBreakEnd.completedRecords[0].blockIndex).toBe(0);

    const finished = advanceSession(atBreakEnd.snapshot, NOW + 300_000, 'automatic');
    expect(finished.transitions).toBe(1);
    expect(finished.completed).toBe(true);
    expect(finished.completedAt).toBe(NOW + 300_000);
    expect(finished.snapshot.finished).toBe(true);
    expect(finished.snapshot.focusSeconds).toBe(240);
    expect(finished.completedRecords).toEqual([
      expect.objectContaining({
        blockIndex: 1,
        disciplineId: 'd2',
        startedAt: NOW + 180_000,
        endedAt: NOW + 300_000,
        focusSeconds: 120,
        status: 'concluida',
      }),
    ]);
  });

  it('percorre vários blocos vencidos em uma suspensão longa e gera um registro por bloco', () => {
    const snapshot = snapshotWith(twoBlocks());
    const result = advanceSession(snapshot, NOW + 10_000_000, 'automatic');
    expect(result.transitions).toBe(3);
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 300_000);
    expect(result.snapshot.finished).toBe(true);
    expect(result.snapshot.focusSeconds).toBe(240);
    expect(result.completedRecords.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(result.completedRecords.map((record) => record.startedAt)).toEqual([
      NOW,
      NOW + 180_000,
    ]);
    expect(result.completedRecords.map((record) => record.endedAt)).toEqual([
      NOW + 120_000,
      NOW + 300_000,
    ]);
    expect(result.completedRecords.every((record) => record.status === 'concluida')).toBe(true);
  });

  it('respeita durações variáveis e intervalo próprio no modo Automático', () => {
    const snapshot = snapshotWith(
      [plan('d1', 'Matemática', 3600), plan('d2', 'Física', 1800)],
      { breakSeconds: 300 },
    );
    const result = advanceSession(snapshot, NOW + 5_700_000 + 10_000, 'automatic');
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 5_700_000);
    expect(result.transitions).toBe(3);
    expect(result.snapshot.focusSeconds).toBe(5400);
    expect(
      result.completedRecords.map((record) => ({
        blockIndex: record.blockIndex,
        focusSeconds: record.focusSeconds,
        disciplineId: record.disciplineId,
        startedAt: record.startedAt,
        endedAt: record.endedAt,
      })),
    ).toEqual([
      {
        blockIndex: 0,
        focusSeconds: 3600,
        disciplineId: 'd1',
        startedAt: NOW,
        endedAt: NOW + 3_600_000,
      },
      {
        blockIndex: 1,
        focusSeconds: 1800,
        disciplineId: 'd2',
        startedAt: NOW + 3_900_000,
        endedAt: NOW + 5_700_000,
      },
    ]);
  });

  it('mantém a espera já aberta ao receber a preferência Automático e só avança após o início manual', () => {
    const snapshot = snapshotWith(twoBlocks());
    const waiting = advanceSession(snapshot, NOW + 120_000).snapshot;
    expect(waiting.pendingPhase).toBe('intervalo');

    const kept = advanceSession(waiting, NOW + 10_000_000, 'automatic');
    expect(kept.transitions).toBe(0);
    expect(kept.completed).toBe(false);
    expect(kept.completedRecords).toEqual([]);
    expect(kept.snapshot.pendingPhase).toBe('intervalo');
    expect(kept.snapshot.phase).toBe('intervalo');
    expect(kept.snapshot.focusSeconds).toBe(120);
    expect(getPendingPhase(kept.snapshot)).toBe('intervalo');
    expect(isWaitingForNextBlock(kept.snapshot)).toBe(true);
    expect(getRemainingSeconds(kept.snapshot, NOW + 10_000_000)).toBe(60);

    const started = startPendingPhase(kept.snapshot, NOW + 10_000_000);
    expect(started).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      phaseStartedAt: NOW + 10_000_000,
    });

    const breakEnd = advanceSession(started, NOW + 10_000_000 + 60_000, 'automatic');
    expect(breakEnd.transitions).toBe(1);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.snapshot).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 1,
      phaseStartedAt: NOW + 10_000_000 + 60_000,
    });
    expect(breakEnd.completedRecords).toEqual([]);

    const finished = advanceSession(
      breakEnd.snapshot,
      NOW + 10_000_000 + 60_000 + 120_000,
      'automatic',
    );
    expect(finished.completed).toBe(true);
    expect(finished.completedAt).toBe(NOW + 10_000_000 + 180_000);
    expect(finished.completedRecords).toHaveLength(1);
    expect(finished.completedRecords[0]).toMatchObject({
      blockIndex: 1,
      startedAt: NOW + 10_000_000 + 60_000,
      endedAt: NOW + 10_000_000 + 180_000,
      focusSeconds: 120,
    });
  });

  it('troca de Automático para Manual durante um bloco em contagem só entra em espera no término', () => {
    const snapshot = snapshotWith(twoBlocks());
    const duringFocus = advanceSession(snapshot, NOW + 30_000, 'automatic');
    expect(duringFocus.transitions).toBe(0);
    expect(duringFocus.snapshot.pendingPhase).toBeNull();
    expect(duringFocus.snapshot.phase).toBe('foco');

    const atFocusEnd = advanceSession(duringFocus.snapshot, NOW + 120_000, 'manual');
    expect(atFocusEnd.transitions).toBe(1);
    expect(atFocusEnd.completed).toBe(false);
    expect(atFocusEnd.snapshot).toMatchObject({
      phase: 'intervalo',
      pendingPhase: 'intervalo',
      blockIndex: 0,
      phaseStartedAt: NOW + 120_000,
      focusSeconds: 120,
    });
    expect(isWaitingForNextBlock(atFocusEnd.snapshot)).toBe(true);
    expect(atFocusEnd.completedRecords).toHaveLength(1);

    const whileWaiting = advanceSession(atFocusEnd.snapshot, NOW + 180_000, 'manual');
    expect(whileWaiting.transitions).toBe(0);
    expect(whileWaiting.snapshot.pendingPhase).toBe('intervalo');
  });

  it('troca de Manual para Automático durante um bloco em contagem inicia o próximo bloco no término', () => {
    const snapshot = snapshotWith(twoBlocks());
    const duringFocus = advanceSession(snapshot, NOW + 30_000, 'manual');
    expect(duringFocus.transitions).toBe(0);
    expect(duringFocus.snapshot.pendingPhase).toBeNull();

    const atFocusEnd = advanceSession(duringFocus.snapshot, NOW + 120_000, 'automatic');
    expect(atFocusEnd.transitions).toBe(1);
    expect(atFocusEnd.snapshot).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      phaseStartedAt: NOW + 120_000,
    });
    expect(isWaitingForNextBlock(atFocusEnd.snapshot)).toBe(false);
  });

  it('calcula foco líquido, congela e encerra considerando o avanço automático', () => {
    const snapshot = snapshotWith(twoBlocks());
    expect(calculateFocusSeconds(snapshot, NOW + 150_000, 'automatic')).toBe(120);
    expect(calculateFocusSeconds(snapshot, NOW + 200_000, 'automatic')).toBe(140);
    expect(calculateFocusSeconds(snapshot, NOW + 200_000, 'manual')).toBe(120);

    const frozen = freezeSession(snapshot, NOW + 200_000, 'automatic');
    expect(frozen.completed).toBe(false);
    expect(frozen.snapshot).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 1,
      focusSeconds: 120,
      frozenAt: NOW + 200_000,
      phaseStartedAt: NOW + 180_000,
    });
    expect(frozen.completedRecords).toHaveLength(1);
    expect(frozen.completedRecords[0].blockIndex).toBe(0);
    expect(getRemainingSeconds(frozen.snapshot, NOW + 500_000)).toBe(100);
    expect(calculateFocusSeconds(frozen.snapshot, NOW + 500_000, 'automatic')).toBe(140);

    const resumed = resumeSession(frozen.snapshot, NOW + 250_000);
    expect(getRemainingSeconds(resumed, NOW + 250_000)).toBe(100);
    expect(calculateFocusSeconds(resumed, NOW + 250_000, 'automatic')).toBe(140);

    const finished = finishSessionManually(snapshot, NOW + 200_000, 'automatic');
    expect(finished.completed).toBe(false);
    expect(finished.transitions).toBe(2);
    expect(finished.focusSeconds).toBe(140);
    expect(finished.records.map((record) => record.status)).toEqual([
      'concluida',
      'interrompida',
    ]);
    expect(finished.records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(finished.records[1]).toMatchObject({
      focusSeconds: 20,
      startedAt: NOW + 180_000,
      endedAt: NOW + 200_000,
      status: 'interrompida',
    });
  });

  it('recupera snapshot no modo Automático avançando blocos vencidos até o heartbeat', () => {
    const snapshot = snapshotWith(twoBlocks());
    const partial = recoverInterruptedSession(
      { ...snapshot, heartbeatAt: NOW + 200_000 },
      'automatic',
    );
    expect(partial.completed).toBe(false);
    expect(partial.focusSeconds).toBe(140);
    expect(partial.records.map((record) => record.status)).toEqual([
      'concluida',
      'interrompida',
    ]);
    expect(partial.records.map((record) => record.focusSeconds)).toEqual([120, 20]);

    const completed = recoverInterruptedSession(
      { ...snapshot, heartbeatAt: NOW + 300_000 },
      'automatic',
    );
    expect(completed.completed).toBe(true);
    expect(completed.focusSeconds).toBe(240);
    expect(completed.records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(completed.records.every((record) => record.status === 'concluida')).toBe(true);

    const waiting = advanceSession(snapshot, NOW + 120_000).snapshot;
    const keptWaiting = recoverInterruptedSession(
      { ...waiting, heartbeatAt: NOW + 500_000 },
      'automatic',
    );
    expect(keptWaiting.completed).toBe(false);
    expect(keptWaiting.focusSeconds).toBe(120);
    expect(keptWaiting.records).toEqual([]);
    expect(keptWaiting.snapshot.pendingPhase).toBe('intervalo');
  });
});

describe('criação de registro de bloco', () => {
  it('inclui subtópico apenas quando presente e normaliza o foco', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60, { id: 's1', name: 'Álgebra' }),
      plan('d2', 'Física', 60),
    ]);
    const withSubtopic = createBlockRecord(snapshot, 0, 'concluida', 10, 20, 30.9);
    expect(withSubtopic).toMatchObject({
      id: 'record_session-1_0',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      focusSeconds: 30,
      status: 'concluida',
      sessionId: 'session-1',
      blockIndex: 0,
    });

    const without = createBlockRecord(snapshot, 1, 'interrompida', 30, 40, -5);
    expect(without.subtopicId).toBeUndefined();
    expect(without.subtopicName).toBeUndefined();
    expect(without.focusSeconds).toBe(0);
    expect(without.id).toBe('record_session-1_1');
  });
});
