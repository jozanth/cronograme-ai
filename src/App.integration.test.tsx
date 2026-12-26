import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAlarm } from './alarm';
import App from './App';
import { loadState } from './domain/storage';
import {
  makeCronograma,
  makeDiscipline,
  makeGoal,
  makeState,
  seedState,
} from './test/fixtures';

const START = new Date(2026, 11, 22, 10, 0, 0).getTime();

describe('Integração das telas do app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });

  afterEach(() => {
    resetAlarm();
    vi.unstubAllGlobals();
  });

  it('conclui uma sessão em Estudar, atualiza Registros, metas e Painel e isola outro cronograma', () => {
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 0 },
            }),
          ],
          goals: [makeGoal('g1', 'd1', { targetMinutes: 2 })],
        }),
      ]),
    );
    const { unmount } = render(<App />);

    // Abre no Painel e seleciona o cronograma para acessar Planejamento.
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Estudar' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(25);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(0);

    // Ajusta o preset confirmado manualmente: 1 min de foco, 1 min de intervalo, 0 pausas.
    fireEvent.change(screen.getByLabelText('Foco (minutos)'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Intervalo (minutos)'), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();

    // O preset confirmado foi salvo na disciplina participante.
    expect(loadState().state.cronogramas[0].disciplines[0].timerPreset).toEqual({
      focusMinutes: 1,
      breakMinutes: 1,
      pauses: 0,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 01min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 01min');
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(within(rows[1]).getByText('Matemática')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Bloco 1')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Concluída')).toBeInTheDocument();
    expect(within(rows[1]).getByText('0h 01min')).toBeInTheDocument();

    // Metas refletem imediatamente o novo registro por escopo.
    fireEvent.click(screen.getByRole('button', { name: 'Planejamento' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('0h 01min de 0h 02min')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', {
        name: 'Progresso da meta de Matemática (Disciplina inteira)',
      }),
    ).toHaveAttribute('aria-valuenow', '60');

    // O Painel consolida o dia e contabiliza a meta ainda não atingida.
    fireEvent.click(screen.getByRole('button', { name: 'Painel' }));
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 01min');
    const card = screen.getByTestId('cronograma-card-c1');
    expect(within(card).getAllByText('0h 01min')).toHaveLength(2);
    expect(within(card).getByText('0 de 1 metas com carga horária')).toBeInTheDocument();
    expect(screen.queryByTestId('active-session-banner')).not.toBeInTheDocument();

    // Recarregar volta ao Painel com os dados persistidos.
    unmount();
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 01min');
    expect(
      within(screen.getByTestId('cronograma-card-c1')).getByText(
        '0 de 1 metas com carga horária',
      ),
    ).toBeInTheDocument();

    // Cria um segundo cronograma vazio, que não herda disciplinas nem sessões.
    fireEvent.click(screen.getByRole('button', { name: 'Novo cronograma' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cronograma' });
    fireEvent.change(within(dialog).getByLabelText('Nome do cronograma'), {
      target: { value: 'Trabalho' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Trabalho',
    );
    expect(screen.getByText('Nenhuma disciplina cadastrada')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Trabalho',
    );
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByText('Nenhum bloco registrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    // Ao voltar ao Painel e selecionar Faculdade, os dados originais permanecem.
    fireEvent.click(screen.getByRole('button', { name: 'Painel' }));
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 01min');
    fireEvent.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 01min');
    const persistedRows = within(screen.getByRole('table')).getAllByRole('row');
    expect(within(persistedRows[1]).getByText('Matemática')).toBeInTheDocument();
    expect(within(persistedRows[1]).getByText('Concluída')).toBeInTheDocument();
  });

  it('compartilha a preferência de transição entre cronogramas, aplica no Automático e restaura após recarregar', () => {
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 0 },
            }),
          ],
        }),
        makeCronograma('c2', 'Concurso', {
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    const { unmount } = render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByRole('radio', { name: 'Manual' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Automático' }));
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(loadState().state.blockTransitionMode).toBe('automatic');

    fireEvent.click(screen.getByRole('button', { name: 'Painel' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Concurso' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Manual' })).not.toBeChecked();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(1);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(1);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(1);
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.getByText('Intervalo')).toBeInTheDocument();
    expect(loadState().state.activeSession).toMatchObject({
      cronogramaId: 'c2',
      phase: 'intervalo',
      pendingPhase: null,
    });
    expect(
      loadState().state.cronogramas.find((item) => item.id === 'c2')?.sessions,
    ).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();

    unmount();
    render(<App />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(loadState().state.blockTransitionMode).toBe('automatic');
  });
});
