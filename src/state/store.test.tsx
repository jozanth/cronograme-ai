import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  loadState,
  saveState,
  STATE_STORAGE_KEY,
} from '../domain/storage';
import { combinedDayTotal } from '../domain/records';
import { localDate } from '../domain/time';
import {
  advanceSession,
  createSessionSnapshot,
  startPendingPhase,
} from '../domain/timer';
import { makeRecord } from '../test/fixtures';
import {
  DEFAULT_TIMER_PRESET,
  type AppState,
  type Cronograma,
  type Discipline,
  type SessionRecord,
  type TimerPreset,
} from '../domain/types';
import {
  AppStoreProvider,
  useAppStore,
  type AppStoreValue,
  type CreateCronogramaResult,
} from './store';

let currentStore: AppStoreValue | null = null;

function Probe() {
  const store = useAppStore();
  currentStore = store;
  const selected = store.selectedCronograma;
  const firstDiscipline = selected?.disciplines[0];
  return (
    <div>
      <p data-testid="cronogramas">
        {store.state.cronogramas.map((item) => item.name).join(', ')}
      </p>
      <p data-testid="combined-total">
        {combinedDayTotal(store.state, localDate())}
      </p>
      <p data-testid="disciplines">
        {selected
          ? selected.disciplines.map((item) => item.name).join(', ')
          : 'sem selecao'}
      </p>
      <p data-testid="all-records">
        {store.state.cronogramas.reduce(
          (sum, item) => sum + item.sessions.length,
          0,
        )}
      </p>
      <p data-testid="active">
        {store.state.activeSession ? store.state.activeSession.id : 'nenhuma'}
      </p>
      <p data-testid="transition-mode">{store.state.blockTransitionMode}</p>
      <p data-testid="preset">
        {firstDiscipline
          ? `${firstDiscipline.timerPreset.focusMinutes}/${firstDiscipline.timerPreset.breakMinutes}/${firstDiscipline.timerPreset.pauses}`
          : 'sem disciplina'}
      </p>
      <p data-testid="view">{store.navigation.view}</p>
      <p data-testid="selected">{selected ? selected.id : 'nenhum'}</p>
      <p data-testid="warning">{store.warning ?? ''}</p>
      <p data-testid="notice">{store.notice ?? ''}</p>
      <p data-testid="panel-alert">{store.panelAlert ?? ''}</p>
    </div>
  );
}

function renderStore() {
  return render(
    <AppStoreProvider>
      <Probe />
    </AppStoreProvider>,
  );
}

function getStore(): AppStoreValue {
  if (!currentStore) throw new Error('Store ainda não foi renderizado.');
  return currentStore;
}

function makeDiscipline(
  id: string,
  name: string,
  timerPreset: TimerPreset = { ...DEFAULT_TIMER_PRESET },
): Discipline {
  return {
    id,
    name,
    subtopicsEnabled: false,
    subtopics: [],
    timerPreset,
    createdAt: 1,
    updatedAt: 1,
  };
}

