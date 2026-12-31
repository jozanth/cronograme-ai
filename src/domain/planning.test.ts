import { describe, expect, it } from 'vitest';
import {
  addCronograma,
  addDiscipline,
  addScheduleEntry,
  addSubtopic,
  canSwitchCronograma,
  disciplineHasSubtopics,
  findCronograma,
  getDisciplineChecklistProgress,
  removeDiscipline,
  removeGoal,
  removeScheduleEntry,
  removeSubtopic,
  removeCronograma,
  renameCronograma,
  saveGoal,
  setCronogramaFavorite,
  setSubtopicsEnabled,
  sortCronogramas,
  toggleChecklistItem,
  updateDiscipline,
  updateScheduleEntry,
  updateSubtopic,
  type DomainResult,
} from './planning';
import {
  createInitialState,
  type AppState,
  type Cronograma,
  type SessionRecord,
} from './types';

function expectOk<T>(result: DomainResult<T>): T {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function makeCronograma(overrides: Partial<Cronograma> = {}): Cronograma {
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

function addMath(cronograma: Cronograma, id = 'd1'): Cronograma {
  return expectOk(addDiscipline(cronograma, { name: 'Matemática' }, 1000, id));
}

const legacyRecord: SessionRecord = {
  id: 'r1',
  cronogramaId: 'c1',
  cronogramaName: 'Faculdade',
  disciplineId: 'd1',
  disciplineName: 'Matemática',
  localDate: '2026-12-22',
  startedAt: 1,
  endedAt: 2,
  focusSeconds: 120,
  status: 'concluida',
};

describe('cronogramas no estado', () => {
  it('cria cronograma vazio com nome normalizado e timestamps ISO', () => {
    const now = Date.UTC(2026, 11, 22, 12, 0, 0);
    const result = addCronograma(createInitialState(), { name: '  Faculdade   de Medicina ' }, now, 'c1');
    const state = expectOk(result);
    expect(state.schemaVersion).toBe(3);
    expect(state.cronogramas).toHaveLength(1);
    expect(state.cronogramas[0]).toEqual({
      id: 'c1',
      name: 'Faculdade de Medicina',
      favorite: false,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      disciplines: [],
      scheduleEntries: [],
      goals: [],
      sessions: [],
    });
    expect(findCronograma(state, 'c1')?.name).toBe('Faculdade de Medicina');
    expect(findCronograma(state, 'nope')).toBeUndefined();
    expect(findCronograma(state, undefined)).toBeUndefined();
  });

  it('rejeita nome vazio e duplicado, ignorando caixa e espaços', () => {
    let state = expectOk(
      addCronograma(createInitialState(), { name: 'Faculdade' }, 1000, 'c1'),
    );
    const empty = addCronograma(state, { name: '   ' }, 1000, 'c2');
    expect(empty).toEqual({ ok: false, error: 'Informe o nome do cronograma.' });

    const duplicate = addCronograma(state, { name: ' faculdade ' }, 1000, 'c2');
    expect(duplicate).toEqual({
      ok: false,
      error: 'Já existe um cronograma com esse nome.',
    });

    state = expectOk(addCronograma(state, { name: 'Concurso' }, 1000, 'c2'));
    expect(state.cronogramas.map((item) => item.name)).toEqual(['Faculdade', 'Concurso']);
  });

  it('isola dados entre cronogramas distintos permitindo disciplinas de mesmo nome', () => {
    let state = expectOk(addCronograma(createInitialState(), { name: 'Faculdade' }, 1000, 'c1'));
    state = expectOk(addCronograma(state, { name: 'Concurso' }, 1000, 'c2'));

    const c1 = addMath(findCronograma(state, 'c1')!, 'a1');
    const c2 = addMath(findCronograma(state, 'c2')!, 'b1');
    expect(c1.disciplines[0].name).toBe('Matemática');
    expect(c2.disciplines[0].name).toBe('Matemática');
    expect(c1.id).not.toBe(c2.id);

    const edited = expectOk(updateDiscipline(c1, 'a1', { name: 'Cálculo' }, 2000));
    expect(edited.disciplines[0].name).toBe('Cálculo');
    expect(c2.disciplines[0].name).toBe('Matemática');
  });

  it('permite trocar de cronograma conforme a sessão ativa', () => {
    const state = createInitialState();
    expect(canSwitchCronograma(state, 'c2')).toBe(true);

    const withActive: AppState = {
      ...state,
      activeSession: {
        id: 'sess',
        cronogramaId: 'c1',
        cronogramaName: 'Faculdade',
        localDate: '2026-12-22',
        startedAt: 1,
        preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
        blocks: [],
        breakSeconds: 300,
        phase: 'foco',
        pendingPhase: null,
        blockIndex: 0,
        phaseStartedAt: 1,
        focusSeconds: 0,
        frozenAt: null,
        heartbeatAt: 1,
        finished: false,
      },
    };
    expect(canSwitchCronograma(withActive, 'c1')).toBe(true);
    expect(canSwitchCronograma(withActive, 'c2')).toBe(false);
  });
});

describe('CRUD de disciplinas no cronograma', () => {
  it('cria disciplina válida com preset padrão, sem subtópicos e checklist pendente', () => {
    const cronograma = addMath(makeCronograma());
    expect(cronograma.disciplines).toHaveLength(1);
    const created = cronograma.disciplines[0];
    expect(created.id).toBe('d1');
    expect(created.name).toBe('Matemática');
    expect(created.subtopics).toEqual([]);
    expect(created.subtopicsEnabled).toBe(false);
    expect(created.checklistCompleted).toBe(false);
    expect(created.timerPreset).toEqual({ focusMinutes: 25, breakMinutes: 5, pauses: 1 });
    expect(created.createdAt).toBe(1000);
    expect(created.updatedAt).toBe(1000);
  });

  it('edita nome da disciplina e rejeita nome vazio ou duplicado', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(addDiscipline(cronograma, { name: 'FÃ­sica' }, 1000, 'd2'));

    const edited = expectOk(updateDiscipline(cronograma, 'd1', { name: 'Cálculo' }, 2000));
    expect(edited.disciplines[0].name).toBe('Cálculo');
    expect(edited.disciplines[0].updatedAt).toBe(2000);

    const empty = updateDiscipline(cronograma, 'd1', { name: '   ' }, 3000);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toBe('Informe o nome da disciplina.');

    const duplicate = updateDiscipline(cronograma, 'd1', { name: 'fÃ­sica' }, 3000);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.error).toBe('Já existe uma disciplina com esse nome.');

    const missing = updateDiscipline(cronograma, 'nope', { name: 'QuÃ­mica' });
    expect(missing).toEqual({ ok: false, error: 'Disciplina não encontrada.' });
  });

  it('remove disciplina em cascata, preservando registros históricos', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = {
      ...cronograma,
      scheduleEntries: [
        { id: 'e1', dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      ],
      goals: [{ id: 'g1', disciplineId: 'd1', targetMinutes: 600 }],
      sessions: [legacyRecord],
    };

    const removed = expectOk(removeDiscipline(cronograma, 'd1'));
    expect(removed.disciplines).toEqual([]);
    expect(removed.scheduleEntries).toEqual([]);
    expect(removed.goals).toEqual([]);
    expect(removed.sessions).toHaveLength(1);
    expect(removed.sessions[0].disciplineName).toBe('Matemática');

    expect(removeDiscipline(cronograma, 'nope')).toEqual({
      ok: false,
      error: 'Disciplina não encontrada.',
    });
  });
});

