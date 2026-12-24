import { describe, expect, it } from 'vitest';
import type { Discipline } from './types';
import {
  validateCronogramaName,
  validateDisciplineName,
  validateGoalInput,
  validateGoalScope,
  validateScheduleEntry,
  validateSubtopicName,
  validateTimerPreset,
} from './validation';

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

describe('validadores de nomes', () => {
  it('rejeita nome de disciplina vazio com mensagem em pt-BR', () => {
    expect(validateDisciplineName('   ', [])).toBe('Informe o nome da disciplina.');
  });

  it('rejeita nome de disciplina duplicado (ignora caixa e espaços)', () => {
    const existing = [discipline({ name: 'Matemática' })];
    expect(validateDisciplineName('  matemática ', existing)).toBe(
      'Já existe uma disciplina com esse nome.',
    );
    expect(validateDisciplineName('Matemática', existing, 'd1')).toBeNull();
    expect(validateDisciplineName('Física', existing)).toBeNull();
  });

  it('valida nome de subtópico vazio, duplicado e válido', () => {
    const withSubtopics = discipline({
      subtopicsEnabled: true,
      subtopics: [{ id: 's1', name: 'Álgebra' }],
    });
    expect(validateSubtopicName('', withSubtopics)).toBe('Informe o nome do subtópico.');
    expect(validateSubtopicName('álgebra', withSubtopics)).toBe(
      'Já existe um subtópico com esse nome nesta disciplina.',
    );
    expect(validateSubtopicName('Geometria', withSubtopics)).toBeNull();
    expect(validateSubtopicName('Álgebra', withSubtopics, 's1')).toBeNull();
  });

  it('valida nome de cronograma obrigatório e único sem diferenciar caixa', () => {
    const existing = [{ id: 'c1', name: 'Faculdade' }];
    expect(validateCronogramaName('  ', existing)).toBe('Informe o nome do cronograma.');
    expect(validateCronogramaName(' faculdade ', existing)).toBe(
      'Já existe um cronograma com esse nome.',
    );
    expect(validateCronogramaName('Faculdade', existing, 'c1')).toBeNull();
    expect(validateCronogramaName('Concurso', existing)).toBeNull();
  });
});

describe('validação do preset do timer', () => {
  it('aceita valores inteiros válidos, inclusive zero pausas', () => {
    const result = validateTimerPreset({ focusMinutes: 25, breakMinutes: 5, pauses: 0 });
    expect(result.valid).toBe(true);
    expect(result.preset).toEqual({ focusMinutes: 25, breakMinutes: 5, pauses: 0 });
    expect(result.errors).toEqual({});
  });

  it('rejeita foco e intervalo vazios, zero, negativos ou fracionários', () => {
    for (const invalid of ['', '0', '-1', '2.5', 'abc']) {
      const result = validateTimerPreset({ focusMinutes: invalid, breakMinutes: invalid, pauses: '1' });
      expect(result.valid).toBe(false);
      expect(result.errors.focusMinutes).toBe(
        'Informe uma duração de foco inteira de pelo menos 1 minuto.',
      );
      expect(result.errors.breakMinutes).toBe(
        'Informe uma duração de intervalo inteira de pelo menos 1 minuto.',
      );
    }
  });

  it('rejeita quantidade de pausas negativa, fracionária ou não numérica', () => {
    for (const invalid of ['-1', '1.5', 'x', '']) {
      const result = validateTimerPreset({ focusMinutes: '25', breakMinutes: '5', pauses: invalid });
      expect(result.valid).toBe(false);
      expect(result.errors.pauses).toBe(
        'Informe uma quantidade de pausas inteira maior ou igual a zero.',
      );
    }
  });
});

describe('validação de metas', () => {
  it('aceita meta com carga horária e prazo', () => {
    const result = validateGoalInput({ targetMinutes: 600, deadline: '2026-12-31' });
    expect(result).toEqual({
      valid: true,
      error: null,
      goal: { targetMinutes: 600, deadline: '2026-12-31' },
    });
  });

  it('aceita meta apenas com prazo', () => {
    const result = validateGoalInput({ targetMinutes: null, deadline: '2026-12-31' });
    expect(result.valid).toBe(true);
    expect(result.goal).toEqual({ deadline: '2026-12-31' });
  });

  it('rejeita meta sem campos, com carga inválida ou data inválida', () => {
    expect(validateGoalInput({}).error).toBe('Informe uma carga horária maior que zero ou um prazo.');
    expect(validateGoalInput({ targetMinutes: 0 }).valid).toBe(false);
    expect(validateGoalInput({ targetMinutes: -10 }).valid).toBe(false);
    expect(validateGoalInput({ targetMinutes: 1.5 }).valid).toBe(false);
    expect(validateGoalInput({ deadline: '2026-02-30' }).error).toBe('Informe um prazo válido.');
    expect(validateGoalInput({ deadline: '31/12/2026' }).error).toBe('Informe um prazo válido.');
  });
});