function makeCronograma(
  id: string,
  name: string,
  overrides: Partial<Cronograma> = {},
): Cronograma {
  return {
    id,
    name,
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

function stateWith(...cronogramas: Cronograma[]): AppState {
  return {
    schemaVersion: 2,
    cronogramas,
    activeSession: null,
    blockTransitionMode: 'manual',
  };
}

function sessionSnapshot(
  cronograma: Pick<Cronograma, 'id' | 'name'>,
  disciplines: Array<{ id: string; name: string }>,
  now: number,
  id: string,
  options: { preset?: TimerPreset; focusSeconds?: number } = {},
) {
  const preset = options.preset ?? { ...DEFAULT_TIMER_PRESET };
  return createSessionSnapshot({
    cronograma,
    blocks: disciplines.map((discipline) => ({
      disciplineId: discipline.id,
      disciplineName: discipline.name,
      focusSeconds: options.focusSeconds ?? 1500,
    })),
    preset,
    breakSeconds: preset.breakMinutes * 60,
    now,
    id,
  });
}

beforeEach(() => {
  currentStore = null;
});

describe('store central v2 e persistência', () => {
  it('carrega vazio no Painel e persiste cronograma e disciplina entre recargas', () => {
    const first = renderStore();
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('');
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('selected')).toHaveTextContent('nenhum');
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');

    let created: CreateCronogramaResult = { ok: false };
    act(() => {
      created = getStore().createCronograma('  Faculdade  ');
    });
    expect(created.ok).toBe(true);
    const newId = created.id as string;
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Faculdade');
    expect(screen.getByTestId('view')).toHaveTextContent('planejamento');
    expect(screen.getByTestId('selected')).toHaveTextContent(newId);

    act(() => {
      getStore().dispatch({
        type: 'discipline/add',
        cronogramaId: newId,
        name: 'Matemática',
        now: 1000,
        id: 'd1',
      });
    });
    expect(screen.getByTestId('disciplines')).toHaveTextContent('Matemática');

    const persisted = loadState().state;
    expect(persisted.cronogramas).toHaveLength(1);
    expect(persisted.cronogramas[0].name).toBe('Faculdade');
    expect(persisted.cronogramas[0].disciplines[0].id).toBe('d1');

    first.unmount();
    renderStore();
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Faculdade');
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('selected')).toHaveTextContent('nenhum');
  });

  it('mantém dados de cada cronograma isolados após novo carregamento', () => {
    saveState(
      stateWith(
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Física')],
        }),
        makeCronograma('c2', 'Concurso', {
          disciplines: [makeDiscipline('d1', 'Física')],
        }),
      ),
    );
    renderStore();

    act(() => {
      const store = getStore();
      store.dispatch({
        type: 'discipline/add',
        cronogramaId: 'c1',
        name: 'Matemática',
        now: 1000,
        id: 'a',
      });
      store.dispatch({
        type: 'discipline/add',
        cronogramaId: 'c2',
        name: 'Matemática',
        now: 1000,
        id: 'b',
      });
      store.dispatch({
        type: 'discipline/update',
        cronogramaId: 'c1',
        id: 'a',
        name: 'Cálculo',
        now: 2000,
      });
    });

    const persisted = loadState().state;
    expect(
      persisted.cronogramas
        .find((item) => item.id === 'c1')
        ?.disciplines.map((item) => item.name),
    ).toEqual(['Física', 'Cálculo']);
    expect(
      persisted.cronogramas
        .find((item) => item.id === 'c2')
        ?.disciplines.map((item) => item.name),
    ).toEqual(['Física', 'Matemática']);
  });

  it('aplica ações de planejamento somente no cronograma informado', () => {
    saveState(
      stateWith(
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
        makeCronograma('c2', 'Concurso', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
      ),
    );
    renderStore();

    act(() => {
      const store = getStore();
      store.dispatch({
        type: 'schedule/add',
        cronogramaId: 'c1',
        draft: { dayOfWeek: 1, startMinutes: 480, endMinutes: 540, disciplineId: 'd1' },
        id: 'e1',
      });
      store.dispatch({
        type: 'goal/save',
        cronogramaId: 'c1',
        disciplineId: 'd1',
        targetMinutes: 60,
        newId: 'g1',
      });
      store.dispatch({
        type: 'subtopic/toggle',
        cronogramaId: 'c1',
        disciplineId: 'd1',
        enabled: true,
        now: 2000,
      });
      store.dispatch({
        type: 'discipline/remove',
        cronogramaId: 'inexistente',
        id: 'd1',
      });
    });

    const state = loadState().state;
    const c1 = state.cronogramas.find((item) => item.id === 'c1');
    const c2 = state.cronogramas.find((item) => item.id === 'c2');
    expect(c1?.scheduleEntries).toHaveLength(1);
    expect(c1?.goals).toHaveLength(1);
    expect(c1?.disciplines[0].subtopicsEnabled).toBe(true);
    expect(c2?.scheduleEntries).toEqual([]);
    expect(c2?.goals).toEqual([]);
    expect(c2?.disciplines[0].subtopicsEnabled).toBe(false);
  });

  it('recupera sessão ativa como interrompida ao carregar e não duplica ao recarregar', () => {
    const now = 1_000_000;
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    const snapshot = sessionSnapshot(
      cronograma,
      [{ id: 'd1', name: 'Matemática' }],
      now,
      'sess-1',
      { focusSeconds: 1500 },
    );
    saveState({
      ...stateWith(cronograma),
      activeSession: { ...snapshot, heartbeatAt: now + 90_000 },
    });

    const first = renderStore();
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    expect(screen.getByTestId('all-records')).toHaveTextContent('1');
    expect(screen.getByTestId('view')).toHaveTextContent('painel');

    const persisted = loadState().state;
    expect(persisted.activeSession).toBeNull();
    expect(persisted.cronogramas[0].sessions).toHaveLength(1);
    expect(persisted.cronogramas[0].sessions[0]).toMatchObject({
      id: 'record_sess-1_0',
      sessionId: 'sess-1',
      blockIndex: 0,
      status: 'interrompida',
      focusSeconds: 90,
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      disciplineName: 'Matemática',
    });

    first.unmount();
    renderStore();
    expect(screen.getByTestId('all-records')).toHaveTextContent('1');
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(1);
  });

  it('recupera sessão ativa em espera sem contar o bloco não iniciado nem duplicar registros', () => {
    const now = 1_000_000;
    const base = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    const snapshot = sessionSnapshot(
      base,
      [
        { id: 'd1', name: 'Matemática' },
        { id: 'd1', name: 'Matemática' },
      ],
      now,
      'sess-wait',
      { focusSeconds: 1500 },
    );
    const atWait = advanceSession(snapshot, now + 1500 * 1000);
    expect(atWait.completed).toBe(false);
    expect(atWait.snapshot.pendingPhase).toBe('intervalo');
    expect(atWait.completedRecords).toHaveLength(1);

    saveState({
      ...stateWith({ ...base, sessions: atWait.completedRecords }),
      activeSession: { ...atWait.snapshot, heartbeatAt: now + 10_000 * 1000 },
    });

    renderStore();
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    expect(screen.getByTestId('all-records')).toHaveTextContent('1');
    const persisted = loadState().state;
    expect(persisted.activeSession).toBeNull();
    expect(persisted.cronogramas[0].sessions).toHaveLength(1);
    expect(persisted.cronogramas[0].sessions[0]).toMatchObject({
      sessionId: 'sess-wait',
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 1500,
    });
  });

  it('persiste a preferência global de transição entre recargas e ignora valores inválidos', () => {
    saveState(
      stateWith(
        makeCronograma('c1', 'Faculdade'),
        makeCronograma('c2', 'Concurso'),
      ),
    );
    const first = renderStore();
    expect(screen.getByTestId('transition-mode')).toHaveTextContent('manual');

    act(() => {
      getStore().dispatch({
        type: 'preferences/block-transition-mode',
        mode: 'automatic',
      });
    });
    expect(screen.getByTestId('transition-mode')).toHaveTextContent('automatic');
    expect(loadState().state.blockTransitionMode).toBe('automatic');

    act(() => {
      getStore().dispatch({
        type: 'preferences/block-transition-mode',
        mode: 'invalido' as 'manual',
      });
    });
    expect(screen.getByTestId('transition-mode')).toHaveTextContent('automatic');
    expect(loadState().state.blockTransitionMode).toBe('automatic');

    first.unmount();
    renderStore();
    expect(screen.getByTestId('transition-mode')).toHaveTextContent('automatic');

    act(() => {
      getStore().selectCronograma('c2');
      getStore().dispatch({
        type: 'preferences/block-transition-mode',
        mode: 'manual',
      });
    });
    expect(screen.getByTestId('transition-mode')).toHaveTextContent('manual');
    expect(loadState().state.blockTransitionMode).toBe('manual');
  });

  it('recupera sessão ativa no modo Automático avançando todos os blocos vencidos', () => {
    const now = 1_000_000;
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    const preset = { focusMinutes: 1, breakMinutes: 1, pauses: 1 };
    const snapshot = sessionSnapshot(
      cronograma,
      [
        { id: 'd1', name: 'Matemática' },
        { id: 'd1', name: 'Matemática' },
      ],
      now,
      'sess-auto',
      { preset, focusSeconds: 60 },
    );
    saveState({
      ...stateWith(cronograma),
      blockTransitionMode: 'automatic',
      activeSession: { ...snapshot, heartbeatAt: now + 180_000 },
    });

    const first = renderStore();
    expect(screen.getByTestId('transition-mode')).toHaveTextContent('automatic');
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    expect(screen.getByTestId('all-records')).toHaveTextContent('2');

    const persisted = loadState().state;
    expect(persisted.activeSession).toBeNull();
    expect(persisted.blockTransitionMode).toBe('automatic');
    const records = persisted.cronogramas[0].sessions;
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(records.map((record) => record.status)).toEqual(['concluida', 'concluida']);
    expect(records.map((record) => record.focusSeconds)).toEqual([60, 60]);
    expect(records.map((record) => record.endedAt)).toEqual([now + 60_000, now + 180_000]);

    first.unmount();
    renderStore();
    expect(screen.getByTestId('all-records')).toHaveTextContent('2');
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(2);
  });

  it('aplica a preferência no flush de pagehide durante sessão ativa', () => {
    const now = 3_000_000;
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const cronograma = makeCronograma('c1', 'Faculdade', {
        disciplines: [makeDiscipline('d1', 'Matemática')],
      });
      const preset = { focusMinutes: 1, breakMinutes: 1, pauses: 1 };
      saveState({ ...stateWith(cronograma), blockTransitionMode: 'automatic' });
      renderStore();

      const snapshot = sessionSnapshot(
        cronograma,
        [
          { id: 'd1', name: 'Matemática' },
          { id: 'd1', name: 'Matemática' },
        ],
        now,
        'sess-flush',
        { preset, focusSeconds: 60 },
      );
      act(() => {
        getStore().dispatch({
          type: 'session/start',
          snapshot,
          preset,
          now,
        });
      });

      dateNow.mockReturnValue(now + 60_000);
      act(() => {
        window.dispatchEvent(new Event('pagehide'));
      });

      const flushed = loadState().state;
      expect(flushed.activeSession).toMatchObject({
        id: 'sess-flush',
        phase: 'intervalo',
        pendingPhase: null,
        blockIndex: 0,
        phaseStartedAt: now + 60_000,
      });
      expect(flushed.cronogramas[0].sessions).toHaveLength(1);
      expect(flushed.cronogramas[0].sessions[0]).toMatchObject({
        blockIndex: 0,
        status: 'concluida',
        focusSeconds: 60,
      });
    } finally {
      dateNow.mockRestore();
    }
  });

  it('descarta snapshot ativo órfão com aviso e sem criar registro', () => {
    const now = 2_000_000;
    const snapshot = sessionSnapshot(
      { id: 'fantasma', name: 'Cronograma removido' },
      [{ id: 'd1', name: 'Matemática' }],
      now,
      'sess-orfa',
    );
    saveState({
      ...stateWith(
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
      ),
      activeSession: { ...snapshot, heartbeatAt: now + 30_000 },
    });
    renderStore();

    expect(screen.getByTestId('warning')).toHaveTextContent(
      'A sessão ativa foi descartada porque o cronograma de origem não existe mais. Nenhum registro foi criado.',
    );
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    expect(screen.getByTestId('all-records')).toHaveTextContent('0');
    expect(loadState().state.activeSession).toBeNull();
    expect(loadState().state.cronogramas[0].sessions).toEqual([]);

    act(() => {
      getStore().dismissWarning();
    });
    expect(screen.getByTestId('warning')).toHaveTextContent('');
  });
});

