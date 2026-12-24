import { describe, expect, it } from 'vitest';
import {
  combinedDayTotal,
  computeDisciplineTotals,
  dayTotalSeconds,
  getGoalProgress,
  goalScopeSeconds,
  goalStatusLabel,
  panelSummary,
  removeSessionRecords,
  selectedRecordsSummary,
  sortRecordsNewestFirst,
  totalSecondsForDiscipline,
} from './records';
import type { Cronograma, Discipline, Goal, SessionRecord } from './types';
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
    cronogramaId: 'c1',
    cronogramaName: 'Faculdade',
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

function cronograma(overrides: Partial<Cronograma> = {}): Cronograma {
  return {
    id: 'c1',
    name: 'Faculdade',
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

describe('agregação de horas líquidas do cronograma', () => {
  const base = cronograma({
    disciplines: [
      discipline('d1', 'Matemática'),
      discipline('d2', 'Física'),
      discipline('d3', 'Química'),
    ],
    sessions: [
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
  });

  it('soma sessões concluídas e interrompidas por disciplina, incluindo subtópicos diferentes', () => {
    const totals = computeDisciplineTotals(base);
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
    expect(totalSecondsForDiscipline(base, 'd1')).toBe(2100);
  });

  it('preserva disciplina removida com o nome do snapshot mais recente', () => {
    const totals = computeDisciplineTotals(base);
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

  it('calcula o total líquido de cada dia calendário local', () => {
    expect(dayTotalSeconds(base.sessions, '2026-12-22')).toBe(1500 + 900 + 300);
    expect(dayTotalSeconds(base.sessions, '2026-12-21')).toBe(600);
    expect(dayTotalSeconds(base.sessions, '2026-12-20')).toBe(120);
    expect(dayTotalSeconds(base.sessions, '2026-12-23')).toBe(0);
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
    const ordered = sortRecordsNewestFirst(base.sessions);
    expect(ordered.map((item) => item.id)).toEqual(['r3', 'r1', 'r5', 'r4', 'r2']);
  });
});

describe('progresso das metas por escopo', () => {
  const today = '2026-12-22';
  const baseGoal: Goal = { id: 'g1', disciplineId: 'd1', targetMinutes: 600 };

  const records: SessionRecord[] = [
    record({ id: 'a', subtopicId: 's1', focusSeconds: 600 }),
    record({ id: 'b', subtopicId: 's2', focusSeconds: 300 }),
    record({ id: 'c', focusSeconds: 200 }),
    record({ id: 'd', subtopicId: 's3', focusSeconds: 100 }),
    record({ id: 'e', disciplineId: 'd2', subtopicId: 's1', focusSeconds: 999 }),
  ];

  it('soma todos os registros da disciplina em meta de disciplina inteira', () => {
    expect(goalScopeSeconds(baseGoal, records)).toBe(1200);
  });

  it('soma apenas os subtópicos do escopo e ignora registros sem subtópico', () => {
    const scoped: Goal = {
      ...baseGoal,
      subtopicIds: ['s1', 's2'],
    };
    expect(goalScopeSeconds(scoped, records)).toBe(900);
    expect(goalScopeSeconds({ ...baseGoal, subtopicIds: ['s3'] }, records)).toBe(100);
    expect(goalScopeSeconds({ ...baseGoal, subtopicIds: [] }, records)).toBe(1200);
  });

  it('mantém metas da mesma disciplina independentes', () => {
    const whole: Goal = { id: 'gWhole', disciplineId: 'd1', targetMinutes: 10 };
    const s3: Goal = { id: 'gS3', disciplineId: 'd1', subtopicIds: ['s3'], targetMinutes: 10 };
    const wholeTotal = goalScopeSeconds(whole, records);
    const s3Total = goalScopeSeconds(s3, records);
    expect(getGoalProgress(whole, wholeTotal, today).achieved).toBe(true);
    expect(getGoalProgress(s3, s3Total, today).achieved).toBe(false);
    expect(getGoalProgress(s3, s3Total, today).percent).toBeCloseTo((100 / 600) * 100);
  });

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

describe('resumo do Painel e total consolidado', () => {
  const today = '2026-12-22';
  const summaryCronograma = cronograma({
    disciplines: [discipline('d1', 'Matemática')],
    sessions: [
      record({ id: 'rA', localDate: today, focusSeconds: 3600 }),
      record({
        id: 'rB',
        localDate: today,
        subtopicId: 's1',
        focusSeconds: 600,
        status: 'interrompida',
      }),
      record({
        id: 'rC',
        disciplineId: 'removed',
        disciplineName: 'História',
        localDate: today,
        focusSeconds: 300,
      }),
      record({
        id: 'rD',
        localDate: '2026-12-21',
        subtopicId: 's2',
        focusSeconds: 1800,
      }),
    ],
    goals: [
      { id: 'g1', disciplineId: 'd1', targetMinutes: 60 },
      { id: 'g2', disciplineId: 'd1', subtopicIds: ['s1'], targetMinutes: 200 },
      { id: 'g3', disciplineId: 'd1', deadline: '2026-12-31' },
      { id: 'g4', disciplineId: 'd1', targetMinutes: 1 },
      { id: 'g5', disciplineId: 'd1', subtopicIds: ['s2'], targetMinutes: 10, deadline: '2026-12-01' },
      {
        id: 'g6',
        disciplineId: 'd1',
        subtopicIds: ['s1'],
        targetMinutes: 20,
        deadline: '2026-12-01',
      },
    ],
  });

  it('resume horas de hoje, total acumulado e metas com carga atingidas', () => {
    expect(panelSummary(summaryCronograma, today)).toEqual({
      todaySeconds: 4500,
      totalSeconds: 6300,
      goalsWithTarget: 5,
      achievedGoals: 3,
    });
  });

  it('indica ausência de metas com carga horária', () => {
    const onlyDeadline = cronograma({
      sessions: summaryCronograma.sessions,
      goals: [{ id: 'g', disciplineId: 'd1', deadline: '2026-12-31' }],
    });
    const summary = panelSummary(onlyDeadline, today);
    expect(summary.goalsWithTarget).toBe(0);
    expect(summary.achievedGoals).toBe(0);
    expect(summary.todaySeconds).toBe(4500);
  });

  it('soma zero para cronograma sem sessões', () => {
    expect(panelSummary(cronograma(), today)).toEqual({
      todaySeconds: 0,
      totalSeconds: 0,
      goalsWithTarget: 0,
      achievedGoals: 0,
    });
  });

  it('consolida o total do dia somando todos os cronogramas', () => {
    const state = {
      ...createInitialState(),
      cronogramas: [
        summaryCronograma,
        cronograma({
          id: 'c2',
          name: 'Concurso',
          sessions: [
            record({
              id: 'outro',
              cronogramaId: 'c2',
              localDate: today,
              focusSeconds: 1200,
              status: 'interrompida',
            }),
            record({
              id: 'ontem',
              cronogramaId: 'c2',
              localDate: '2026-12-21',
              focusSeconds: 500,
            }),
          ],
        }),
      ],
    };
    expect(combinedDayTotal(state, today)).toBe(5700);
    expect(combinedDayTotal(state, '2026-12-25')).toBe(0);
  });
});

describe('exclusão de registros individual e em lote', () => {
  const today = '2026-12-22';

  function cronogramaComSessoes(): Cronograma {
    return cronograma({
      id: 'c1',
      disciplines: [discipline('d1', 'Matemática'), discipline('d2', 'Física')],
      goals: [
        { id: 'g1', disciplineId: 'd1', targetMinutes: 30 },
        { id: 'g2', disciplineId: 'd2', targetMinutes: 60 },
      ],
      sessions: [
        record({
          id: 'a',
          cronogramaId: 'c1',
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: 1000,
          endedAt: 2000,
          focusSeconds: 1500,
          sessionId: 'sess1',
          blockIndex: 0,
        }),
        record({
          id: 'b',
          cronogramaId: 'c1',
          disciplineId: 'd2',
          disciplineName: 'Física',
          localDate: today,
          startedAt: 2000,
          endedAt: 3000,
          focusSeconds: 900,
          sessionId: 'sess1',
          blockIndex: 1,
        }),
        record({
          id: 'c',
          cronogramaId: 'c1',
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: 4000,
          endedAt: 5000,
          focusSeconds: 600,
          sessionId: 'sess2',
          blockIndex: 0,
        }),
      ],
    });
  }

  it('resume quantidade e tempo líquido total dos selecionados', () => {
    const baseCronograma = cronogramaComSessoes();
    expect(selectedRecordsSummary(baseCronograma, ['a'])).toEqual({
      count: 1,
      totalSeconds: 1500,
    });
    expect(selectedRecordsSummary(baseCronograma, ['a', 'b', 'nope'])).toEqual({
      count: 2,
      totalSeconds: 2400,
    });
    expect(selectedRecordsSummary(baseCronograma, [])).toEqual({ count: 0, totalSeconds: 0 });
    expect(selectedRecordsSummary(baseCronograma, ['nope'])).toEqual({
      count: 0,
      totalSeconds: 0,
    });
  });

  it('remove registro individual preservando blocos irmãos da mesma sessão', () => {
    const baseCronograma = cronogramaComSessoes();
    const result = removeSessionRecords(baseCronograma, ['a']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.sessions.map((item) => item.id)).toEqual(['b', 'c']);
    expect(result.value.sessions[0].sessionId).toBe('sess1');
    expect(baseCronograma.sessions.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('remove vários registros em lote e ignora IDs inexistentes', () => {
    const baseCronograma = cronogramaComSessoes();
    const batch = removeSessionRecords(baseCronograma, ['a', 'c', 'nope']);
    expect(batch.ok).toBe(true);
    if (!batch.ok) return;
    expect(batch.value.sessions.map((item) => item.id)).toEqual(['b']);

    const none = removeSessionRecords(baseCronograma, ['nope']);
    expect(none.ok).toBe(true);
    if (!none.ok) return;
    expect(none.value.sessions).toEqual(baseCronograma.sessions);

    const noneLeft = removeSessionRecords(baseCronograma, ['a', 'b', 'c']);
    expect(noneLeft.ok).toBe(true);
    if (!noneLeft.ok) return;
    expect(noneLeft.value.sessions).toEqual([]);
  });

  it('recalcula totais, progresso das metas e resumo consolidado após exclusões', () => {
    const baseCronograma = cronogramaComSessoes();
    expect(panelSummary(baseCronograma, today)).toEqual({
      todaySeconds: 3000,
      totalSeconds: 3000,
      goalsWithTarget: 2,
      achievedGoals: 1,
    });

    const afterIndividual = removeSessionRecords(baseCronograma, ['a']);
    expect(afterIndividual.ok).toBe(true);
    if (!afterIndividual.ok) return;
    const after = afterIndividual.value;
    expect(dayTotalSeconds(after.sessions, today)).toBe(1500);
    expect(totalSecondsForDiscipline(after, 'd1')).toBe(600);
    expect(totalSecondsForDiscipline(after, 'd2')).toBe(900);
    expect(
      computeDisciplineTotals(after).find((item) => item.disciplineId === 'd1')?.totalSeconds,
    ).toBe(600);
    expect(
      getGoalProgress(after.goals[0], goalScopeSeconds(after.goals[0], after.sessions), today)
        .achieved,
    ).toBe(false);
    expect(
      getGoalProgress(after.goals[1], goalScopeSeconds(after.goals[1], after.sessions), today)
        .achieved,
    ).toBe(false);
    expect(panelSummary(after, today)).toEqual({
      todaySeconds: 1500,
      totalSeconds: 1500,
      goalsWithTarget: 2,
      achievedGoals: 0,
    });

    const other = cronograma({
      id: 'c2',
      name: 'Concurso',
      sessions: [
        record({
          id: 'other',
          cronogramaId: 'c2',
          localDate: today,
          focusSeconds: 300,
          status: 'interrompida',
        }),
      ],
    });
    expect(combinedDayTotal({ cronogramas: [baseCronograma, other] }, today)).toBe(3300);
    expect(combinedDayTotal({ cronogramas: [after, other] }, today)).toBe(1800);
  });
});