describe('subtópicos opcionais', () => {
  it('mantém disciplina sem subtópicos e permite habilitar e adicionar', () => {
    let cronograma = addMath(makeCronograma());
    expect(disciplineHasSubtopics(cronograma.disciplines[0])).toBe(false);

    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true, 2000));
    expect(cronograma.disciplines[0].subtopicsEnabled).toBe(true);
    expect(disciplineHasSubtopics(cronograma.disciplines[0])).toBe(false);

    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));
    expect(cronograma.disciplines[0].subtopics).toEqual([
      { id: 's1', name: 'Álgebra', completed: false },
    ]);
    expect(disciplineHasSubtopics(cronograma.disciplines[0])).toBe(true);
  });

  it('rejeita subtópico vazio ou duplicado e permite editar', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));

    const empty = addSubtopic(cronograma, 'd1', ' ', 4000);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toBe('Informe o nome do subtópico.');

    const duplicate = addSubtopic(cronograma, 'd1', 'álgebra', 4000);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error).toBe('Já existe um subtópico com esse nome nesta disciplina.');
    }

    const edited = expectOk(updateSubtopic(cronograma, 'd1', 's1', 'Geometria', 5000));
    expect(edited.disciplines[0].subtopics[0].name).toBe('Geometria');

    expect(addSubtopic(cronograma, 'nope', 'Álgebra')).toEqual({
      ok: false,
      error: 'Disciplina não encontrada.',
    });
    expect(updateSubtopic(cronograma, 'd1', 'nope', 'Álgebra')).toEqual({
      ok: false,
      error: 'Subtópico não encontrado.',
    });
  });

  it('remove subtópico, limpa grade e ajusta escopos das metas em cascata', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Geometria', 3000, 's2'));
    cronograma = {
      ...cronograma,
      disciplines: [
        ...cronograma.disciplines,
        {
          ...cronograma.disciplines[0],
          id: 'd2',
          name: 'FÃ­sica',
          subtopics: [{ id: 'f1', name: 'MecÃ¢nica' }],
        },
      ],
      scheduleEntries: [
        {
          id: 'e1',
          dayOfWeek: 1,
          startMinutes: 480,
          endMinutes: 540,
          disciplineId: 'd1',
          subtopicId: 's1',
        },
        {
          id: 'e2',
          dayOfWeek: 2,
          startMinutes: 480,
          endMinutes: 540,
          disciplineId: 'd1',
          subtopicId: 's2',
        },
      ],
      goals: [
        { id: 'gAll', disciplineId: 'd1', targetMinutes: 600 },
        { id: 'gBoth', disciplineId: 'd1', subtopicIds: ['s1', 's2'], targetMinutes: 120 },
        { id: 'gOne', disciplineId: 'd1', subtopicIds: ['s1'], deadline: '2026-12-31' },
        { id: 'gOther', disciplineId: 'd2', subtopicIds: ['f1'], targetMinutes: 60 },
      ],
      sessions: [
        {
          ...legacyRecord,
          subtopicId: 's1',
          subtopicName: 'Álgebra',
        },
      ],
    };

    const removed = expectOk(removeSubtopic(cronograma, 'd1', 's1', 4000));
    expect(removed.disciplines[0].subtopics).toEqual([{ id: 's2', name: 'Geometria', completed: false }]);
    expect(removed.scheduleEntries[0].subtopicId).toBeUndefined();
    expect(removed.scheduleEntries[1].subtopicId).toBe('s2');

    expect(removed.goals).toEqual([
      { id: 'gAll', disciplineId: 'd1', targetMinutes: 600 },
      { id: 'gBoth', disciplineId: 'd1', subtopicIds: ['s2'], targetMinutes: 120 },
      { id: 'gOther', disciplineId: 'd2', subtopicIds: ['f1'], targetMinutes: 60 },
    ]);
    expect(removed.sessions[0].subtopicName).toBe('Álgebra');

    expect(removeSubtopic(cronograma, 'd1', 'nope')).toEqual({
      ok: false,
      error: 'Subtópico não encontrado.',
    });
  });

  it('limpa referências de subtópico da grade ao desabilitar subtópicos', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));
    cronograma = {
      ...cronograma,
      scheduleEntries: [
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

    const disabled = expectOk(setSubtopicsEnabled(cronograma, 'd1', false, 4000));
    expect(disabled.disciplines[0].subtopicsEnabled).toBe(false);
    expect(disabled.scheduleEntries[0].subtopicId).toBeUndefined();
  });
});