describe('ações de sessão no store', () => {
  it('atualiza o preset das disciplinas participantes no cronograma de origem', () => {
    const c1 = makeCronograma('c1', 'Faculdade', {
      disciplines: [
        makeDiscipline('d1', 'Matemática'),
        makeDiscipline('d2', 'Física'),
        makeDiscipline('d3', 'Química'),
      ],
    });
    const c2 = makeCronograma('c2', 'Concurso', {
      disciplines: [makeDiscipline('x1', 'Matemática')],
    });
    saveState(stateWith(c1, c2));
    renderStore();

    const now = 500_000;
    const newPreset = { focusMinutes: 30, breakMinutes: 8, pauses: 2 };
    const snapshot = sessionSnapshot(
      c1,
      [
        { id: 'd1', name: 'Matemática' },
        { id: 'd2', name: 'Física' },
      ],
      now,
      'sess-2',
      { preset: newPreset },
    );

    act(() => {
      const store = getStore();
      store.dispatch({ type: 'session/start', snapshot, preset: newPreset, now });
      // Nova tentativa de iniciar com sessão ativa é ignorada.
      store.dispatch({
        type: 'session/start',
        snapshot: sessionSnapshot(c2, [{ id: 'x1', name: 'Matemática' }], now, 'sess-3'),
        preset: newPreset,
        now,
      });
      store.dispatch({
        type: 'session/update',
        snapshot: { ...snapshot, heartbeatAt: now + 30_000 },
      });
      store.dispatch({
        type: 'session/update',
        snapshot: { ...snapshot, id: 'outra', heartbeatAt: now + 60_000 },
      });
    });

    expect(screen.getByTestId('active')).toHaveTextContent('sess-2');
    const state = loadState().state;
    expect(state.activeSession).toMatchObject({
      id: 'sess-2',
      cronogramaId: 'c1',
      heartbeatAt: now + 30_000,
    });
    const updatedC1 = state.cronogramas.find((item) => item.id === 'c1');
    expect(updatedC1?.disciplines.find((item) => item.id === 'd1')?.timerPreset).toEqual(newPreset);
    expect(updatedC1?.disciplines.find((item) => item.id === 'd2')?.timerPreset).toEqual(newPreset);
    expect(updatedC1?.disciplines.find((item) => item.id === 'd3')?.timerPreset).toEqual(
      DEFAULT_TIMER_PRESET,
    );
    expect(
      state.cronogramas
        .find((item) => item.id === 'c2')
        ?.disciplines.find((item) => item.id === 'x1')?.timerPreset,
    ).toEqual(DEFAULT_TIMER_PRESET);
  });

  it('não sobrescreve presets ao iniciar no modo Dia da grade', () => {
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    saveState(stateWith(cronograma));
    renderStore();

    const preset = { focusMinutes: 45, breakMinutes: 10, pauses: 1 };
    const snapshot = sessionSnapshot(
      cronograma,
      [{ id: 'd1', name: 'Matemática' }],
      1000,
      'sess-grade',
      { preset },
    );
    act(() => {
      getStore().dispatch({
        type: 'session/start',
        snapshot,
        preset,
        now: 1000,
        updatePresets: false,
      });
    });
    const state = loadState().state;
    expect(state.activeSession?.cronogramaId).toBe('c1');
    expect(state.cronogramas[0].disciplines[0].timerPreset).toEqual(DEFAULT_TIMER_PRESET);
  });

  it('grava registros por bloco no cronograma de origem com idempotência', () => {
    const c1 = makeCronograma('c1', 'Faculdade', {
      disciplines: [
        makeDiscipline('d1', 'Matemática'),
        makeDiscipline('d2', 'Física'),
      ],
    });
    const c2 = makeCronograma('c2', 'Concurso', {
      disciplines: [makeDiscipline('x1', 'Matemática')],
    });
    saveState(stateWith(c1, c2));
    renderStore();

    const now = 1_000_000;
    const preset = { focusMinutes: 25, breakMinutes: 5, pauses: 1 };
    const snapshot = sessionSnapshot(
      c1,
      [
        { id: 'd1', name: 'Matemática' },
        { id: 'd2', name: 'Física' },
      ],
      now,
      'sess-advance',
      { preset, focusSeconds: 1500 },
    );

    act(() => {
      getStore().dispatch({ type: 'session/start', snapshot, preset, now });
    });

    // Navegar ao Painel não interrompe nem muda o cronograma de origem.
    act(() => {
      getStore().navigate('painel');
    });
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('active')).toHaveTextContent('sess-advance');

    const firstAdvance = advanceSession(snapshot, now + 1500 * 1000);
    expect(firstAdvance.completed).toBe(false);
    expect(firstAdvance.snapshot.pendingPhase).toBe('intervalo');
    expect(firstAdvance.completedRecords).toHaveLength(1);
    act(() => {
      const store = getStore();
      const action = {
        type: 'session/advance' as const,
        snapshot: firstAdvance.snapshot,
        records: firstAdvance.completedRecords,
        completed: false,
      };
      store.dispatch(action);
      store.dispatch(action);
    });

    let state = loadState().state;
    expect(state.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: 'intervalo',
      blockIndex: 0,
    });
    expect(state.cronogramas.find((item) => item.id === 'c1')?.sessions).toHaveLength(1);

    const waiting = state.activeSession!;
    // Não aceita iniciar sem aguardar ou com fase divergente da espera.
    act(() => {
      getStore().dispatch({ type: 'session/start-next', snapshot: waiting });
      getStore().dispatch({
        type: 'session/start-next',
        snapshot: { ...waiting, phase: 'foco', pendingPhase: null },
      });
    });
    expect(loadState().state.activeSession?.pendingPhase).toBe('intervalo');

    const intervalStarted = startPendingPhase(waiting, now + 1500 * 1000);
    act(() => {
      getStore().dispatch({ type: 'session/start-next', snapshot: intervalStarted });
    });
    state = loadState().state;
    expect(state.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      blockIndex: 0,
      phaseStartedAt: now + 1500 * 1000,
      heartbeatAt: now + 1500 * 1000,
    });

    const breakEnd = advanceSession(intervalStarted, now + 1800 * 1000);
    expect(breakEnd.completed).toBe(false);
    expect(breakEnd.snapshot.pendingPhase).toBe('foco');
    expect(breakEnd.snapshot.blockIndex).toBe(1);
    expect(breakEnd.completedRecords).toEqual([]);
    act(() => {
      getStore().dispatch({
        type: 'session/advance',
        snapshot: breakEnd.snapshot,
        records: breakEnd.completedRecords,
        completed: false,
      });
    });
    state = loadState().state;
    expect(state.activeSession).toMatchObject({
      phase: 'foco',
      pendingPhase: 'foco',
      blockIndex: 1,
    });

    const focus2Started = startPendingPhase(breakEnd.snapshot, now + 1800 * 1000);
    act(() => {
      getStore().dispatch({ type: 'session/start-next', snapshot: focus2Started });
    });

    const finalAdvance = advanceSession(focus2Started, now + (1500 + 300 + 1500) * 1000);
    expect(finalAdvance.completed).toBe(true);
    expect(finalAdvance.completedRecords).toHaveLength(1);
    act(() => {
      getStore().dispatch({
        type: 'session/advance',
        snapshot: finalAdvance.snapshot,
        records: finalAdvance.completedRecords,
        completed: true,
      });
    });

    state = loadState().state;
    expect(state.activeSession).toBeNull();
    const c1Sessions = state.cronogramas.find((item) => item.id === 'c1')?.sessions ?? [];
    expect(c1Sessions).toHaveLength(2);
    expect(c1Sessions.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(c1Sessions.map((record) => record.status)).toEqual(['concluida', 'concluida']);
    expect(c1Sessions.map((record) => record.focusSeconds)).toEqual([1500, 1500]);
    expect(c1Sessions.every((record) => record.sessionId === 'sess-advance')).toBe(true);
    expect(c1Sessions.every((record) => record.cronogramaId === 'c1')).toBe(true);
    expect(state.cronogramas.find((item) => item.id === 'c2')?.sessions).toEqual([]);
  });

  it('troca a preferência para Automático durante a espera sem iniciar o bloco pendente', () => {
    const c1 = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    saveState(stateWith(c1));
    renderStore();

    const now = 2_000_000;
    const preset = { focusMinutes: 1, breakMinutes: 1, pauses: 1 };
    const snapshot = sessionSnapshot(
      c1,
      [
        { id: 'd1', name: 'Matemática' },
        { id: 'd1', name: 'Matemática' },
      ],
      now,
      'sess-wait-mode',
      { preset, focusSeconds: 60 },
    );
    const atBreakEnd = advanceSession(snapshot, now + 60_000);
    expect(atBreakEnd.snapshot.pendingPhase).toBe('intervalo');

    act(() => {
      const store = getStore();
      store.dispatch({ type: 'session/start', snapshot, preset, now });
      store.dispatch({
        type: 'session/advance',
        snapshot: atBreakEnd.snapshot,
        records: atBreakEnd.completedRecords,
        completed: false,
      });
    });

    act(() => {
      getStore().dispatch({
        type: 'preferences/block-transition-mode',
        mode: 'automatic',
      });
    });

    const state = loadState().state;
    expect(state.blockTransitionMode).toBe('automatic');
    expect(state.activeSession).toMatchObject({
      id: 'sess-wait-mode',
      phase: 'intervalo',
      pendingPhase: 'intervalo',
      blockIndex: 0,
      phaseStartedAt: now + 60_000,
    });
    expect(state.cronogramas[0].sessions).toHaveLength(1);

    const started = startPendingPhase(state.activeSession!, now + 500_000);
    act(() => {
      getStore().dispatch({ type: 'session/start-next', snapshot: started });
    });
    const afterStart = loadState().state;
    expect(afterStart.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      phaseStartedAt: now + 500_000,
    });
    expect(loadState().state.blockTransitionMode).toBe('automatic');
  });

  it('finaliza sessão manualmente gravando só os registros recebidos e ignorando sessão diferente', () => {
    const c1 = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    saveState(stateWith(c1));
    renderStore();

    const now = 2_000_000;
    const preset = { focusMinutes: 25, breakMinutes: 5, pauses: 1 };
    const snapshot = sessionSnapshot(c1, [{ id: 'd1', name: 'Matemática' }], now, 'sess-finish', {
      preset,
    });
    const record: SessionRecord = {
      id: 'record_sess-finish_0',
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: snapshot.localDate,
      startedAt: now,
      endedAt: now + 60_000,
      focusSeconds: 60,
      status: 'interrompida',
      sessionId: 'sess-finish',
      blockIndex: 0,
    };

    act(() => {
      getStore().dispatch({ type: 'session/start', snapshot, preset, now });
      getStore().dispatch({
        type: 'session/finish',
        records: [record],
        sessionId: 'outra-sessao',
      });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('sess-finish');
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(0);

    act(() => {
      getStore().navigate('painel');
      getStore().dispatch({
        type: 'session/finish',
        records: [record],
        sessionId: 'sess-finish',
      });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    let state = loadState().state;
    expect(state.cronogramas[0].sessions).toEqual([record]);
    expect(state.cronogramas[0].sessions[0].sessionId).toBe('sess-finish');

    act(() => {
      getStore().dispatch({
        type: 'session/finish',
        records: [record, { ...record, id: 'record_sess-finish_1', blockIndex: 1 }],
        sessionId: 'sess-finish',
      });
    });
    state = loadState().state;
    expect(state.cronogramas[0].sessions).toHaveLength(1);

    // Idempotência também por (sessionId, blockIndex) quando o ID difere.
    act(() => {
      getStore().dispatch({
        type: 'session/finish',
        records: [{ ...record, id: 'outro-id' }],
      });
    });
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(1);
  });
});

describe('navegação, seleção e bloqueios', () => {
  function seedTwo() {
    saveState(
      stateWith(
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
        makeCronograma('c2', 'Concurso', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
      ),
    );
  }

  it('exige cronograma selecionado para acessar seções e mantém seleção ao voltar ao Painel', () => {
    seedTwo();
    renderStore();

    act(() => {
      getStore().navigate('estudar');
    });
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Selecione ou crie um cronograma no Painel para acessar Planejamento, Checklists, Estudar e Registros.',
    );

    act(() => {
      getStore().navigate('planejamento');
    });
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('panel-alert')).toHaveTextContent('Selecione ou crie um cronograma');

    act(() => {
      getStore().navigate('painel');
    });
    expect(screen.getByTestId('panel-alert')).toHaveTextContent('');

    let selected = false;
    act(() => {
      selected = getStore().selectCronograma('c1');
    });
    expect(selected).toBe(true);
    expect(screen.getByTestId('view')).toHaveTextContent('planejamento');
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');
    expect(screen.getByTestId('disciplines')).toHaveTextContent('Matemática');

    act(() => {
      selected = getStore().selectCronograma('inexistente');
    });
    expect(selected).toBe(false);
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');

    act(() => {
      getStore().navigate('painel');
    });
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');

    act(() => {
      getStore().navigate('registros');
    });
    expect(screen.getByTestId('view')).toHaveTextContent('registros');
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');
  });

  it('valida nome ao criar cronograma e seleciona o novo abrindo Planejamento vazio', () => {
    seedTwo();
    renderStore();

    let result: CreateCronogramaResult = { ok: false };
    act(() => {
      result = getStore().createCronograma('   ');
    });
    expect(result).toEqual({ ok: false, error: 'Informe o nome do cronograma.' });
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Faculdade, Concurso');
    expect(screen.getByTestId('selected')).toHaveTextContent('nenhum');

    act(() => {
      result = getStore().createCronograma('concurso');
    });
    expect(result).toEqual({ ok: false, error: 'Já existe um cronograma com esse nome.' });
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Faculdade, Concurso');

    act(() => {
      result = getStore().createCronograma('Novo objetivo');
    });
    expect(result.ok).toBe(true);
    expect(screen.getByTestId('view')).toHaveTextContent('planejamento');
    expect(screen.getByTestId('selected')).toHaveTextContent(result.id as string);
    expect(screen.getByTestId('disciplines')).toHaveTextContent('');

    const persisted = loadState().state;
    const created = persisted.cronogramas.find((item) => item.name === 'Novo objetivo');
    expect(created).toMatchObject({
      disciplines: [],
      scheduleEntries: [],
      goals: [],
      sessions: [],
    });
  });

  it('bloqueia troca e criação durante sessão ativa, permite o cronograma de origem e retomar', () => {
    seedTwo();
    renderStore();

    act(() => {
      getStore().selectCronograma('c1');
    });
    const now = 3_000_000;
    const preset = { focusMinutes: 25, breakMinutes: 5, pauses: 1 };
    const snapshot = sessionSnapshot(c1(), [{ id: 'd1', name: 'Matemática' }], now, 'sess-ativa', {
      preset,
    });
    function c1(): Cronograma {
      return (
        loadState().state.cronogramas.find((item) => item.id === 'c1') as Cronograma
      );
    }

    act(() => {
      getStore().dispatch({ type: 'session/start', snapshot, preset, now });
      getStore().navigate('painel');
    });
    expect(screen.getByTestId('active')).toHaveTextContent('sess-ativa');

    let selected = true;
    act(() => {
      selected = getStore().selectCronograma('c2');
    });
    expect(selected).toBe(false);
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para trocar de cronograma.',
    );

    let canCreate = true;
    act(() => {
      canCreate = getStore().requestCreateCronograma();
    });
    expect(canCreate).toBe(false);
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para criar um novo cronograma.',
    );

    act(() => {
      const result = getStore().createCronograma('Outro');
      expect(result.ok).toBe(false);
    });
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para criar um novo cronograma.',
    );
    expect(loadState().state.cronogramas).toHaveLength(2);

    // Selecionar o cronograma de origem da sessão continua permitido.
    act(() => {
      selected = getStore().selectCronograma('c1');
    });
    expect(selected).toBe(true);
    expect(screen.getByTestId('view')).toHaveTextContent('planejamento');
    expect(screen.getByTestId('panel-alert')).toHaveTextContent('');

    act(() => {
      getStore().navigate('painel');
    });
    act(() => {
      getStore().resumeActiveSession();
    });
    expect(screen.getByTestId('view')).toHaveTextContent('estudar');
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');
    expect(screen.getByTestId('active')).toHaveTextContent('sess-ativa');

    // Sem sessão ativa, a troca é liberada.
    act(() => {
      getStore().navigate('painel');
      getStore().dispatch({
        type: 'session/finish',
        records: [],
        sessionId: 'sess-ativa',
      });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    act(() => {
      selected = getStore().selectCronograma('c2');
    });
    expect(selected).toBe(true);
    expect(screen.getByTestId('selected')).toHaveTextContent('c2');
    expect(screen.getByTestId('view')).toHaveTextContent('planejamento');

    act(() => {
      canCreate = getStore().requestCreateCronograma();
    });
    expect(canCreate).toBe(true);
  });
});