describe('validação do escopo de metas', () => {
  const withSubtopics = discipline({
    subtopicsEnabled: true,
    subtopics: [
      { id: 's1', name: 'Álgebra' },
      { id: 's2', name: 'Geometria' },
    ],
  });

  it('aceita disciplina inteira como escopo padrão', () => {
    expect(validateGoalScope(withSubtopics)).toEqual({
      valid: true,
      error: null,
    });
    expect(validateGoalScope(withSubtopics, { scope: 'all' })).toEqual({
      valid: true,
      error: null,
    });
  });

  it('aceita subtópicos existentes, removendo duplicatas', () => {
    const result = validateGoalScope(withSubtopics, {
      scope: 'subtopics',
      subtopicIds: ['s1', 's2', 's1'],
    });
    expect(result).toEqual({
      valid: true,
      error: null,
      subtopicIds: ['s1', 's2'],
    });
  });

  it('rejeita escopo de subtópicos vazio ou com subtópico de outra disciplina', () => {
    expect(
      validateGoalScope(withSubtopics, { scope: 'subtopics', subtopicIds: [] }).error,
    ).toBe('Selecione ao menos um subtópico para o escopo da meta.');
    expect(
      validateGoalScope(withSubtopics, { scope: 'subtopics', subtopicIds: ['nope'] }).error,
    ).toBe('Selecione apenas subtópicos existentes da disciplina escolhida.');
    expect(
      validateGoalScope(withSubtopics, { scope: 'subtopics', subtopicIds: ['s1', 'nope'] }).valid,
    ).toBe(false);
  });
});

describe('validação da grade semanal', () => {
  const simple = discipline({ id: 'd1', name: 'Matemática' });
  const withSubtopics = discipline({
    id: 'd2',
    name: 'Física',
    subtopicsEnabled: true,
    subtopics: [{ id: 's1', name: 'Mecânica' }],
  });
  const baseState = {
    disciplines: [simple, withSubtopics],
    scheduleEntries: [],
  };

  it('aceita entrada válida', () => {
    const result = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      baseState,
    );
    expect(result.valid).toBe(true);
    expect(result.entry).toEqual({
      dayOfWeek: 1,
      startMinutes: 480,
      endMinutes: 540,
      disciplineId: 'd1',
    });
  });

  it('rejeita horário de fim igual ou anterior ao início', () => {
    for (const endMinutes of [480, 470]) {
      const result = validateScheduleEntry(
        { dayOfWeek: 1, startMinutes: 480, endMinutes, disciplineId: 'd1' },
        baseState,
      );
      expect(result.valid).toBe(false);
      expect(result.error).toBe('O horário de fim deve ser posterior ao horário de início.');
    }
  });

  it('rejeita sobreposição no mesmo dia e aceita horários adjacentes', () => {
    const existing = {
      ...baseState,
      scheduleEntries: [
        {
          id: 'e1',
          dayOfWeek: 1 as const,
          startMinutes: 480,
          endMinutes: 540,
          disciplineId: 'd1',
        },
      ],
    };
    const overlap = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 530, endMinutes: 600, disciplineId: 'd2', subtopicId: 's1' },
      existing,
    );
    expect(overlap.valid).toBe(false);
    expect(overlap.error).toBe('Já existe uma entrada da grade nesse dia e horário.');

    const adjacentBefore = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 420, endMinutes: 480, disciplineId: 'd2', subtopicId: 's1' },
      existing,
    );
    expect(adjacentBefore.valid).toBe(true);

    const adjacentAfter = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 540, endMinutes: 600, disciplineId: 'd2', subtopicId: 's1' },
      existing,
    );
    expect(adjacentAfter.valid).toBe(true);

    const otherDay = validateScheduleEntry(
      { dayOfWeek: 2, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      existing,
    );
    expect(otherDay.valid).toBe(true);

    const editingSelf = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      existing,
      'e1',
    );
    expect(editingSelf.valid).toBe(true);
  });

  it('exige subtópico quando a disciplina possui subtópicos', () => {
    const missing = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd2' },
      baseState,
    );
    expect(missing.valid).toBe(false);
    expect(missing.error).toBe('Selecione um subtópico da disciplina.');

    const invalid = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd2', subtopicId: 'nope' },
      baseState,
    );
    expect(invalid.valid).toBe(false);
    expect(invalid.error).toBe('Selecione um subtópico válido da disciplina.');

    const valid = validateScheduleEntry(
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd2', subtopicId: 's1' },
      baseState,
    );
    expect(valid.valid).toBe(true);
    expect(valid.entry?.subtopicId).toBe('s1');
  });

  it('rejeita disciplina ausente e horários inválidos', () => {
    expect(
      validateScheduleEntry(
        { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'x' },
        baseState,
      ).error,
    ).toBe('Selecione uma disciplina do cronograma.');
    expect(
      validateScheduleEntry(
        { dayOfWeek: 1, startMinutes: null, endMinutes: 540, disciplineId: 'd1' },
        baseState,
      ).error,
    ).toBe('Informe um horário de início válido.');
    expect(
      validateScheduleEntry(
        { dayOfWeek: 1, startMinutes: 480, endMinutes: null, disciplineId: 'd1' },
        baseState,
      ).error,
    ).toBe('Informe um horário de fim válido.');
  });
});