describe('CRUD da grade semanal no cronograma', () => {
  it('adiciona, edita e remove entrada válida', () => {
    let cronograma = addMath(makeCronograma());
    const added = addScheduleEntry(
      cronograma,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      'e1',
    );
    cronograma = expectOk(added);
    expect(cronograma.scheduleEntries).toHaveLength(1);

    const edited = expectOk(
      updateScheduleEntry(cronograma, 'e1', {
        dayOfWeek: 2,
        startMinutes: 600,
        endMinutes: 700,
        disciplineId: 'd1',
      }),
    );
    expect(edited.scheduleEntries[0]).toMatchObject({
      id: 'e1',
      dayOfWeek: 2,
      startMinutes: 600,
      endMinutes: 700,
    });

    const removed = expectOk(removeScheduleEntry(edited, 'e1'));
    expect(removed.scheduleEntries).toEqual([]);

    expect(removeScheduleEntry(removed, 'nope')).toEqual({
      ok: false,
      error: 'Entrada da grade não encontrada.',
    });
  });

  it('rejeita disciplina de outro cronograma, horário inválido e sobreposição', () => {
    let cronograma = addMath(makeCronograma());
    const foreign = addScheduleEntry(cronograma, {
      dayOfWeek: 1,
      startMinutes: 480,
      endMinutes: 540,
      disciplineId: 'other',
    });
    expect(foreign).toEqual({
      ok: false,
      error: 'Selecione uma disciplina do cronograma.',
    });

    const invalid = addScheduleEntry(cronograma, {
      dayOfWeek: 1,
      startMinutes: 600,
      endMinutes: 600,
      disciplineId: 'd1',
    });
    expect(invalid.ok).toBe(false);

    const valid = addScheduleEntry(
      cronograma,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      'e1',
    );
    cronograma = expectOk(valid);
    const overlap = addScheduleEntry(cronograma, {
      dayOfWeek: 1,
      startMinutes: 500,
      endMinutes: 560,
      disciplineId: 'd1',
    });
    expect(overlap.ok).toBe(false);
    if (!overlap.ok) {
      expect(overlap.error).toBe('Já existe uma entrada da grade nesse dia e horário.');
    }

    const adjacent = addScheduleEntry(
      cronograma,
      { dayOfWeek: 1, startMinutes: 540, endMinutes: 600, disciplineId: 'd1' },
      'e2',
    );
    expect(adjacent.ok).toBe(true);

    const other = addMath(makeCronograma({ id: 'c2', name: 'Concurso' }));
    const otherEntry = addScheduleEntry(
      other,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
      'e1',
    );
    expect(otherEntry.ok).toBe(true);
  });

  it('exige subtópico ao agendar disciplina com subtópicos', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));

    const missing = addScheduleEntry(cronograma, {
      dayOfWeek: 1,
      startMinutes: 480,
      endMinutes: 540,
      disciplineId: 'd1',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe('Selecione um subtópico da disciplina.');

    const withSubtopic = addScheduleEntry(
      cronograma,
      { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1', subtopicId: 's1' },
      'e1',
    );
    expect(withSubtopic.ok).toBe(true);
  });
});

