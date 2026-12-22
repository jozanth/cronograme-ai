import { describe, expect, it } from 'vitest';
import {
  addDiscipline,
  addScheduleEntry,
  addSubtopic,
  disciplineHasSubtopics,
  removeDiscipline,
  removeGoal,
  removeScheduleEntry,
  removeSubtopic,
  saveGoal,
  setSubtopicsEnabled,
  updateDiscipline,
  updateScheduleEntry,
  updateSubtopic,
} from './planning';
import { createInitialState, type AppState, type SessionRecord } from './types';

function expectOk(result: ReturnType<typeof addDiscipline>): AppState {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function addMath(state: AppState, id = 'd1'): AppState {
  return expectOk(addDiscipline(state, { name: 'Matemática' }, 1000, id));
}

describe('CRUD de disciplinas', () => {
  it('cria disciplina válida com preset padrão e sem subtópicos', () => {
    const state = addMath(createInitialState());
    expect(state.disciplines).toHaveLength(1);
    const created = state.disciplines[0];
    expect(created.id).toBe('d1');
    expect(created.name).toBe('Matemática');
    expect(created.subtopics).toEqual([]);
    expect(created.subtopicsEnabled).toBe(false);
    expect(created.timerPreset).toEqual({ focusMinutes: 25, breakMinutes: 5, pauses: 1 });
    expect(created.createdAt).toBe(1000);
  });

  it('edita nome da disciplina e rejeita nome vazio ou duplicado', () => {
    let state = addMath(createInitialState());
    state = expectOk(addDiscipline(state, { name: 'Física' }, 1000, 'd2'));

    const edited = expectOk(updateDiscipline(state, 'd1', { name: 'Cálculo' }, 2000));
    expect(edited.disciplines[0].name).toBe('Cálculo');
    expect(edited.disciplines[0].updatedAt).toBe(2000);

    const empty = updateDiscipline(state, 'd1', { name: '   ' }, 3000);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toBe('Informe o nome da disciplina.');

    const duplicate = updateDiscipline(state, 'd1', { name: 'física' }, 3000);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.error).toBe('Já existe uma disciplina com esse nome.');
  });

  it('remove disciplina e cascata, preservando registros históricos', () => {
    let state = addMath(createInitialState());
    state = {
      ...state,
      schedule: [
        { id: 'e1', dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      ],
      goals: [{ id: 'g1', disciplineId: 'd1', targetMinutes: 600 }],
      records: [
        {
          id: 'r1',
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: '2026-12-22',
          startedAt: 1,
          endedAt: 2,
          focusSeconds: 120,
          status: 'concluida',
        },
      ],
    };

    const removed = expectOk(removeDiscipline(state, 'd1'));
    expect(removed.disciplines).toEqual([]);
    expect(removed.schedule).toEqual([]);
    expect(removed.goals).toEqual([]);
    expect(removed.records).toHaveLength(1);
    expect(removed.records[0].disciplineName).toBe('Matemática');
  });
});

describe('subtópicos opcionais', () => {
  it('mantém disciplina sem subtópicos e permite habilitar e adicionar', () => {
    let state = addMath(createInitialState());
    expect(disciplineHasSubtopics(state.disciplines[0])).toBe(false);

    state = expectOk(setSubtopicsEnabled(state, 'd1', true, 2000));
    expect(state.disciplines[0].subtopicsEnabled).toBe(true);
    expect(disciplineHasSubtopics(state.disciplines[0])).toBe(false);

    state = expectOk(addSubtopic(state, 'd1', 'Álgebra', 3000, 's1'));
    expect(state.disciplines[0].subtopics).toEqual([{ id: 's1', name: 'Álgebra' }]);
    expect(disciplineHasSubtopics(state.disciplines[0])).toBe(true);
  });

  it('rejeita subtópico vazio ou duplicado e permite editar', () => {
    let state = addMath(createInitialState());
    state = expectOk(setSubtopicsEnabled(state, 'd1', true));
    state = expectOk(addSubtopic(state, 'd1', 'Álgebra', 3000, 's1'));

    const empty = addSubtopic(state, 'd1', ' ', 4000);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toBe('Informe o nome do subtópico.');

    const duplicate = addSubtopic(state, 'd1', 'álgebra', 4000);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error).toBe('Já existe um subtópico com esse nome nesta disciplina.');
    }

    const edited = expectOk(updateSubtopic(state, 'd1', 's1', 'Geometria', 5000));
    expect(edited.disciplines[0].subtopics[0].name).toBe('Geometria');
  });

  it('remove subtópico, limpa referências da grade e preserva registros', () => {
    let state = addMath(createInitialState());
    state = expectOk(setSubtopicsEnabled(state, 'd1', true));
    state = expectOk(addSubtopic(state, 'd1', 'Álgebra', 3000, 's1'));
    state = {
      ...state,
      schedule: [
        {
          id: 'e1',
          dayOfWeek: 1,
          startMinutes: 480,
          endMinutes: 540,
          disciplineId: 'd1',
          subtopicId: 's1',
        },
      ],
      records: [
        {
          id: 'r1',
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          subtopicId: 's1',
          subtopicName: 'Álgebra',
          localDate: '2026-12-22',
          startedAt: 1,
          endedAt: 2,
          focusSeconds: 300,
          status: 'concluida',
        } satisfies SessionRecord,
      ],
    };

    const removed = expectOk(removeSubtopic(state, 'd1', 's1', 4000));
    expect(removed.disciplines[0].subtopics).toEqual([]);
    expect(removed.schedule[0].subtopicId).toBeUndefined();
    expect(removed.records[0].subtopicName).toBe('Álgebra');
  });

  it('limpa referências de subtópico da grade ao desabilitar subtópicos', () => {
    let state = addMath(createInitialState());
    state = expectOk(setSubtopicsEnabled(state, 'd1', true));
    state = expectOk(addSubtopic(state, 'd1', 'Álgebra', 3000, 's1'));
    state = {
      ...state,
      schedule: [
        {
          id: 'e1',
          dayOfWeek: 1,
          startMinutes: 480,
          endMinutes: 540,
          disciplineId: 'd1',
          subtopicId: 's1',
        },
      ],
    };

    const disabled = expectOk(setSubtopicsEnabled(state, 'd1', false, 4000));
    expect(disabled.disciplines[0].subtopicsEnabled).toBe(false);
    expect(disabled.schedule[0].subtopicId).toBeUndefined();
  });
});

