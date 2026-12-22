import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAlarm } from '../alarm';
import { STATE_STORAGE_KEY } from '../domain/storage';
import { createInitialState, type AppState, type Discipline, type TimerPreset } from '../domain/types';
import { AppStoreProvider } from '../state/store';
import { EstudarScreen } from './EstudarScreen';

const START = new Date(2026, 11, 22, 10, 0, 0).getTime();

function makeDiscipline(
  id: string,
  name: string,
  preset: TimerPreset,
  options: { withSubtopic?: boolean } = {},
): Discipline {
  return {
    id,
    name,
    subtopicsEnabled: options.withSubtopic ?? false,
    subtopics: options.withSubtopic ? [{ id: `${id}-sub`, name: 'Álgebra' }] : [],
    timerPreset: preset,
    createdAt: 1,
    updatedAt: 1,
  };
}

function seed(disciplines: Discipline[]) {
  const state: AppState = { ...createInitialState(), disciplines };
  window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
}

function readStoredState(): AppState {
  return JSON.parse(window.localStorage.getItem(STATE_STORAGE_KEY) ?? '{}') as AppState;
}

function renderScreen(onNavigate?: (section: string) => void) {
  return render(
    <AppStoreProvider>
      <EstudarScreen onNavigate={onNavigate} />
    </AppStoreProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  resetAlarm();
  vi.unstubAllGlobals();
});

describe('Tela Estudar', () => {
  it('exibe o último preset de cada disciplina e valores padrão sem uso anterior', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seed([
      makeDiscipline(
        'd1',
        'Matemática',
        { focusMinutes: 30, breakMinutes: 6, pauses: 2 },
        { withSubtopic: true },
      ),
      makeDiscipline('d2', 'Física', { focusMinutes: 50, breakMinutes: 10, pauses: 3 }),
    ]);
    renderScreen();

    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(25);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(5);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(1);
    expect(screen.queryByLabelText('Subtópico')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(30);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(6);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(2);
    expect(screen.getByLabelText('Subtópico')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Física');
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(50);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(10);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(3);
    expect(screen.queryByLabelText('Subtópico')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), '');
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(25);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(5);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(1);
  });

  it('valida disciplina, subtópico obrigatório e preset antes de iniciar', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seed([
      makeDiscipline(
        'd1',
        'Matemática',
        { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
        { withSubtopic: true },
      ),
    ]);
    renderScreen();

    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByText('Selecione uma disciplina.')).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    await user.clear(screen.getByLabelText('Foco (minutos)'));
    await user.type(screen.getByLabelText('Foco (minutos)'), '0');
    await user.clear(screen.getByLabelText('Quantidade de pausas'));
    await user.type(screen.getByLabelText('Quantidade de pausas'), '-1');
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(screen.getByText('Selecione um subtópico da disciplina.')).toBeInTheDocument();
    expect(
      screen.getByText('Informe uma duração de foco inteira de pelo menos 1 minuto.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Informe uma quantidade de pausas inteira maior ou igual a zero.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Subtópico'), 'Álgebra');
    await user.clear(screen.getByLabelText('Foco (minutos)'));
    await user.type(screen.getByLabelText('Foco (minutos)'), '1');
    await user.clear(screen.getByLabelText('Quantidade de pausas'));
    await user.type(screen.getByLabelText('Quantidade de pausas'), '0');
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
    expect(screen.getByText('Foco')).toBeInTheDocument();
    expect(screen.getByText('Bloco 1 de 1')).toBeInTheDocument();
    expect(screen.getAllByText('Álgebra').length).toBeGreaterThanOrEqual(1);
  });

  it('inicia, congela, retoma e encerra a sessão registrando foco parcial sem contar o tempo congelado', () => {
    seed([makeDiscipline('d1', 'Matemática', { focusMinutes: 1, breakMinutes: 1, pauses: 1 })]);
    renderScreen();

    fireEvent.change(screen.getByLabelText('Disciplina'), { target: { value: 'd1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:00');

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:50');

    fireEvent.click(screen.getByRole('button', { name: 'Pausa de emergência' }));
    expect(screen.getByText('Timer congelado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retomar' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:50');

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:50');

    fireEvent.click(screen.getByRole('button', { name: 'Retomar' }));
    expect(screen.queryByText('Timer congelado')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:50');

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:45');

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));

    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    const stored = readStoredState();
    expect(stored.activeSession).toBeNull();
    expect(stored.records).toHaveLength(1);
    expect(stored.records[0]).toMatchObject({
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      status: 'interrompida',
      focusSeconds: 15,
      localDate: '2026-12-22',
    });
    expect(stored.records[0].endedAt - stored.records[0].startedAt).toBe(45_000);
  });

  it('toca o alarme nas transições, conclui automaticamente e cria um único registro', () => {
    let oscillatorStarts = 0;
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = vi.fn();
      createOscillator = () => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: () => {
          oscillatorStarts += 1;
        },
        stop: vi.fn(),
      });
      createGain = () => ({
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      });
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);

    seed([makeDiscipline('d1', 'Matemática', { focusMinutes: 1, breakMinutes: 1, pauses: 1 })]);
    renderScreen();

    fireEvent.change(screen.getByLabelText('Disciplina'), { target: { value: 'd1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(oscillatorStarts).toBe(0);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Foco concluído. Agora é hora do intervalo.')).toBeInTheDocument();
    expect(screen.getByText('Intervalo')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:00');
    expect(oscillatorStarts).toBe(2);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Intervalo concluído. Hora de focar!')).toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(oscillatorStarts).toBe(4);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();
    expect(oscillatorStarts).toBe(6);

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    const stored = readStoredState();
    expect(stored.activeSession).toBeNull();
    expect(stored.records).toHaveLength(1);
    expect(stored.records[0]).toMatchObject({
      disciplineName: 'Matemática',
      status: 'concluida',
      focusSeconds: 120,
      localDate: '2026-12-22',
    });
    expect(stored.records[0].endedAt).toBe(START + 180_000);
  });

  it('exibe fallback visual quando o áudio não está disponível', () => {
    seed([makeDiscipline('d1', 'Matemática', { focusMinutes: 1, breakMinutes: 1, pauses: 1 })]);
    renderScreen();

    fireEvent.change(screen.getByLabelText('Disciplina'), { target: { value: 'd1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.getByText(/O alarme sonoro não está disponível neste navegador/),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText(/A mudança de fase foi indicada na tela/),
    ).toBeInTheDocument();
    expect(screen.getByText('Foco concluído. Agora é hora do intervalo.')).toBeInTheDocument();
    expect(screen.getByText('Intervalo')).toBeInTheDocument();
  });

  it('orienta ir ao Planejamento quando não há disciplinas', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    renderScreen(onNavigate);

    expect(screen.getByText('Nenhuma disciplina para estudar')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ir para o planejamento' }));
    expect(onNavigate).toHaveBeenCalledWith('planejamento');
  });
});