describe('metas no cronograma', () => {
  it('permite várias metas por disciplina e edita ou remove somente pelo ID', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));

    cronograma = expectOk(
      saveGoal(cronograma, { disciplineId: 'd1', targetMinutes: 600 }, 'g1'),
    );
    cronograma = expectOk(
      saveGoal(
        cronograma,
        { disciplineId: 'd1', targetMinutes: null, deadline: '2026-12-31' },
        'g2',
      ),
    );
    cronograma = expectOk(
      saveGoal(
        cronograma,
        {
          disciplineId: 'd1',
          scope: 'subtopics',
          subtopicIds: ['s1'],
          targetMinutes: 120,
        },
        'g3',
      ),
    );

    expect(cronograma.goals).toEqual([
      { id: 'g1', disciplineId: 'd1', targetMinutes: 600 },
      { id: 'g2', disciplineId: 'd1', deadline: '2026-12-31' },
      {
        id: 'g3',
        disciplineId: 'd1',
        targetMinutes: 120,
        subtopicIds: ['s1'],
      },
    ]);

    const edited = expectOk(
      saveGoal(cronograma, { id: 'g1', disciplineId: 'd1', targetMinutes: 900 }),
    );
    expect(edited.goals).toEqual([
      { id: 'g1', disciplineId: 'd1', targetMinutes: 900 },
      { id: 'g2', disciplineId: 'd1', deadline: '2026-12-31' },
      {
        id: 'g3',
        disciplineId: 'd1',
        targetMinutes: 120,
        subtopicIds: ['s1'],
      },
    ]);

    const removed = expectOk(removeGoal(edited, 'g2'));
    expect(removed.goals.map((goal) => goal.id)).toEqual(['g1', 'g3']);

    expect(removeGoal(removed, 'nope')).toEqual({ ok: false, error: 'Meta não encontrada.' });
  });

  it('rejeita meta inválida, disciplina ausente, ID inexistente e escopo inválido', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 3000, 's1'));

    expect(saveGoal(cronograma, { disciplineId: 'd1' })).toEqual({
      ok: false,
      error: 'Informe uma carga horária maior que zero ou um prazo.',
    });
    expect(saveGoal(cronograma, { disciplineId: 'nope', targetMinutes: 60 })).toEqual({
      ok: false,
      error: 'Selecione uma disciplina.',
    });
    expect(
      saveGoal(cronograma, { id: 'nope', disciplineId: 'd1', targetMinutes: 60 }),
    ).toEqual({ ok: false, error: 'Meta não encontrada.' });

    const emptyScope = saveGoal(cronograma, {
      disciplineId: 'd1',
      targetMinutes: 60,
      scope: 'subtopics',
      subtopicIds: [],
    });
    expect(emptyScope).toEqual({
      ok: false,
      error: 'Selecione ao menos um subtópico para o escopo da meta.',
    });

    const foreignScope = saveGoal(cronograma, {
      disciplineId: 'd1',
      targetMinutes: 60,
      scope: 'subtopics',
      subtopicIds: ['nope'],
    });
    expect(foreignScope).toEqual({
      ok: false,
      error: 'Selecione apenas subtópicos existentes da disciplina escolhida.',
    });

    const wholeScopeWithIds = expectOk(
      saveGoal(cronograma, {
        disciplineId: 'd1',
        targetMinutes: 60,
        scope: 'all',
        subtopicIds: ['s1'],
      }),
    );
    const saved = wholeScopeWithIds.goals[0];
    expect(saved.subtopicIds).toBeUndefined();
  });
});

