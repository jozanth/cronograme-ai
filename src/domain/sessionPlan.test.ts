import { describe, expect, it } from 'vitest';
import {
  buildGradeDayBlocks,
  buildManualBlocks,
  gradeDayPauses,
  validateGradeBreakMinutes,
} from './sessionPlan';
import type { Cronograma, Discipline, ScheduleEntry } from './types';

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

function cronograma(overrides: Partial<Cronograma> = {}): Cronograma {
  return {
    id: 'c1',
    name: 'Faculdade',
    favorite: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    disciplines: [
      discipline({
        id: 'a',
        name: 'Matemática',
        subtopicsEnabled: true,
        subtopics: [
          { id: 's1', name: 'Álgebra' },
          { id: 's2', name: 'Geometria' },
        ],
      }),
      discipline({ id: 'b', name: 'Física' }),
      discipline({ id: 'c', name: 'Química' }),
    ],
    scheduleEntries: [],
    goals: [],
    sessions: [],
    ...overrides,
  };
}

function entry(overrides: Partial<ScheduleEntry>): ScheduleEntry {
  return {
    id: 'e',
    dayOfWeek: 1,
    startMinutes: 480,
    endMinutes: 540,
    disciplineId: 'a',
    ...overrides,
  };
}

describe('planejamento manual de blocos', () => {
  const base = cronograma();

  it('alterna entre as disciplinas na ordem escolhida', () => {
    const result = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a' }, { disciplineId: 'b' }],
      organization: 'alternar',
      pauses: 2,
      focusMinutes: 25,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((block) => block.disciplineName)).toEqual([
      'Matemática',
      'Física',
      'Matemática',
    ]);
    expect(result.value.every((block) => block.focusSeconds === 1500)).toBe(true);
  });

  it('agrupa uma disciplina por vez em blocos contíguos e distribui o resto às primeiras', () => {
    const two = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a' }, { disciplineId: 'b' }],
      organization: 'uma-por-vez',
      pauses: 3,
      focusMinutes: 10,
    });
    expect(two.ok).toBe(true);
    if (!two.ok) return;
    expect(two.value.map((block) => block.disciplineId)).toEqual(['a', 'a', 'b', 'b']);

    const three = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a' }, { disciplineId: 'b' }, { disciplineId: 'c' }],
      organization: 'uma-por-vez',
      pauses: 3,
      focusMinutes: 10,
    });
    expect(three.ok).toBe(true);
    if (!three.ok) return;
    expect(three.value.map((block) => block.disciplineId)).toEqual(['a', 'a', 'b', 'c']);

    const five = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a' }, { disciplineId: 'b' }],
      organization: 'uma-por-vez',
      pauses: 4,
      focusMinutes: 10,
    });
    expect(five.ok).toBe(true);
    if (!five.ok) return;
    expect(five.value.map((block) => block.disciplineId)).toEqual(['a', 'a', 'a', 'b', 'b']);
  });

  it('impede iniciar sem disciplinas ou com menos blocos que disciplinas', () => {
    const none = buildManualBlocks(base, {
      selections: [],
      organization: 'alternar',
      pauses: 1,
      focusMinutes: 25,
    });
    expect(none).toEqual({ ok: false, error: 'Selecione ao menos uma disciplina para estudar.' });

    const insufficient = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a' }, { disciplineId: 'b' }],
      organization: 'alternar',
      pauses: 0,
      focusMinutes: 25,
    });
    expect(insufficient.ok).toBe(false);
    if (!insufficient.ok) {
      expect(insufficient.error).toContain('Há 2 disciplinas selecionadas');
      expect(insufficient.error).toContain('apenas 1 bloco de foco');
      expect(insufficient.error).toContain('Aumente a quantidade de pausas ou remova disciplinas.');
    }
  });

  it('rejeita pausas e foco inválidos', () => {
    expect(
      buildManualBlocks(base, {
        selections: [{ disciplineId: 'a' }],
        organization: 'alternar',
        pauses: -1,
        focusMinutes: 25,
      }),
    ).toEqual({
      ok: false,
      error: 'Informe uma quantidade de pausas inteira maior ou igual a zero.',
    });
    expect(
      buildManualBlocks(base, {
        selections: [{ disciplineId: 'a' }],
        organization: 'alternar',
        pauses: 1,
        focusMinutes: 0,
      }),
    ).toEqual({
      ok: false,
      error: 'Informe uma duração de foco inteira de pelo menos 1 minuto.',
    });
  });

  it('vincula subtópico opcional e rejeita subtópico ou disciplina inválidos', () => {
    const withSubtopic = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a', subtopicId: 's2' }, { disciplineId: 'b' }],
      organization: 'alternar',
      pauses: 1,
      focusMinutes: 5,
    });
    expect(withSubtopic.ok).toBe(true);
    if (!withSubtopic.ok) return;
    expect(withSubtopic.value[0]).toEqual({
      disciplineId: 'a',
      disciplineName: 'Matemática',
      subtopicId: 's2',
      subtopicName: 'Geometria',
      focusSeconds: 300,
    });
    expect(withSubtopic.value[1].subtopicId).toBeUndefined();

    const noSubtopic = buildManualBlocks(base, {
      selections: [{ disciplineId: 'a' }],
      organization: 'alternar',
      pauses: 0,
      focusMinutes: 5,
    });
    expect(noSubtopic.ok).toBe(true);
    if (noSubtopic.ok) expect(noSubtopic.value[0].subtopicId).toBeUndefined();

    expect(
      buildManualBlocks(base, {
        selections: [{ disciplineId: 'a', subtopicId: 'nope' }],
        organization: 'alternar',
        pauses: 0,
        focusMinutes: 5,
      }),
    ).toEqual({ ok: false, error: 'Selecione um subtópico válido da disciplina escolhida.' });

    expect(
      buildManualBlocks(base, {
        selections: [{ disciplineId: 'other' }],
        organization: 'alternar',
        pauses: 0,
        focusMinutes: 5,
      }),
    ).toEqual({ ok: false, error: 'Selecione apenas disciplinas do cronograma selecionado.' });

    expect(
      buildManualBlocks(base, {
        selections: [{ disciplineId: 'a' }, { disciplineId: 'a' }],
        organization: 'alternar',
        pauses: 1,
        focusMinutes: 5,
      }),
    ).toEqual({ ok: false, error: 'Cada disciplina deve ser selecionada uma única vez.' });
  });
});