describe('gerenciamento de cronogramas, registros e guardas de sessão no store', () => {
  const today = localDate();

  function seedManageable() {
    const c1 = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática'), makeDiscipline('d2', 'Física')],
      goals: [{ id: 'g1', disciplineId: 'd1', targetMinutes: 20 }],
      sessions: [
        makeRecord({
          id: 'r1',
          cronograma: { id: 'c1', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: 1000,
          focusSeconds: 900,
          sessionId: 's1',
          blockIndex: 0,
        }),
        makeRecord({
          id: 'r2',
          cronograma: { id: 'c1', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: 2000,
          focusSeconds: 600,
          sessionId: 's1',
          blockIndex: 1,
        }),
        makeRecord({
          id: 'r3',
          cronograma: { id: 'c1', name: 'Faculdade' },
          disciplineId: 'd2',
          disciplineName: 'Física',
          localDate: today,
          startedAt: 3000,
          focusSeconds: 300,
        }),
      ],
    });
    const c2 = makeCronograma('c2', 'Concurso', {
      sessions: [
        makeRecord({
          id: 'r4',
          cronograma: { id: 'c2', name: 'Concurso' },
          disciplineId: 'x1',
          disciplineName: 'Direito',
          localDate: today,
          startedAt: 4000,
          focusSeconds: 600,
        }),
      ],
    });
    saveState(stateWith(c1, c2));
  }

  it('renomeia, favorita, exclui registros e cronograma, recalcula consolidado e persiste após recarga', () => {
    seedManageable();
    const first = renderStore();
    expect(screen.getByTestId('combined-total')).toHaveTextContent('2400');

    act(() => {
      getStore().selectCronograma('c1');
      getStore().navigate('painel');
    });

    let result = { ok: false } as { ok: boolean; error?: string };
    act(() => {
      result = getStore().setCronogramaFavorite('c2', true);
    });
    expect(result.ok).toBe(true);
    expect(screen.getByTestId('panel-alert')).toHaveTextContent('');
    expect(loadState().state.cronogramas.find((item) => item.id === 'c2')?.favorite).toBe(
      true,
    );

    act(() => {
      result = getStore().renameCronograma('c1', '  Novo   Nome ');
    });
    expect(result.ok).toBe(true);
    let persisted = loadState().state;
    const renamed = persisted.cronogramas.find((item) => item.id === 'c1');
    expect(renamed?.name).toBe('Novo Nome');
    expect(renamed?.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(renamed?.disciplines).toHaveLength(2);
    expect(renamed?.goals).toHaveLength(1);
    expect(renamed?.sessions).toHaveLength(3);
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Novo Nome, Concurso');

    act(() => {
      result = getStore().renameCronograma('c1', 'concurso');
    });
    expect(result).toEqual({
      ok: false,
      error: 'Já existe um cronograma com esse nome.',
    });
    expect(loadState().state.cronogramas[0].name).toBe('Novo Nome');

    act(() => {
      result = getStore().removeRecords('c1', ['r1']);
    });
    expect(result.ok).toBe(true);
    persisted = loadState().state;
    const updated = persisted.cronogramas.find((item) => item.id === 'c1');
    expect(updated?.sessions.map((item) => item.id)).toEqual(['r2', 'r3']);
    expect(updated?.sessions[0].sessionId).toBe('s1');
    expect(screen.getByTestId('combined-total')).toHaveTextContent('1500');
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');

    first.unmount();
    renderStore();
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Novo Nome, Concurso');
    expect(screen.getByTestId('combined-total')).toHaveTextContent('1500');
    persisted = loadState().state;
    expect(persisted.cronogramas.find((item) => item.id === 'c2')?.favorite).toBe(true);
    expect(persisted.cronogramas.find((item) => item.id === 'c1')?.sessions).toHaveLength(2);

    act(() => {
      getStore().selectCronograma('c1');
    });
    expect(screen.getByTestId('selected')).toHaveTextContent('c1');
    act(() => {
      result = getStore().removeCronograma('c1');
    });
    expect(result.ok).toBe(true);
    persisted = loadState().state;
    expect(persisted.cronogramas.map((item) => item.id)).toEqual(['c2']);
    expect(screen.getByTestId('selected')).toHaveTextContent('nenhum');
    expect(screen.getByTestId('view')).toHaveTextContent('painel');
    expect(screen.getByTestId('combined-total')).toHaveTextContent('600');
  });

  it('bloqueia renomear e excluir qualquer cronograma durante sessão ativa e permite favoritar', () => {
    seedManageable();
    renderStore();
    const now = 5_000_000;
    const preset = { focusMinutes: 25, breakMinutes: 5, pauses: 1 };
    const c1 = loadState().state.cronogramas[0];
    const snapshot = sessionSnapshot(
      c1,
      [{ id: 'd1', name: 'Matemática' }],
      now,
      'sess-ativa',
      { preset },
    );
    act(() => {
      getStore().selectCronograma('c1');
      getStore().dispatch({ type: 'session/start', snapshot, preset, now });
      getStore().navigate('painel');
    });
    expect(screen.getByTestId('active')).toHaveTextContent('sess-ativa');

    let requested = true;
    act(() => {
      requested = getStore().requestRenameCronograma('c2');
    });
    expect(requested).toBe(false);
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para renomear este cronograma.',
    );
    expect(screen.getByTestId('view')).toHaveTextContent('painel');

    let result = { ok: true } as { ok: boolean; error?: string };
    act(() => {
      result = getStore().renameCronograma('c2', 'Outro');
    });
    expect(result).toEqual({
      ok: false,
      error:
        'Conclua ou encerre a sessão ativa em "Faculdade" para renomear este cronograma.',
    });
    act(() => {
      getStore().dispatch({
        type: 'cronograma/rename',
        cronogramaId: 'c2',
        name: 'Outro',
        now,
      });
    });
    expect(loadState().state.cronogramas.map((item) => item.name)).toEqual([
      'Faculdade',
      'Concurso',
    ]);

    act(() => {
      requested = getStore().requestRemoveCronograma('c1');
    });
    expect(requested).toBe(false);
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para excluir este cronograma.',
    );
    act(() => {
      result = getStore().removeCronograma('c2');
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe(
      'Conclua ou encerre a sessão ativa em "Faculdade" para excluir este cronograma.',
    );
    act(() => {
      getStore().dispatch({ type: 'cronograma/remove', cronogramaId: 'c2' });
    });
    expect(loadState().state.cronogramas).toHaveLength(2);

    // Favoritar é permitido durante a sessão ativa.
    act(() => {
      result = getStore().setCronogramaFavorite('c2', true);
    });
    expect(result.ok).toBe(true);
    expect(loadState().state.cronogramas.find((item) => item.id === 'c2')?.favorite).toBe(
      true,
    );
    act(() => {
      getStore().dispatch({
        type: 'cronograma/favorite',
        cronogramaId: 'c1',
        favorite: true,
      });
    });
    expect(loadState().state.cronogramas.find((item) => item.id === 'c1')?.favorite).toBe(
      true,
    );

    // Encerrar a sessão libera renomear e excluir.
    act(() => {
      getStore().dispatch({
        type: 'session/finish',
        records: [],
        sessionId: 'sess-ativa',
      });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    act(() => {
      requested = getStore().requestRenameCronograma('c2');
      result = getStore().renameCronograma('c2', 'Outro');
    });
    expect(requested).toBe(true);
    expect(result.ok).toBe(true);
    expect(loadState().state.cronogramas[1].name).toBe('Outro');
    act(() => {
      requested = getStore().requestRemoveCronograma('c2');
      result = getStore().removeCronograma('c2');
    });
    expect(requested).toBe(true);
    expect(result.ok).toBe(true);
    expect(loadState().state.cronogramas.map((item) => item.id)).toEqual(['c1']);
  });
});

describe('avisos, notificação de migração e flush de heartbeat', () => {
  it('exibe e dispensa aviso de dados corrompidos', () => {
    window.localStorage.setItem(STATE_STORAGE_KEY, '{quebrado');
    renderStore();
    expect(screen.getByTestId('warning')).toHaveTextContent(
      'Não foi possível ler os dados salvos',
    );

    act(() => {
      getStore().dismissWarning();
    });
    expect(screen.getByTestId('warning')).toHaveTextContent('');
  });

  it('exibe aviso quando o salvamento falha por cota', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      renderStore();
      expect(screen.getByTestId('warning')).toHaveTextContent(
        'Não foi possível salvar os dados neste navegador. Verifique o espaço disponível.',
      );
    } finally {
      spy.mockRestore();
    }
  });

  it('migra dados v1 ao carregar e exibe a notificação única dispensável', () => {
    const legacy = JSON.stringify({
      schemaVersion: 1,
      disciplines: [],
      schedule: [],
      goals: [],
      records: [],
      activeSession: null,
    });
    window.localStorage.setItem(STATE_STORAGE_KEY, legacy);
    const first = renderStore();

    expect(screen.getByTestId('notice')).toHaveTextContent(
      'Seus dados da versão anterior foram organizados no cronograma "Meu cronograma".',
    );
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Meu cronograma');
    expect(screen.getByTestId('view')).toHaveTextContent('painel');

    act(() => {
      getStore().dismissNotice();
    });
    expect(screen.getByTestId('notice')).toHaveTextContent('');

    first.unmount();
    renderStore();
    expect(screen.getByTestId('notice')).toHaveTextContent('');
    expect(screen.getByTestId('cronogramas')).toHaveTextContent('Meu cronograma');
  });

  it('grava o heartbeat da sessão ativa ao sair e recupera como interrompida ao recarregar', () => {
    vi.useFakeTimers();
    const start = new Date(2026, 11, 22, 10, 0, 0).getTime();
    vi.setSystemTime(start);
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
    });
    saveState(stateWith(cronograma));

    const first = renderStore();
    const preset = { focusMinutes: 25, breakMinutes: 5, pauses: 1 };
    const snapshot = sessionSnapshot(
      cronograma,
      [{ id: 'd1', name: 'Matemática' }],
      start,
      'sess-heartbeat',
      { preset },
    );

    act(() => {
      getStore().dispatch({ type: 'session/start', snapshot, preset, now: start });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('sess-heartbeat');

    vi.setSystemTime(start + 45_000);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    const savedBeforeReload = loadState().state;
    expect(savedBeforeReload.activeSession?.heartbeatAt).toBe(start + 45_000);
    expect(savedBeforeReload.activeSession?.id).toBe('sess-heartbeat');

    first.unmount();
    renderStore();
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    expect(screen.getByTestId('all-records')).toHaveTextContent('1');
    const recovered = loadState().state;
    expect(recovered.activeSession).toBeNull();
    expect(recovered.cronogramas[0].sessions).toHaveLength(1);
    expect(recovered.cronogramas[0].sessions[0]).toMatchObject({
      id: 'record_sess-heartbeat_0',
      sessionId: 'sess-heartbeat',
      blockIndex: 0,
      status: 'interrompida',
      focusSeconds: 45,
      disciplineId: 'd1',
    });
  });
});
