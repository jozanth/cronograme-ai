import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAlarm } from './alarm';
import App from './App';
import { STATE_STORAGE_KEY } from './domain/storage';
import {
  createInitialState,
  type AppState,
  type Discipline,
  type Goal,
} from './domain/types';

const START = new Date(2026, 11, 22, 10, 0, 0).getTime();

function seed(overrides: Partial<AppState>) {
  const state: AppState = { ...createInitialState(), ...overrides };
  window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
}

const discipline: Discipline = {
  id: 'd1',
  name: 'Matemática',
  subtopicsEnabled: false,
  subtopics: [],
  timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 0 },
  createdAt: 1,
  updatedAt: 1,
};

const goal: Goal = { id: 'g1', disciplineId: 'd1', targetMinutes: 2 };

describe('Integração das telas do app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });

  afterEach(() => {
    resetAlarm();
    vi.unstubAllGlobals();
  });

  it('conclui uma sessão em Estudar e atualiza Registros e metas sem recarregar', () => {
    seed({ disciplines: [discipline], goals: [goal] });
    const { unmount } = render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Estudar' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Disciplina'), { target: { value: 'd1' } });
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(0);
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:00');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 01min');
    const row = within(screen.getByRole('table')).getAllByRole('row')[1];
    expect(within(row).getByText('Matemática')).toBeInTheDocument();
    expect(within(row).getByText('Concluída')).toBeInTheDocument();
    expect(within(row).getByText('0h 01min')).toBeInTheDocument();

    // Metas refletem imediatamente o novo registro.
    fireEvent.click(screen.getByRole('button', { name: 'Planejamento' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('0h 01min de 0h 02min')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Progresso da meta de Matemática' }),
    ).toHaveAttribute('aria-valuenow', '60');

    // Recarregar mantém registro e progresso no mesmo navegador.
    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 01min');
    const persistedRow = within(screen.getByRole('table')).getAllByRole('row')[1];
    expect(within(persistedRow).getByText('Matemática')).toBeInTheDocument();
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 01min');
  });
});
