import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STATE_STORAGE_KEY } from '../domain/storage';
import { formatTime, localDate } from '../domain/time';
import {
  createInitialState,
  type AppState,
  type Discipline,
  type SessionRecord,
} from '../domain/types';
import { AppStoreProvider } from '../state/store';
import { RegistrosScreen } from './RegistrosScreen';

function makeDiscipline(id: string, name: string): Discipline {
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

function seed(overrides: Partial<AppState>) {
  const state: AppState = { ...createInitialState(), ...overrides };
  window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
}

function renderScreen() {
  return render(
    <AppStoreProvider>
      <RegistrosScreen />
    </AppStoreProvider>,
  );
}

function previousLocalDate(reference: Date): string {
  const date = new Date(reference.getTime());
  date.setDate(date.getDate() - 1);
  return localDate(date);
}

describe('Tela Registros', () => {
  it('exibe total do dia, totais por disciplina (incluindo removida) e histórico ordenado', () => {
    const now = Date.now();
    const today = localDate(now);
    const yesterday = previousLocalDate(new Date(now));
    const base = now - 300_000;

    const records: SessionRecord[] = [
      {
        id: 'rA',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        subtopicId: 's1',
        subtopicName: 'Álgebra',
        localDate: today,
        startedAt: base - 10_000,
        endedAt: base - 5_000,
        focusSeconds: 1500,
        status: 'concluida',
      },
      {
        id: 'rB',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: yesterday,
        startedAt: base - 50_000,
        endedAt: base - 45_000,
        focusSeconds: 600,
        status: 'interrompida',
      },
      {
        id: 'rC',
        disciplineId: 'd2',
        disciplineName: 'Física',
        localDate: today,
        startedAt: base - 30_000,
        endedAt: base - 25_000,
        focusSeconds: 900,
        status: 'concluida',
      },
      {
        id: 'rD',
        disciplineId: 'removed',
        disciplineName: 'História',
        localDate: today,
        startedAt: base,
        endedAt: base + 1000,
        focusSeconds: 300,
        status: 'concluida',
      },
    ];

    seed({
      disciplines: [
        makeDiscipline('d1', 'Matemática'),
        makeDiscipline('d2', 'Física'),
        makeDiscipline('d3', 'Química'),
      ],
      records,
    });
    renderScreen();

    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 45min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 55min');

    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('Matemática');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 35min');
    expect(screen.getByTestId('discipline-total-d2')).toHaveTextContent('0h 15min');
    expect(screen.getByTestId('discipline-total-d3')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('discipline-total-removed')).toHaveTextContent('História');
    expect(screen.getByTestId('discipline-total-removed')).toHaveTextContent(
      'Disciplina removida',
    );
    expect(screen.getByTestId('discipline-total-removed')).toHaveTextContent('0h 05min');

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(5);
    // Cabeçalho + registros do mais recente para o mais antigo.
    expect(within(rows[1]).getByText('História')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Matemática')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Álgebra')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Concluída')).toBeInTheDocument();
    expect(within(rows[2]).getByText('0h 25min')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Física')).toBeInTheDocument();
    expect(within(rows[4]).getByText('Matemática')).toBeInTheDocument();
    expect(within(rows[4]).getByText('Interrompida')).toBeInTheDocument();
    expect(within(rows[4]).getByText('0h 10min')).toBeInTheDocument();
    expect(
      within(rows[2]).getByText(
        `${formatTime(records[0].startedAt)}–${formatTime(records[0].endedAt)}`,
      ),
    ).toBeInTheDocument();

    // Seletor de data altera apenas o total do dia selecionado.
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: yesterday } });
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 55min');

    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2020-01-01' } });
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(
      screen.getByText('Nenhuma sessão registrada em 01/01/2020.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 55min');
  });

  it('exibe estados vazios quando não há registros nem disciplinas', () => {
    seed({});
    renderScreen();

    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 00min');
    expect(screen.getByText('Nenhuma sessão registrada')).toBeInTheDocument();
    expect(
      screen.getByText(/Cadastre disciplinas no Planejamento para acompanhar/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
