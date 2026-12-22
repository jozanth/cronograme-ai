import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createSessionSnapshot } from '../domain/timer';
import { STATE_STORAGE_KEY } from '../domain/storage';
import { createInitialState, SCHEMA_VERSION, type AppState, type Discipline } from '../domain/types';
import { AppStoreProvider, useAppStore, type AppStoreValue } from './store';

let currentStore: AppStoreValue | null = null;

function Probe() {
  const store = useAppStore();
  currentStore = store;
  return (
    <div>
      <p data-testid="disciplines">{store.state.disciplines.map((item) => item.name).join(', ')}</p>
      <p data-testid="records">{store.state.records.length}</p>
      <p data-testid="active">{store.state.activeSession ? store.state.activeSession.id : 'nenhuma'}</p>
      <p data-testid="preset">
        {store.state.disciplines[0]
          ? `${store.state.disciplines[0].timerPreset.focusMinutes}/${store.state.disciplines[0].timerPreset.breakMinutes}/${store.state.disciplines[0].timerPreset.pauses}`
          : 'sem disciplina'}
      </p>
      <p data-testid="warning">{store.warning ?? ''}</p>
      <button type="button" onClick={() => store.dispatch({ type: 'discipline/add', name: 'Matemática', now: 1000, id: 'd1' })}>
        Criar disciplina
      </button>
      <button type="button" onClick={() => store.dismissWarning()}>
        Dispensar aviso
      </button>
    </div>
  );
}

