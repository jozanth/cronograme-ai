import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { createInitialState } from '../domain/types';
import { localDate } from '../domain/time';
import {
  makeCronograma,
  makeDiscipline,
  makeGoal,
  makeRecord,
  makeState,
  seedState,
} from '../test/fixtures';

function getCard(name: string): HTMLElement {
  const card = screen
    .getByRole('heading', { level: 3, name })
    .closest<HTMLElement>('[data-testid^="cronograma-card-"]');
  if (!card) throw new Error(`Card não encontrado para ${name}`);
  return card;
}

beforeEach(() => {
  seedState(createInitialState());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Tela Painel', () => {
  it('abre no Painel com estado vazio, total zerado e diálogo de criação acessível', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByText('Nenhum cronograma cadastrado')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Criar primeiro cronograma' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Novo cronograma' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cronograma' });
    expect(within(dialog).getByLabelText('Nome do cronograma')).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Criar' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('valida nome vazio e duplicado, cria cronogramas e volta ao Painel após recarregar', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    await user.click(screen.getByRole('button', { name: 'Criar primeiro cronograma' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cronograma' });
    const nameField = within(dialog).getByLabelText(
      'Nome do cronograma',
    ) as HTMLInputElement;

    await user.click(within(dialog).getByRole('button', { name: 'Criar' }));
    expect(screen.getByText('Informe o nome do cronograma.')).toBeInTheDocument();
    expect(nameField).toHaveAttribute('aria-invalid', 'true');
    expect(nameField).toHaveAccessibleDescription('Informe o nome do cronograma.');
    expect(screen.getByRole('dialog', { name: 'Novo cronograma' })).toBeInTheDocument();

    await user.type(nameField, '  Faculdade  ');
    await user.click(within(dialog).getByRole('button', { name: 'Criar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Planejamento' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );
    expect(screen.getByText('Nenhuma disciplina cadastrada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Planejamento' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByRole('button', { name: 'Painel' }));
    const card = getCard('Faculdade');
    expect(within(card).getByText('Sem metas com carga horária')).toBeInTheDocument();
    expect(within(card).getAllByText('0h 00min')).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Novo cronograma' }));
    const dialog2 = screen.getByRole('dialog', { name: 'Novo cronograma' });
    const duplicateField = within(dialog2).getByLabelText('Nome do cronograma');
    await user.type(duplicateField, 'faculdade');
    await user.click(within(dialog2).getByRole('button', { name: 'Criar' }));
    expect(
      screen.getByText('Já existe um cronograma com esse nome.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3, name: 'Faculdade' })).toHaveLength(1);

    await user.clear(duplicateField);
    await user.type(duplicateField, 'Trabalho');
    await user.click(within(dialog2).getByRole('button', { name: 'Criar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Trabalho',
    );
    expect(screen.getByText('Nenhuma disciplina cadastrada')).toBeInTheDocument();

    first.unmount();
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Faculdade' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Trabalho' })).toBeInTheDocument();
    expect(screen.queryByTestId('cronograma-contexto')).not.toBeInTheDocument();
  });

  it('exibe resumo por cronograma, total consolidado e isola o contexto selecionado', async () => {
    const user = userEvent.setup();
    const today = localDate();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = localDate(yesterdayDate);

    const cronogramaA = makeCronograma('cA', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
      goals: [
        makeGoal('g1', 'd1', { targetMinutes: 10 }),
        makeGoal('g2', 'd1', { targetMinutes: 60 }),
      ],
      sessions: [
        makeRecord({
          id: 'r1',
          cronograma: { id: 'cA', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: Date.now() - 90_000,
          focusSeconds: 1500,
        }),
        makeRecord({
          id: 'r2',
          cronograma: { id: 'cA', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: Date.now() - 60_000,
          focusSeconds: 600,
          status: 'interrompida',
        }),
        makeRecord({
          id: 'r3',
          cronograma: { id: 'cA', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: yesterday,
          startedAt: Date.now() - 200_000,
          focusSeconds: 300,
        }),
      ],
    });
    const cronogramaB = makeCronograma('cB', 'Curso', {
      disciplines: [makeDiscipline('d2', 'Matemática')],
      goals: [makeGoal('g3', 'd2', { deadline: '2099-12-31' })],
      sessions: [
        makeRecord({
          id: 'r4',
          cronograma: { id: 'cB', name: 'Curso' },
          disciplineId: 'd2',
          disciplineName: 'Matemática',
          localDate: today,
          startedAt: Date.now() - 30_000,
          focusSeconds: 300,
        }),
      ],
    });
    seedState(makeState([cronogramaA, cronogramaB]));

    render(<App />);

    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 40min');
    const cardA = getCard('Faculdade');
    expect(within(cardA).getByText('Hoje')).toBeInTheDocument();
    expect(within(cardA).getByText('0h 35min')).toBeInTheDocument();
    expect(within(cardA).getByText('Total acumulado')).toBeInTheDocument();
    expect(within(cardA).getByText('0h 40min')).toBeInTheDocument();
    expect(
      within(cardA).getByText('1 de 2 metas com carga horária'),
    ).toBeInTheDocument();

    const cardB = getCard('Curso');
    expect(within(cardB).getAllByText('0h 05min')).toHaveLength(2);
    expect(within(cardB).getByText('Sem metas com carga horária')).toBeInTheDocument();
    expect(
      within(cardB).getByRole('progressbar', {
        name: 'Progresso das metas de Curso',
      }),
    ).toHaveAttribute('aria-valuenow', '0');

    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Planejamento' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );
    expect(screen.getByRole('heading', { name: 'Matemática' })).toBeInTheDocument();

    // Voltar ao Painel mantém a seleção; a barra lateral abre Estudar no mesmo contexto.
    await user.click(screen.getByRole('button', { name: 'Painel' }));
    await user.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Estudar' })).toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );
    expect(screen.getByRole('checkbox', { name: 'Matemática' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Painel' }));
    await user.click(screen.getByRole('button', { name: 'Selecionar cronograma Curso' }));
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Curso',
    );
    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('Prazo: 31/12/2099')).toBeInTheDocument();
    expect(
      screen.getByText('Meta somente com prazo, sem carga horária alvo.'),
    ).toBeInTheDocument();
  });

  it('bloqueia acesso sem seleção com alerta aria-live', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Estudar' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    const alert = screen.getByTestId('panel-alert');
    expect(alert).toHaveTextContent(
      'Selecione ou crie um cronograma no Painel para acessar Planejamento, Estudar e Registros.',
    );
    expect(alert.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('indica sessão ativa, bloqueia criação e troca, permite retomar estudo e libera após encerrar', async () => {
    const user = userEvent.setup();
    const origem = makeCronograma('cA', 'Faculdade', {
      disciplines: [
        makeDiscipline('d1', 'Matemática', {
          timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 0 },
        }),
      ],
    });
    const outro = makeCronograma('cB', 'Curso');
    seedState(makeState([origem, outro]));
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    await user.click(screen.getByRole('button', { name: 'Estudar' }));
    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.getByRole('heading', { name: 'Sessão em andamento' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Painel' }));

    const banner = screen.getByTestId('active-session-banner');
    expect(banner).toHaveTextContent('Faculdade');
    expect(within(banner).getByRole('button', { name: 'Retomar estudo' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Selecionar cronograma Curso' }));
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para trocar de cronograma.',
    );
    expect(screen.getByTestId('panel-alert').closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Novo cronograma' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para criar um novo cronograma.',
    );

    await user.click(screen.getByRole('button', { name: 'Retomar estudo' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Estudar' })).toBeInTheDocument();
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );
    expect(
      screen.getByRole('heading', { name: 'Sessão em andamento' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();
    expect(screen.queryByTestId('active-session-banner')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Painel' }));
    expect(screen.queryByTestId('active-session-banner')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Selecionar cronograma Curso' }));
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Curso',
    );
  });

  it('recalcula o dia na meia-noite com timeout único e sem intervalos por segundo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 10, 23, 59, 59, 500));
    const cronograma = makeCronograma('cA', 'Faculdade', {
      sessions: [
        makeRecord({
          id: 'r1',
          cronograma: { id: 'cA', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: '2026-06-10',
          startedAt: 1000,
          focusSeconds: 600,
        }),
        makeRecord({
          id: 'r2',
          cronograma: { id: 'cA', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          localDate: '2026-06-11',
          startedAt: 2000,
          focusSeconds: 300,
        }),
      ],
    });
    seedState(makeState([cronograma]));
    const intervalSpy = vi.spyOn(window, 'setInterval');

    render(<App />);
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 10min');
    expect(intervalSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 05min');
    expect(getCard('Faculdade')).toHaveTextContent('0h 05min');

    // Ao voltar o foco, recalcula "hoje" sem esperar o próximo timeout.
    vi.setSystemTime(new Date(2026, 5, 12, 10, 0, 0));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 00min');
    expect(intervalSpy).not.toHaveBeenCalled();
  });
});