describe('gerenciamento, ordenação e filtro de cronogramas', () => {
  function stateWithCronogramas(...cronogramas: Cronograma[]): AppState {
    return { ...createInitialState(), cronogramas };
  }

  const richCronograma = makeCronograma({
    id: 'c1',
    name: 'Faculdade',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    disciplines: [
      {
        id: 'd1',
        name: 'Matemática',
        subtopicsEnabled: true,
        subtopics: [{ id: 's1', name: 'Álgebra' }],
        timerPreset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
        createdAt: 10,
        updatedAt: 20,
      },
    ],
    scheduleEntries: [
      {
        id: 'e1',
        dayOfWeek: 1,
        startMinutes: 480,
        endMinutes: 540,
        disciplineId: 'd1',
        subtopicId: 's1',
      },
    ],
    goals: [{ id: 'g1', disciplineId: 'd1', subtopicIds: ['s1'], targetMinutes: 60 }],
    sessions: [legacyRecord],
  });

  it('renomeia validando nome, ignorando o próprio cronograma e preservando dados e createdAt', () => {
    const state = stateWithCronogramas(
      richCronograma,
      makeCronograma({ id: 'c2', name: 'Concurso' }),
    );
    const now = Date.UTC(2026, 11, 22, 12, 0, 0);
    const renamed = expectOk(renameCronograma(state, 'c1', '  Novo   Nome ', now));
    const updated = renamed.cronogramas[0];
    expect(updated.name).toBe('Novo Nome');
    expect(updated.createdAt).toBe(richCronograma.createdAt);
    expect(updated.updatedAt).toBe(new Date(now).toISOString());
    expect(updated.disciplines).toEqual(richCronograma.disciplines);
    expect(updated.scheduleEntries).toEqual(richCronograma.scheduleEntries);
    expect(updated.goals).toEqual(richCronograma.goals);
    expect(updated.sessions).toEqual(richCronograma.sessions);
    expect(updated.favorite).toBe(false);
    expect(renamed.cronogramas[1]).toBe(state.cronogramas[1]);
    expect(state.cronogramas[0].name).toBe('Faculdade');

    // O próprio cronograma é ignorado na checagem (mesmo nome com caixa diferente).
    expect(renameCronograma(state, 'c1', 'FACULDADE', now).ok).toBe(true);
    expect(renameCronograma(state, 'c1', '   ', now)).toEqual({
      ok: false,
      error: 'Informe o nome do cronograma.',
    });
    expect(renameCronograma(state, 'c1', ' concurso ', now)).toEqual({
      ok: false,
      error: 'Já existe um cronograma com esse nome.',
    });
    expect(renameCronograma(state, 'nope', 'Outro', now)).toEqual({
      ok: false,
      error: 'Cronograma não encontrado.',
    });
  });

  it('favorita e desfavorita alterando apenas o booleano favorite', () => {
    const state = stateWithCronogramas(
      richCronograma,
      makeCronograma({ id: 'c2', name: 'Concurso' }),
    );
    const favorited = expectOk(setCronogramaFavorite(state, 'c1', true));
    expect(favorited.cronogramas[0]).toEqual({ ...richCronograma, favorite: true });
    expect(favorited.cronogramas[1]).toBe(state.cronogramas[1]);
    expect(state.cronogramas[0].favorite).toBe(false);

    const unfavorited = expectOk(setCronogramaFavorite(favorited, 'c1', false));
    expect(unfavorited.cronogramas[0]).toEqual(richCronograma);
    expect(setCronogramaFavorite(state, 'nope', true)).toEqual({
      ok: false,
      error: 'Cronograma não encontrado.',
    });
  });

  it('exclui o cronograma inteiro com todos os dados aninhados', () => {
    const state = stateWithCronogramas(
      richCronograma,
      makeCronograma({ id: 'c2', name: 'Concurso' }),
    );
    const removed = expectOk(removeCronograma(state, 'c1'));
    expect(removed.cronogramas.map((item) => item.id)).toEqual(['c2']);
    expect(removed.cronogramas[0]).toBe(state.cronogramas[1]);
    expect(state.cronogramas).toHaveLength(2);
    expect(removeCronograma(removed, 'c2').ok).toBe(true);
    expect(expectOk(removeCronograma(removed, 'c2')).cronogramas).toEqual([]);
    expect(removeCronograma(state, 'nope')).toEqual({
      ok: false,
      error: 'Cronograma não encontrado.',
    });
  });

  it('ordena favoritos sempre primeiro por data de criação e por nome pt-BR com desempate estável', () => {
    const favoritoZebra = makeCronograma({
      id: 'f1',
      name: 'Zebra',
      favorite: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const favoritoAlgebraA = makeCronograma({
      id: 'f2',
      name: 'Álgebra',
      favorite: true,
      createdAt: '2026-03-01T00:00:00.000Z',
    });
    const favoritoAlgebraB = makeCronograma({
      id: 'f3',
      name: 'algebra',
      favorite: true,
      createdAt: '2026-03-01T00:00:00.000Z',
    });
    const biologia = makeCronograma({
      id: 'n1',
      name: 'Biologia',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    const fisica = makeCronograma({
      id: 'n2',
      name: 'FÃ­sica',
      createdAt: '2026-04-01T00:00:00.000Z',
    });
    const quimica = makeCronograma({
      id: 'n3',
      name: 'QuÃ­mica',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    const all = [favoritoZebra, biologia, favoritoAlgebraB, fisica, quimica, favoritoAlgebraA];
    const originalIds = all.map((item) => item.id);

    expect(sortCronogramas(all).map((item) => item.id)).toEqual([
      'f2',
      'f3',
      'f1',
      'n2',
      'n1',
      'n3',
    ]);
    expect(sortCronogramas(all, 'created-desc').map((item) => item.id)).toEqual([
      'f2',
      'f3',
      'f1',
      'n2',
      'n1',
      'n3',
    ]);
    expect(sortCronogramas(all, 'created-asc').map((item) => item.id)).toEqual([
      'f1',
      'f2',
      'f3',
      'n1',
      'n3',
      'n2',
    ]);
    expect(sortCronogramas(all, 'name-asc').map((item) => item.id)).toEqual([
      'f2',
      'f3',
      'f1',
      'n1',
      'n2',
      'n3',
    ]);
    expect(sortCronogramas(all, 'name-desc').map((item) => item.id)).toEqual([
      'f1',
      'f2',
      'f3',
      'n3',
      'n2',
      'n1',
    ]);
    expect(all.map((item) => item.id)).toEqual(originalIds);
  });

  it('filtra somente favoritos mantendo a ordenação escolhida', () => {
    const favoritoB = makeCronograma({
      id: 'f1',
      name: 'Zebra',
      favorite: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const favoritoA = makeCronograma({
      id: 'f2',
      name: 'Álgebra',
      favorite: true,
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    const normal = makeCronograma({
      id: 'n1',
      name: 'Biologia',
      createdAt: '2026-03-01T00:00:00.000Z',
    });
    const all = [favoritoB, normal, favoritoA];
    expect(sortCronogramas(all, 'name-asc', 'favoritos').map((item) => item.id)).toEqual([
      'f2',
      'f1',
    ]);
    expect(sortCronogramas(all, 'created-asc', 'favoritos').map((item) => item.id)).toEqual([
      'f1',
      'f2',
    ]);
    expect(sortCronogramas([normal], 'created-desc', 'favoritos')).toEqual([]);
  });
});


describe('checklist de assuntos por disciplina', () => {
  it('usa a disciplina como item quando não há subtópicos', () => {
    let cronograma = addMath(makeCronograma());
    let progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress).toMatchObject({ total: 1, completed: 0, percent: 0 });
    expect(progress.items[0]).toMatchObject({ label: 'Matemática', completed: false });

    cronograma = expectOk(toggleChecklistItem(cronograma, 'd1'));
    progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress).toMatchObject({ total: 1, completed: 1, percent: 100 });
    expect(progress.items[0].completed).toBe(true);
  });

  it('lista subtópicos como itens e calcula percentual', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 1000, 's1'));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Geometria', 1000, 's2'));

    let progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress.total).toBe(2);
    expect(progress.completed).toBe(0);
    expect(progress.percent).toBe(0);

    cronograma = expectOk(toggleChecklistItem(cronograma, 'd1', 's1'));
    progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress.completed).toBe(1);
    expect(progress.percent).toBe(50);
    expect(progress.items.find((i) => i.subtopicId === 's1')?.completed).toBe(true);
    expect(progress.items.find((i) => i.subtopicId === 's2')?.completed).toBe(false);
  });

  it('não gera itens marcáveis quando subtópicos estão habilitados mas vazios', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    const progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress).toMatchObject({ total: 0, completed: 0, percent: 0, items: [] });
  });

  it('preserva conclusão ao renomear e remove estado ao excluir subtópico', () => {
    let cronograma = addMath(makeCronograma());
    cronograma = expectOk(setSubtopicsEnabled(cronograma, 'd1', true));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Álgebra', 1000, 's1'));
    cronograma = expectOk(addSubtopic(cronograma, 'd1', 'Geometria', 1000, 's2'));
    cronograma = expectOk(toggleChecklistItem(cronograma, 'd1', 's1'));

    cronograma = expectOk(updateSubtopic(cronograma, 'd1', 's1', 'Álgebra I', 2000));
    let progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress.items.find((i) => i.subtopicId === 's1')).toMatchObject({
      label: 'Álgebra I',
      completed: true,
    });

    cronograma = expectOk(removeSubtopic(cronograma, 'd1', 's1'));
    progress = getDisciplineChecklistProgress(cronograma.disciplines[0]);
    expect(progress.total).toBe(1);
    expect(progress.items[0]).toMatchObject({ subtopicId: 's2', completed: false });
  });
});