function discipline(): Discipline {
  return {
    id: 'd1',
    name: 'Matemática',
    subtopicsEnabled: false,
    subtopics: [],
    timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('store central (Context + reducer)', () => {
  it('carrega o estado do armazenamento e persiste alterações entre recargas', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    expect(screen.getByTestId('disciplines')).toHaveTextContent('');

    await user.click(screen.getByRole('button', { name: 'Criar disciplina' }));
    expect(screen.getByTestId('disciplines')).toHaveTextContent('Matemática');

    const saved = JSON.parse(window.localStorage.getItem(STATE_STORAGE_KEY) ?? '{}') as AppState;
    expect(saved.disciplines.map((item) => item.id)).toEqual(['d1']);

    unmount();
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    expect(screen.getByTestId('disciplines')).toHaveTextContent('Matemática');
  });

  it('carrega o estado inicial quando o armazenamento está vazio', () => {
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    expect(screen.getByTestId('disciplines')).toHaveTextContent('');
    expect(screen.getByTestId('records')).toHaveTextContent('0');
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
  });

  it('recupera sessão ativa como interrompida ao carregar e limpa a sessão ativa', () => {
    const now = 1_000_000;
    const snapshot = createSessionSnapshot({
      discipline: discipline(),
      preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
      now,
      id: 'sess-1',
    });
    const storedState: AppState = {
      ...createInitialState(),
      schemaVersion: SCHEMA_VERSION,
      disciplines: [discipline()],
      activeSession: { ...snapshot, heartbeatAt: now + 90_000 },
    };
    window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(storedState));

    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );

    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    expect(screen.getByTestId('records')).toHaveTextContent('1');
    const saved = JSON.parse(window.localStorage.getItem(STATE_STORAGE_KEY) ?? '{}') as AppState;
    expect(saved.activeSession).toBeNull();
    expect(saved.records).toHaveLength(1);
    expect(saved.records[0]).toMatchObject({
      id: 'sess-1',
      status: 'interrompida',
      focusSeconds: 90,
      disciplineName: 'Matemática',
    });
  });

  it('atualiza o preset da disciplina ao iniciar e cria um único registro ao encerrar', () => {
    window.localStorage.setItem(
      STATE_STORAGE_KEY,
      JSON.stringify({
        ...createInitialState(),
        disciplines: [discipline()],
      }),
    );
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    expect(currentStore).not.toBeNull();
    const store = currentStore as unknown as AppStoreValue;
    const now = 500_000;
    const preset = { focusMinutes: 30, breakMinutes: 10, pauses: 2 };
    const snapshot = createSessionSnapshot({
      discipline: discipline(),
      preset,
      now,
      id: 'sess-2',
    });

    act(() => {
      store.dispatch({ type: 'session/start', snapshot, preset, now });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('sess-2');
    expect(screen.getByTestId('preset')).toHaveTextContent('30/10/2');

    act(() => {
      store.dispatch({
        type: 'session/update',
        snapshot: { ...snapshot, heartbeatAt: now + 30_000 },
      });
    });
    expect(currentStore?.state.activeSession?.heartbeatAt).toBe(now + 30_000);

    const record = {
      id: 'sess-2',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: snapshot.localDate,
      startedAt: now,
      endedAt: now + 60_000,
      focusSeconds: 60,
      status: 'concluida' as const,
    };
    act(() => {
      store.dispatch({ type: 'session/finish', record, sessionId: 'sess-2' });
    });
    expect(screen.getByTestId('records')).toHaveTextContent('1');
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');

    // Nova tentativa de encerrar a mesma sessão não duplica o registro.
    act(() => {
      store.dispatch({ type: 'session/finish', record, sessionId: 'sess-2' });
    });
    expect(screen.getByTestId('records')).toHaveTextContent('1');
    expect(currentStore?.state.records).toHaveLength(1);
  });

  it('ignora atualização de sessão de uma sessão diferente da ativa', () => {
    const snapshot = createSessionSnapshot({
      discipline: discipline(),
      preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
      now: 1000,
      id: 'sess-a',
    });
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    const liveStore = currentStore as unknown as AppStoreValue;
    act(() => {
      liveStore.dispatch({
        type: 'session/start',
        snapshot,
        preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
        now: 1000,
      });
      liveStore.dispatch({
        type: 'session/update',
        snapshot: { ...snapshot, id: 'outra', heartbeatAt: 2000 },
      });
    });
    expect(currentStore?.state.activeSession?.id).toBe('sess-a');
  });

  it('exibe e dispensa o aviso de JSON corrompido', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(STATE_STORAGE_KEY, '{quebrado');
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    expect(screen.getByTestId('warning')).toHaveTextContent('Não foi possível ler os dados salvos');

    await user.click(screen.getByRole('button', { name: 'Dispensar aviso' }));
    expect(screen.getByTestId('warning')).toHaveTextContent('');
  });

  it('mantém presets independentes por disciplina ao iniciar sessões', () => {
    const second: Discipline = {
      ...discipline(),
      id: 'd2',
      name: 'Física',
      timerPreset: { focusMinutes: 50, breakMinutes: 10, pauses: 2 },
    };
    window.localStorage.setItem(
      STATE_STORAGE_KEY,
      JSON.stringify({
        ...createInitialState(),
        disciplines: [discipline(), second],
      }),
    );
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    const store = currentStore as unknown as AppStoreValue;
    const now = 10_000;
    const newPreset = { focusMinutes: 30, breakMinutes: 8, pauses: 2 };
    const snapshot = createSessionSnapshot({
      discipline: discipline(),
      preset: newPreset,
      now,
      id: 'sess-d1',
    });

    act(() => {
      store.dispatch({ type: 'session/start', snapshot, preset: newPreset, now });
      store.dispatch({
        type: 'session/finish',
        record: {
          id: 'sess-d1',
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: snapshot.localDate,
          startedAt: now,
          endedAt: now + 1000,
          focusSeconds: 1,
          status: 'interrompida',
        },
        sessionId: 'sess-d1',
      });
    });

    const updated = currentStore as unknown as AppStoreValue;
    expect(updated.state.disciplines.find((item) => item.id === 'd1')?.timerPreset).toEqual(
      newPreset,
    );
    expect(updated.state.disciplines.find((item) => item.id === 'd2')?.timerPreset).toEqual({
      focusMinutes: 50,
      breakMinutes: 10,
      pauses: 2,
    });
  });

  it('grava o heartbeat da sessão ativa ao sair e recupera como interrompida ao recarregar', () => {
    vi.useFakeTimers();
    const start = new Date(2026, 11, 22, 10, 0, 0).getTime();
    vi.setSystemTime(start);
    const snapshot = createSessionSnapshot({
      discipline: discipline(),
      preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
      now: start,
      id: 'sess-heartbeat',
    });
    window.localStorage.setItem(
      STATE_STORAGE_KEY,
      JSON.stringify({
        ...createInitialState(),
        disciplines: [discipline()],
      }),
    );

    const first = render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    const store = currentStore as unknown as AppStoreValue;
    act(() => {
      store.dispatch({
        type: 'session/start',
        snapshot,
        preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
        now: start,
      });
    });
    expect(screen.getByTestId('active')).toHaveTextContent('sess-heartbeat');

    vi.setSystemTime(start + 45_000);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    const savedBeforeReload = JSON.parse(
      window.localStorage.getItem(STATE_STORAGE_KEY) ?? '{}',
    ) as AppState;
    expect(savedBeforeReload.activeSession?.heartbeatAt).toBe(start + 45_000);

    first.unmount();
    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );
    expect(screen.getByTestId('active')).toHaveTextContent('nenhuma');
    const recovered = JSON.parse(
      window.localStorage.getItem(STATE_STORAGE_KEY) ?? '{}',
    ) as AppState;
    expect(recovered.activeSession).toBeNull();
    expect(recovered.records).toHaveLength(1);
    expect(recovered.records[0]).toMatchObject({
      id: 'sess-heartbeat',
      status: 'interrompida',
      focusSeconds: 45,
    });
  });
});