describe('modo Dia da grade', () => {
  const base = cronograma({
    scheduleEntries: [
      entry({ id: 'e2', startMinutes: 600, endMinutes: 630, disciplineId: 'b' }),
      entry({
        id: 'e1',
        startMinutes: 480,
        endMinutes: 540,
        disciplineId: 'a',
        subtopicId: 's1',
      }),
      entry({ id: 'e3', dayOfWeek: 2, startMinutes: 420, endMinutes: 450, disciplineId: 'c' }),
    ],
  });

  it('ordena as entradas do dia pelo início e converte fim - início em duração', () => {
    const result = buildGradeDayBlocks(base, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual([
      {
        disciplineId: 'a',
        disciplineName: 'Matemática',
        subtopicId: 's1',
        subtopicName: 'Álgebra',
        focusSeconds: 60 * 60,
      },
      {
        disciplineId: 'b',
        disciplineName: 'Física',
        focusSeconds: 30 * 60,
      },
    ]);
    expect(gradeDayPauses(result.value.length)).toBe(1);
  });

  it('bloqueia dia sem entradas orientando cadastrar horários no Planejamento', () => {
    const empty = buildGradeDayBlocks(base, 5);
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error).toContain('Nenhum horário na grade para');
      expect(empty.error).toContain('Cadastre horários no Planejamento.');
    }
  });

  it('rejeita dia inválido e disciplina inexistente na grade', () => {
    expect(buildGradeDayBlocks(base, 7)).toEqual({
      ok: false,
      error: 'Selecione um dia da semana válido.',
    });
    expect(buildGradeDayBlocks(base, -1).ok).toBe(false);
    expect(buildGradeDayBlocks(base, 1.5).ok).toBe(false);

    const broken = cronograma({
      scheduleEntries: [
        entry({ id: 'e1', dayOfWeek: 1, disciplineId: 'missing' }),
      ],
    });
    expect(buildGradeDayBlocks(broken, 1)).toEqual({
      ok: false,
      error: 'A grade contém uma disciplina que não existe no cronograma.',
    });
  });

  it('calcula quantidade automática de pausas como blocos - 1', () => {
    expect(gradeDayPauses(0)).toBe(0);
    expect(gradeDayPauses(1)).toBe(0);
    expect(gradeDayPauses(3)).toBe(2);
  });
});

describe('validação do intervalo no Dia da grade', () => {
  it('aceita minutos inteiros de pelo menos 1', () => {
    expect(validateGradeBreakMinutes(5)).toEqual({
      valid: true,
      error: null,
      breakMinutes: 5,
    });
    expect(validateGradeBreakMinutes(' 1 ')).toEqual({
      valid: true,
      error: null,
      breakMinutes: 1,
    });
  });

  it('rejeita valores vazios, zero, negativos ou fracionários', () => {
    for (const invalid of ['', '   ', '0', '-1', '1.5', 'abc', 0, -2, 2.5, Number.NaN]) {
      const result = validateGradeBreakMinutes(invalid);
      expect(result).toEqual({
        valid: false,
        error: 'Informe uma duração de intervalo inteira de pelo menos 1 minuto.',
        breakMinutes: null,
      });
    }
  });
});
