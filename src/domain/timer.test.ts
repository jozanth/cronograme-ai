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
  getPhaseProgress,
  getRemainingSeconds,
  phaseSequence,
  recoverInterruptedSession,
  resumeSession,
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
  it('conta foco, intervalo e foco e conclui automaticamente no fim do último bloco', () => {
    const snapshot = snapshotWith(twoBlocks());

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
    expect(focusEnd.snapshot.blockIndex).toBe(0);
    expect(focusEnd.snapshot.focusSeconds).toBe(120);
    expect(getRemainingSeconds(focusEnd.snapshot, NOW + 120_000)).toBe(60);
    expect(currentPhaseSeconds(focusEnd.snapshot)).toBe(60);
    expect(focusBlockProgress(focusEnd.snapshot)).toEqual({ current: 2, total: 2 });
    expect(currentDisplayBlock(focusEnd.snapshot)).toEqual(twoBlocks()[1]);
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

    const breakEnd = advanceSession(focusEnd.snapshot, NOW + 180_000);
    expect(breakEnd.transitions).toBe(1);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.snapshot.phase).toBe('foco');
    expect(breakEnd.snapshot.blockIndex).toBe(1);
    expect(breakEnd.snapshot.focusSeconds).toBe(120);
    expect(breakEnd.snapshot.phaseStartedAt).toBe(NOW + 180_000);
    expect(breakEnd.completedRecords).toEqual([]);
    expect(currentDisplayBlock(breakEnd.snapshot)).toEqual(twoBlocks()[1]);
    expect(displayBlockIndex(breakEnd.snapshot)).toBe(1);
    expect(focusBlockProgress(breakEnd.snapshot)).toEqual({ current: 2, total: 2 });

    const finished = advanceSession(snapshot, NOW + 300_000);
    expect(finished.completed).toBe(true);
    expect(finished.transitions).toBe(3);
    expect(finished.completedAt).toBe(NOW + 300_000);
    expect(finished.snapshot.finished).toBe(true);
    expect(finished.snapshot.focusSeconds).toBe(240);
    expect(currentPhase(finished.snapshot)).toBeNull();
    expect(currentDisplayBlock(finished.snapshot)).toBeNull();
    expect(getRemainingSeconds(finished.snapshot, NOW + 300_000)).toBe(0);
    expect(finished.completedRecords.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(finished.completedRecords.map((record) => record.id)).toEqual([
      'record_session-1_0',
      'record_session-1_1',
    ]);
    expect(finished.completedRecords.every((record) => record.status === 'concluida')).toBe(true);
    expect(finished.completedRecords[1]).toMatchObject({
      disciplineId: 'd2',
      disciplineName: 'Física',
      startedAt: NOW + 180_000,
      endedAt: NOW + 300_000,
      focusSeconds: 120,
    });
  });

  it('avança várias fases de uma vez ao retomar de uma suspensão longa', () => {
    const snapshot = snapshotWith(twoBlocks());
    const result = advanceSession(snapshot, NOW + 10_000_000);
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 300_000);
    expect(result.transitions).toBe(3);
    expect(result.snapshot.focusSeconds).toBe(240);
    expect(result.completedRecords).toHaveLength(2);
    expect(result.completedRecords.map((record) => record.focusSeconds)).toEqual([120, 120]);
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
    expect(getRemainingSeconds(firstEnd.snapshot, NOW + 3_600_000)).toBe(300);
    expect(currentPhaseSeconds(firstEnd.snapshot)).toBe(300);
    expect(firstEnd.completedRecords).toHaveLength(1);
    expect(firstEnd.completedRecords[0].focusSeconds).toBe(3600);

    const finished = advanceSession(snapshot, NOW + 3_600_000 + 300_000 + 1_800_000);
    expect(finished.completed).toBe(true);
    expect(finished.completedAt).toBe(NOW + 5_700_000);
    expect(finished.snapshot.focusSeconds).toBe(5400);
    expect(finished.completedRecords.map((record) => record.focusSeconds)).toEqual([3600, 1800]);
    expect(finished.completedRecords[1].disciplineId).toBe('d2');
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

  it('calcula o tempo líquido parcial e total excluindo intervalos', () => {
    const snapshot = snapshotWith(twoBlocks());
    expect(calculateFocusSeconds(snapshot, NOW + 59_999)).toBe(59);
    expect(calculateFocusSeconds(snapshot, NOW + 120_000)).toBe(120);
    expect(calculateFocusSeconds(snapshot, NOW + 170_000)).toBe(120);
    expect(calculateFocusSeconds(snapshot, NOW + 200_000)).toBe(140);
    expect(calculateFocusSeconds(snapshot, NOW + 400_000)).toBe(240);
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

  it('congela durante intervalo e não congela duas vezes', () => {
    const snapshot = snapshotWith(twoBlocks());
    const frozenAtBreak = freezeSession(snapshot, NOW + 130_000);
    expect(frozenAtBreak.transitions).toBe(1);
    expect(frozenAtBreak.snapshot.phase).toBe('intervalo');
    expect(frozenAtBreak.snapshot.blockIndex).toBe(0);
    expect(frozenAtBreak.snapshot.focusSeconds).toBe(120);
    expect(frozenAtBreak.snapshot.frozenAt).toBe(NOW + 130_000);
    expect(frozenAtBreak.completedRecords).toHaveLength(1);
    expect(getRemainingSeconds(frozenAtBreak.snapshot, NOW + 500_000)).toBe(50);

    const again = freezeSession(frozenAtBreak.snapshot, NOW + 200_000);
    expect(again.snapshot.frozenAt).toBe(NOW + 130_000);
    expect(again.transitions).toBe(0);
    expect(again.completedRecords).toEqual([]);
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
    const result = finishSessionManually(snapshot, NOW + 150_000);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(90);
    expect(result.records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(result.records.map((record) => record.status)).toEqual(['concluida', 'interrompida']);
    expect(result.records.map((record) => record.focusSeconds)).toEqual([60, 30]);
    expect(result.records[1]).toMatchObject({
      disciplineId: 'd2',
      startedAt: NOW + 120_000,
      endedAt: NOW + 150_000,
    });
  });

  it('interrompe com foco zero ao encerrar exatamente no início do segundo bloco', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
    ]);
    const result = finishSessionManually(snapshot, NOW + 120_000);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(60);
    expect(result.records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(result.records[0].status).toBe('concluida');
    expect(result.records[1].status).toBe('interrompida');
    expect(result.records[1].focusSeconds).toBe(0);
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

  it('conclui automaticamente quando o último bloco já terminou', () => {
    const snapshot = snapshotWith([
      plan('d1', 'Matemática', 60),
      plan('d2', 'Física', 60),
    ]);
    const result = finishSessionManually(snapshot, NOW + 300_000);
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 180_000);
    expect(result.focusSeconds).toBe(120);
    expect(result.records).toHaveLength(2);
    expect(result.records.every((record) => record.status === 'concluida')).toBe(true);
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
    const withHeartbeat = { ...snapshot, heartbeatAt: NOW + 105_000 };
    const result = recoverInterruptedSession(withHeartbeat);
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(75);
    expect(result.snapshot.heartbeatAt).toBe(NOW + 105_000);
    expect(result.records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(result.records.map((record) => record.status)).toEqual(['concluida', 'interrompida']);
    expect(result.records.map((record) => record.focusSeconds)).toEqual([60, 15]);
    expect(result.records[1]).toMatchObject({
      disciplineId: 'd2',
      startedAt: NOW + 90_000,
      endedAt: NOW + 105_000,
    });
    expect(result.records[0]).toMatchObject({
      disciplineId: 'd1',
      startedAt: NOW,
      endedAt: NOW + 60_000,
    });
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
    const result = recoverInterruptedSession({ ...snapshot, heartbeatAt: NOW + 75_000 });
    expect(result.completed).toBe(false);
    expect(result.focusSeconds).toBe(60);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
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
