import { describe, expect, it } from 'vitest';
import {
  advanceSession,
  calculateFocusSeconds,
  completeSessionFromAdvance,
  createRecordFromSnapshot,
  createSessionSnapshot,
  currentPhase,
  finishSessionManually,
  focusBlockProgress,
  freezeSession,
  getPhaseProgress,
  getRemainingSeconds,
  phaseSequence,
  recoverInterruptedSession,
  resumeSession,
} from './timer';
import type { Discipline, Subtopic, TimerPreset } from './types';

const NOW = new Date(2026, 11, 22, 10, 0, 0).getTime();

function discipline(overrides: Partial<Discipline> = {}): Discipline {
  return {
    id: 'd1',
    name: 'Matemática',
    subtopicsEnabled: false,
    subtopics: [],
    timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function snapshotWith(
  preset: TimerPreset,
  options: { now?: number; subtopic?: Subtopic } = {},
) {
  const now = options.now ?? NOW;
  return createSessionSnapshot({
    discipline: discipline(),
    subtopic: options.subtopic,
    preset,
    now,
    id: 'sess-1',
  });
}

describe('sequência de fases e preset', () => {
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

  it('cria o snapshot inicial com a fase de foco e o preset confirmado', () => {
    const snapshot = snapshotWith({ focusMinutes: 25, breakMinutes: 5, pauses: 2 });
    expect(snapshot.phases).toEqual(['foco', 'intervalo', 'foco', 'intervalo', 'foco']);
    expect(snapshot.phaseIndex).toBe(0);
    expect(snapshot.phaseSeconds).toBe(25 * 60);
    expect(snapshot.phaseStartedAt).toBe(NOW);
    expect(snapshot.focusSeconds).toBe(0);
    expect(snapshot.frozenAt).toBeNull();
    expect(snapshot.localDate).toBe('2026-12-22');
    expect(snapshot.preset).toEqual({ focusMinutes: 25, breakMinutes: 5, pauses: 2 });
  });
});

describe('motor de timer baseado em timestamps', () => {
  const preset: TimerPreset = { focusMinutes: 2, breakMinutes: 1, pauses: 1 };

  it('conta foco, intervalo e foco e conclui automaticamente no fim do último foco', () => {
    const snapshot = snapshotWith(preset);

    const beforeEnd = advanceSession(snapshot, NOW + 119_000);
    expect(beforeEnd.transitions).toBe(0);
    expect(beforeEnd.completed).toBe(false);
    expect(getRemainingSeconds(beforeEnd.snapshot, NOW + 119_000)).toBe(1);
    expect(getPhaseProgress(beforeEnd.snapshot, NOW + 119_000)).toEqual({
      elapsedSeconds: 119,
      totalSeconds: 120,
      remainingSeconds: 1,
    });

    const focusEnd = advanceSession(snapshot, NOW + 120_000);
    expect(focusEnd.transitions).toBe(1);
    expect(focusEnd.completed).toBe(false);
    expect(focusEnd.snapshot.phaseIndex).toBe(1);
    expect(currentPhase(focusEnd.snapshot)).toBe('intervalo');
    expect(focusEnd.snapshot.focusSeconds).toBe(120);
    expect(focusEnd.snapshot.phaseSeconds).toBe(60);
    expect(getRemainingSeconds(focusEnd.snapshot, NOW + 120_000)).toBe(60);
    expect(focusBlockProgress(focusEnd.snapshot)).toEqual({ current: 1, total: 2 });

    const breakEnd = advanceSession(focusEnd.snapshot, NOW + 180_000);
    expect(breakEnd.transitions).toBe(1);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.snapshot.phaseIndex).toBe(2);
    expect(currentPhase(breakEnd.snapshot)).toBe('foco');
    expect(breakEnd.snapshot.focusSeconds).toBe(120);
    expect(breakEnd.snapshot.phaseSeconds).toBe(120);
    expect(focusBlockProgress(breakEnd.snapshot)).toEqual({ current: 2, total: 2 });

    const finished = advanceSession(breakEnd.snapshot, NOW + 300_000);
    expect(finished.completed).toBe(true);
    expect(finished.transitions).toBe(1);
    expect(finished.completedAt).toBe(NOW + 300_000);
    expect(finished.snapshot.focusSeconds).toBe(240);
    expect(currentPhase(finished.snapshot)).toBeNull();
    expect(getRemainingSeconds(finished.snapshot, NOW + 300_000)).toBe(0);

    const afterCompletion = advanceSession(snapshot, NOW + 10_000_000);
    expect(afterCompletion.completed).toBe(true);
    expect(afterCompletion.completedAt).toBe(NOW + 300_000);
    expect(afterCompletion.transitions).toBe(3);
    expect(afterCompletion.snapshot.focusSeconds).toBe(240);
  });

  it('aceita sessão sem pausas e conclui após um único foco', () => {
    const snapshot = snapshotWith({ focusMinutes: 1, breakMinutes: 5, pauses: 0 });
    expect(snapshot.phases).toEqual(['foco']);
    expect(advanceSession(snapshot, NOW + 60_000).completed).toBe(true);
    const result = advanceSession(snapshot, NOW + 60_000);
    expect(result.completedAt).toBe(NOW + 60_000);
    expect(result.snapshot.focusSeconds).toBe(60);
  });

  it('avança várias fases de uma vez ao retomar de uma suspensão longa', () => {
    const snapshot = snapshotWith(preset);
    const result = advanceSession(snapshot, NOW + 10_000_000);
    expect(result.completed).toBe(true);
    expect(result.completedAt).toBe(NOW + 300_000);
    expect(result.transitions).toBe(3);
    expect(result.snapshot.focusSeconds).toBe(240);
  });

  it('calcula o tempo líquido parcial e total corretamente', () => {
    const snapshot = snapshotWith(preset);
    expect(calculateFocusSeconds(snapshot, NOW + 59_999)).toBe(59);
    expect(calculateFocusSeconds(snapshot, NOW + 120_000)).toBe(120);
    // Durante o intervalo, o tempo não aumenta.
    expect(calculateFocusSeconds(snapshot, NOW + 170_000)).toBe(120);
    // Durante o segundo foco, soma o parcial.
    expect(calculateFocusSeconds(snapshot, NOW + 200_000)).toBe(140);
    expect(calculateFocusSeconds(snapshot, NOW + 400_000)).toBe(240);
  });

  it('indica o bloco de foco em curso com duas pausas', () => {
    const snapshot = snapshotWith({ focusMinutes: 1, breakMinutes: 1, pauses: 2 });
    expect(focusBlockProgress(snapshot)).toEqual({ current: 1, total: 3 });
    expect(focusBlockProgress({ ...snapshot, phaseIndex: 1 })).toEqual({ current: 1, total: 3 });
    expect(focusBlockProgress({ ...snapshot, phaseIndex: 2 })).toEqual({ current: 2, total: 3 });
    expect(focusBlockProgress({ ...snapshot, phaseIndex: 4 })).toEqual({ current: 3, total: 3 });
  });
});

describe('pausa de emergência (congelar e retomar)', () => {
  const preset: TimerPreset = { focusMinutes: 2, breakMinutes: 1, pauses: 1 };

  it('congela a contagem e exclui o período congelado do tempo líquido', () => {
    const snapshot = snapshotWith(preset);
    const frozen = freezeSession(snapshot, NOW + 30_000);
    expect(frozen.completed).toBe(false);
    expect(frozen.snapshot.frozenAt).toBe(NOW + 30_000);

    // Passa tempo com o timer congelado: nada avança.
    const whileFrozen = advanceSession(frozen.snapshot, NOW + 300_000);
    expect(whileFrozen.transitions).toBe(0);
    expect(whileFrozen.completed).toBe(false);
    expect(getRemainingSeconds(frozen.snapshot, NOW + 300_000)).toBe(90);
    expect(calculateFocusSeconds(frozen.snapshot, NOW + 300_000)).toBe(30);

    // Retoma em outro instante: a contagem continua do ponto exato.
    const resumed = resumeSession(frozen.snapshot, NOW + 120_000);
    expect(resumed.frozenAt).toBeNull();
    expect(resumed.phaseStartedAt).toBe(NOW + 90_000);
    expect(getRemainingSeconds(resumed, NOW + 120_000)).toBe(90);
    expect(calculateFocusSeconds(resumed, NOW + 120_000)).toBe(30);

    const atBoundary = advanceSession(resumed, NOW + 210_000);
    expect(atBoundary.transitions).toBe(1);
    expect(atBoundary.completed).toBe(false);
    expect(atBoundary.snapshot.phaseIndex).toBe(1);
    expect(atBoundary.snapshot.focusSeconds).toBe(120);
  });

  it('não congela duas vezes e não perde a fase atingida ao congelar', () => {
    const snapshot = snapshotWith(preset);
    const frozenAtBreak = freezeSession(snapshot, NOW + 130_000);
    expect(frozenAtBreak.transitions).toBe(1);
    expect(frozenAtBreak.snapshot.phaseIndex).toBe(1);
    expect(frozenAtBreak.snapshot.focusSeconds).toBe(120);
    expect(frozenAtBreak.snapshot.frozenAt).toBe(NOW + 130_000);
    expect(getRemainingSeconds(frozenAtBreak.snapshot, NOW + 500_000)).toBe(50);

    const again = freezeSession(frozenAtBreak.snapshot, NOW + 200_000);
    expect(again.snapshot.frozenAt).toBe(NOW + 130_000);
    expect(again.transitions).toBe(0);
  });

  it('ignora retomada quando não está congelado', () => {
    const snapshot = snapshotWith(preset);
    expect(resumeSession(snapshot, NOW + 1000)).toBe(snapshot);
  });
});

describe('encerramento manual e registros', () => {
  const preset: TimerPreset = { focusMinutes: 2, breakMinutes: 1, pauses: 1 };

  it('marca como interrompida e contabiliza o foco parcial', () => {
    const snapshot = snapshotWith(preset, { subtopic: { id: 's1', name: 'Álgebra' } });
    const result = finishSessionManually(snapshot, NOW + 45_000, 'r1');
    expect(result.completed).toBe(false);
    expect(result.record).toEqual({
      id: 'r1',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      localDate: '2026-12-22',
      startedAt: NOW,
      endedAt: NOW + 45_000,
      focusSeconds: 45,
      status: 'interrompida',
    });
  });

  it('cria registro com tempo zero ao interromper antes de qualquer foco', () => {
    const snapshot = snapshotWith(preset);
    const result = finishSessionManually(snapshot, NOW, 'r1');
    expect(result.record.focusSeconds).toBe(0);
    expect(result.record.status).toBe('interrompida');
  });

  it('não soma intervalo ao interromper durante uma pausa', () => {
    const snapshot = snapshotWith({ focusMinutes: 1, breakMinutes: 1, pauses: 1 });
    const result = finishSessionManually(snapshot, NOW + 75_000, 'r1');
    expect(result.record.focusSeconds).toBe(60);
    expect(result.record.status).toBe('interrompida');
  });

  it('não contabiliza tempo congelado ao encerrar durante a pausa de emergência', () => {
    const snapshot = snapshotWith(preset);
    const frozen = freezeSession(snapshot, NOW + 30_000).snapshot;
    const result = finishSessionManually(frozen, NOW + 200_000, 'r1');
    expect(result.record.focusSeconds).toBe(30);
    expect(result.record.endedAt).toBe(NOW + 200_000);
    expect(result.record.status).toBe('interrompida');
  });

  it('gera registro concluído com todo o foco líquido', () => {
    const snapshot = snapshotWith({ focusMinutes: 1, breakMinutes: 1, pauses: 1 });
    const advanced = advanceSession(snapshot, NOW + 180_000);
    const record = completeSessionFromAdvance(advanced, NOW + 180_000, 'r1');
    expect(record.status).toBe('concluida');
    expect(record.focusSeconds).toBe(120);
    expect(record.endedAt).toBe(NOW + 180_000);
  });

  it('atribui a sessão que atravessa a meia-noite ao dia local de início', () => {
    const start = new Date(2026, 11, 22, 23, 50, 0).getTime();
    const snapshot = snapshotWith(
      { focusMinutes: 60, breakMinutes: 5, pauses: 0 },
      { now: start },
    );
    expect(snapshot.localDate).toBe('2026-12-22');
    const advanced = advanceSession(snapshot, start + 60 * 60 * 1000);
    const record = completeSessionFromAdvance(advanced, start + 60 * 60 * 1000, 'r1');
    expect(new Date(record.endedAt).getDate()).toBe(23);
    expect(record.localDate).toBe('2026-12-22');
    expect(record.focusSeconds).toBe(3600);
  });

  it('converte snapshot ativo em sessão interrompida usando o último heartbeat', () => {
    const snapshot = snapshotWith(preset);
    const withHeartbeat = { ...snapshot, heartbeatAt: NOW + 75_000 };
    const record = recoverInterruptedSession(withHeartbeat, 'r1');
    expect(record.status).toBe('interrompida');
    expect(record.focusSeconds).toBe(75);
    expect(record.endedAt).toBe(NOW + 75_000);
    expect(record.localDate).toBe('2026-12-22');
  });

  it('recupera snapshot congelado sem contar o tempo congelado', () => {
    const snapshot = snapshotWith(preset);
    const frozen = freezeSession(snapshot, NOW + 30_000).snapshot;
    const withHeartbeat = { ...frozen, heartbeatAt: NOW + 90_000 };
    const record = recoverInterruptedSession(withHeartbeat, 'r1');
    expect(record.focusSeconds).toBe(30);
    expect(record.endedAt).toBe(NOW + 90_000);
  });

  it('createRecordFromSnapshot inclui subtópico apenas quando presente', () => {
    const snapshot = snapshotWith(preset);
    const record = createRecordFromSnapshot(snapshot, 'interrompida', NOW, NOW, 'r1');
    expect(record.subtopicId).toBeUndefined();
    expect(record.subtopicName).toBeUndefined();
  });
});