describe('CRUD da grade semanal', () => {
  it('adiciona, edita e remove entrada válida', () => {
    let state = addMath(createInitialState());
    const added = addScheduleEntry(
      state,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      'e1',
    );
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    state = added.value;
    expect(state.schedule).toHaveLength(1);

    const edited = updateScheduleEntry(state, 'e1', {
      dayOfWeek: 2,
      startMinutes: 600,
      endMinutes: 700,
      disciplineId: 'd1',
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.value.schedule[0]).toMatchObject({
      id: 'e1',
      dayOfWeek: 2,
      startMinutes: 600,
      endMinutes: 700,
    });

    const removed = removeScheduleEntry(edited.value, 'e1');
    expect(removed.ok).toBe(true);
    if (removed.ok) expect(removed.value.schedule).toEqual([]);
  });

  it('rejeita horário inválido e sobreposição', () => {
    let state = addMath(createInitialState());
    const invalid = addScheduleEntry(state, {
      dayOfWeek: 1,
      startMinutes: 600,
      endMinutes: 600,
      disciplineId: 'd1',
    });
    expect(invalid.ok).toBe(false);

    const valid = addScheduleEntry(
      state,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      'e1',
    );
    if (!valid.ok) return;
    state = valid.value;
    const overlap = addScheduleEntry(state, {
      dayOfWeek: 1,
      startMinutes: 500,
      endMinutes: 560,
      disciplineId: 'd1',
    });
    expect(overlap.ok).toBe(false);
    if (!overlap.ok) expect(overlap.error).toBe('Já existe uma entrada da grade nesse dia e horário.');

    const adjacent = addScheduleEntry(
      state,
      { dayOfWeek: 1, startMinutes: 540, endMinutes: 600, disciplineId: 'd1' },
      'e2',
    );
    expect(adjacent.ok).toBe(true);
  });

  it('exige subtópico ao agendar disciplina com subtópicos', () => {
    let state = addMath(createInitialState());
    state = expectOk(setSubtopicsEnabled(state, 'd1', true));
    state = expectOk(addSubtopic(state, 'd1', 'Álgebra', 3000, 's1'));

    const missing = addScheduleEntry(state, {
      dayOfWeek: 1,
      startMinutes: 480,
      endMinutes: 540,
      disciplineId: 'd1',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe('Selecione um subtópico da disciplina.');

    const withSubtopic = addScheduleEntry(
      state,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1', subtopicId: 's1' },
      'e1',
    );
    expect(withSubtopic.ok).toBe(true);
  });
});

describe('metas por disciplina', () => {
  it('cria meta com carga, meta só com prazo, edita e remove', () => {
    let state = addMath(createInitialState());
    const withTarget = saveGoal(state, { disciplineId: 'd1', targetMinutes: 600 }, 'g1');
    expect(withTarget.ok).toBe(true);
    if (!withTarget.ok) return;
    state = withTarget.value;
    expect(state.goals[0]).toMatchObject({
      id: 'g1',
      disciplineId: 'd1',
      targetMinutes: 600,
    });

    // Nova meta para a mesma disciplina substitui a anterior mantendo o ID.
    const onlyDeadline = saveGoal(
      state,
      { disciplineId: 'd1', targetMinutes: null, deadline: '2026-12-31' },
      'g2',
    );
    expect(onlyDeadline.ok).toBe(true);
    if (!onlyDeadline.ok) return;
    expect(onlyDeadline.value.goals).toHaveLength(1);
    expect(onlyDeadline.value.goals[0]).toEqual({
      id: 'g1',
      disciplineId: 'd1',
      deadline: '2026-12-31',
    });

    const invalid = saveGoal(onlyDeadline.value, { disciplineId: 'd1' });
    expect(invalid.ok).toBe(false);

    const removed = removeGoal(onlyDeadline.value, 'g1');
    expect(removed.ok).toBe(true);
    if (removed.ok) expect(removed.value.goals).toEqual([]);
  });
});
