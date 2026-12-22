import { describe, expect, it } from 'vitest';
import {
  computeDisciplineTotals,
  dayTotalSeconds,
  getGoalProgress,
  goalStatusLabel,
  sortRecordsNewestFirst,
  totalSecondsForDiscipline,
} from './records';
import type { AppState, Discipline, Goal, SessionRecord } from './types';
import { createInitialState } from './types';

function discipline(id: string, name: string): Discipline {
  return {
    id,
    name,
    subtopicsEnabled: false,
    subtopics: [],
    timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
    createdAt: 1,
    updatedAt: 1,
  };
}

function record(overrides: Partial<SessionRecord>): SessionRecord {
  return {
    id: 'r',
    disciplineId: 'd1',
    disciplineName: 'Matemática',
    localDate: '2026-12-22',
    startedAt: 1,
    endedAt: 2,
    focusSeconds: 60,
    status: 'concluida',
    ...overrides,
  };
}

describe('agregação de horas líquidas', () => {
  const state: AppState = {
    ...createInitialState(),
    disciplines: [discipline('d1', 'Matemática'), discipline('d2', 'Física'), discipline('d3', 'Química')],
    records: [
      record({
        id: 'r1',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        subtopicId: 's1',
        subtopicName: 'Álgebra',
        localDate: '2026-12-22',
        startedAt: 100,
        endedAt: 200,
        focusSeconds: 1500,
        status: 'concluida',
      }),
      record({
        id: 'r2',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: '2026-12-21',
        startedAt: 50,
        endedAt: 80,
        focusSeconds: 600,
        status: 'interrompida',
      }),
      record({
        id: 'r3',
        disciplineId: 'd2',
        disciplineName: 'Física',
        localDate: '2026-12-22',
        startedAt: 300,
        endedAt: 400,
        focusSeconds: 900,
        status: 'concluida',
      }),
      record({
        id: 'r4',
        disciplineId: 'removed',
        disciplineName: 'História',
        localDate: '2026-12-22',
        startedAt: 150,
        endedAt: 160,
        focusSeconds: 300,
        status: 'concluida',
      }),
      record({
        id: 'r5',
        disciplineId: 'removed',
        disciplineName: 'História Antiga',
        localDate: '2026-12-20',
        startedAt: 170,
        endedAt: 180,
        focusSeconds: 120,
        status: 'concluida',
      }),
    ],
  };

  it('soma sessões concluídas e interrompidas por disciplina, incluindo subtópicos diferentes', () => {
    const totals = computeDisciplineTotals(state);
    expect(totals.find((item) => item.disciplineId === 'd1')).toEqual({
      disciplineId: 'd1',
      name: 'Matemática',
      totalSeconds: 2100,
      removed: false,
    });
    expect(totals.find((item) => item.disciplineId === 'd2')?.totalSeconds).toBe(900);
    expect(totals.find((item) => item.disciplineId === 'd3')).toEqual({
      disciplineId: 'd3',
      name: 'Química',
      totalSeconds: 0,
      removed: false,
    });
    expect(totalSecondsForDiscipline(state, 'd1')).toBe(2100);
  });

  it('preserva disciplina removida com o nome do snapshot mais recente', () => {
    const totals = computeDisciplineTotals(state);
    expect(totals.find((item) => item.disciplineId === 'removed')).toEqual({
      disciplineId: 'removed',
      name: 'História Antiga',
      totalSeconds: 420,
      removed: true,
    });
    expect(totals.map((item) => item.name)).toEqual([
      'Física',
      'História Antiga',
      'Matemática',
      'Química',
    ]);
  });

  it('calcula o total geral de cada dia calendário local', () => {
    expect(dayTotalSeconds(state.records, '2026-12-22')).toBe(1500 + 900 + 300);
    expect(dayTotalSeconds(state.records, '2026-12-21')).toBe(600);
    expect(dayTotalSeconds(state.records, '2026-12-20')).toBe(120);
    expect(dayTotalSeconds(state.records, '2026-12-23')).toBe(0);
  });

  it('atribui sessão que atravessa a meia-noite ao dia local de início', () => {
    const midnightRecord = record({
      localDate: '2026-12-22',
      startedAt: new Date(2026, 11, 22, 23, 50).getTime(),
      endedAt: new Date(2026, 11, 23, 0, 10).getTime(),
      focusSeconds: 1200,
    });
    expect(dayTotalSeconds([midnightRecord], '2026-12-22')).toBe(1200);
    expect(dayTotalSeconds([midnightRecord], '2026-12-23')).toBe(0);
  });

  it('ordena o histórico do mais recente para o mais antigo', () => {
    const ordered = sortRecordsNewestFirst(state.records);
    expect(ordered.map((item) => item.id)).toEqual(['r3', 'r1', 'r5', 'r4', 'r2']);
  });
});

describe('progresso das metas', () => {
  const today = '2026-12-22';
  const baseGoal: Goal = { id: 'g1', disciplineId: 'd1', targetMinutes: 600 };

  it('exibe progresso parcial', () => {
    const progress = getGoalProgress({ ...baseGoal, deadline: '2026-12-31' }, 2 * 3600, today);
    expect(progress.status).toBe('em-andamento');
    expect(progress.achieved).toBe(false);
    expect(progress.overdue).toBe(false);
    expect(progress.targetSeconds).toBe(600 * 60);
    expect(progress.totalSeconds).toBe(7200);
    expect(progress.percent).toBeCloseTo(20);
    expect(goalStatusLabel(progress.status)).toBe('Em andamento');
  });

  it('indica meta atingida ao alcançar ou superar a carga', () => {
    const exact = getGoalProgress({ ...baseGoal, deadline: '2026-12-20' }, 600 * 60, today);
    expect(exact.status).toBe('atingida');
    expect(exact.achieved).toBe(true);
    expect(exact.percent).toBe(100);
    expect(goalStatusLabel(exact.status)).toBe('Atingida');

    const over = getGoalProgress(baseGoal, 700 * 60, today);
    expect(over.status).toBe('atingida');
    expect(over.percent).toBe(100);
  });

  it('indica prazo vencido quando a data atual é posterior e a carga não foi atingida', () => {
    const progress = getGoalProgress({ ...baseGoal, deadline: '2026-12-21' }, 3600, today);
    expect(progress.status).toBe('vencida');
    expect(progress.overdue).toBe(true);
    expect(goalStatusLabel(progress.status)).toBe('Prazo vencido');
  });

  it('não considera vencido no próprio dia do prazo', () => {
    const progress = getGoalProgress({ ...baseGoal, deadline: today }, 3600, today);
    expect(progress.status).toBe('em-andamento');
    expect(progress.overdue).toBe(false);
  });

  it('meta apenas com prazo não exibe progresso de carga e indica vencimento', () => {
    const noDeadline: Goal = { id: 'g2', disciplineId: 'd1', targetMinutes: 600, deadline: undefined };
    expect(getGoalProgress(noDeadline, 0, today).status).toBe('em-andamento');

    const deadlineOnly: Goal = { id: 'g3', disciplineId: 'd1', deadline: '2026-12-31' };
    const onTime = getGoalProgress(deadlineOnly, 9999, today);
    expect(onTime.targetSeconds).toBeNull();
    expect(onTime.percent).toBe(0);
    expect(onTime.status).toBe('no-prazo');
    expect(goalStatusLabel(onTime.status)).toBe('No prazo');

    const overdue = getGoalProgress(deadlineOnly, 0, '2027-01-01');
    expect(overdue.status).toBe('vencida');
    expect(overdue.overdue).toBe(true);
  });
});
