import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { loadState } from '../domain/storage';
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
      'Selecione ou crie um cronograma no Painel para acessar Planejamento, Checklists, Estudar e Registros.',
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

  it('renomeia cronograma com validação, cancelamento e persistência', async () => {
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
        makeCronograma('c2', 'Curso'),
      ]),
    );
    const first = render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Renomear cronograma Faculdade' }),
    );
    let dialog = screen.getByRole('dialog', { name: 'Renomear cronograma' });
    let field = within(dialog).getByLabelText('Nome do cronograma') as HTMLInputElement;
    expect(field).toHaveValue('Faculdade');
    expect(field).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Salvar' })).toBeInTheDocument();

    // Esc cancela sem alterar e devolve o foco ao acionador.
    await user.clear(field);
    await user.type(field, 'Outro');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Faculdade' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Renomear cronograma Faculdade' }),
    ).toHaveFocus();

    // Nome vazio é rejeitado inline.
    await user.click(
      screen.getByRole('button', { name: 'Renomear cronograma Faculdade' }),
    );
    dialog = screen.getByRole('dialog', { name: 'Renomear cronograma' });
    field = within(dialog).getByLabelText('Nome do cronograma') as HTMLInputElement;
    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Informe o nome do cronograma.')).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Informe o nome do cronograma.');
    expect(
      screen.getByRole('heading', { level: 3, name: 'Faculdade' }),
    ).toBeInTheDocument();

    // Nome duplicado ignora caixa e espaços nas extremidades.
    await user.type(field, '  curso  ');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(
      within(dialog).getByText('Já existe um cronograma com esse nome.'),
    ).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getAllByRole('heading', { level: 3, name: 'Faculdade' }),
    ).toHaveLength(1);

    // Cancelar mantém o nome anterior.
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Faculdade' }),
    ).toBeInTheDocument();

    // Nome válido atualiza o card, preserva os dados e persiste.
    await user.click(
      screen.getByRole('button', { name: 'Renomear cronograma Faculdade' }),
    );
    dialog = screen.getByRole('dialog', { name: 'Renomear cronograma' });
    field = within(dialog).getByLabelText('Nome do cronograma') as HTMLInputElement;
    await user.clear(field);
    await user.type(field, '  Estudos  ');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Faculdade' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Estudos' }),
    ).toBeInTheDocument();

    const persisted = loadState().state.cronogramas.find((item) => item.id === 'c1');
    expect(persisted?.name).toBe('Estudos');
    expect(persisted?.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(persisted?.disciplines).toHaveLength(1);

    first.unmount();
    render(<App />);
    expect(
      screen.getByRole('heading', { level: 3, name: 'Estudos' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Faculdade' }),
    ).not.toBeInTheDocument();
  });

  it('mantém favoritos primeiro, filtra, ordena e persiste favoritos', async () => {
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronograma('c1', 'Antigo', {
          favorite: false,
          createdAt: '2026-01-01T00:00:00.000Z',
        }),
        makeCronograma('c2', 'Novo', {
          favorite: false,
          createdAt: '2026-01-03T00:00:00.000Z',
        }),
        makeCronograma('c3', 'Favorito B', {
          favorite: true,
          createdAt: '2026-01-02T00:00:00.000Z',
        }),
        makeCronograma('c4', 'Favorito A', {
          favorite: true,
          createdAt: '2026-01-04T00:00:00.000Z',
        }),
      ]),
    );
    render(<App />);

    const names = () =>
      screen
        .getAllByTestId(/^cronograma-card-/)
        .map(
          (card) =>
            within(card).getByRole('heading', { level: 3 }).textContent,
        );

    expect(names()).toEqual(['Favorito A', 'Favorito B', 'Novo', 'Antigo']);
    expect(
      screen.getByRole('button', { name: 'Favoritar cronograma Favorito A' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Favoritar cronograma Antigo' }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(within(getCard('Favorito A')).getByText('Favorito')).toBeInTheDocument();

    const sortSelect = screen.getByRole('combobox', { name: 'Ordenar por' });
    await user.selectOptions(sortSelect, 'created-asc');
    expect(names()).toEqual(['Favorito B', 'Favorito A', 'Antigo', 'Novo']);
    await user.selectOptions(sortSelect, 'name-asc');
    expect(names()).toEqual(['Favorito A', 'Favorito B', 'Antigo', 'Novo']);
    await user.selectOptions(sortSelect, 'name-desc');
    expect(names()).toEqual(['Favorito B', 'Favorito A', 'Novo', 'Antigo']);
    await user.selectOptions(sortSelect, 'created-desc');
    expect(names()).toEqual(['Favorito A', 'Favorito B', 'Novo', 'Antigo']);

    // Favoritar mantém o favorito à frente, reflete no aria-pressed e persiste.
    await user.click(screen.getByRole('button', { name: 'Favoritar cronograma Novo' }));
    expect(
      screen.getByRole('button', { name: 'Favoritar cronograma Novo' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(names()).toEqual(['Favorito A', 'Novo', 'Favorito B', 'Antigo']);
    expect(loadState().state.cronogramas.find((item) => item.id === 'c2')?.favorite).toBe(
      true,
    );

    await user.click(screen.getByRole('button', { name: 'Favoritos' }));
    expect(screen.getByRole('button', { name: 'Favoritos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(names()).toEqual(['Favorito A', 'Novo', 'Favorito B']);

    await user.click(screen.getByRole('button', { name: 'Todos' }));
    expect(names()).toEqual(['Favorito A', 'Novo', 'Favorito B', 'Antigo']);

    await user.click(screen.getByRole('button', { name: 'Favoritar cronograma Novo' }));
    expect(
      screen.getByRole('button', { name: 'Favoritar cronograma Novo' }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(names()).toEqual(['Favorito A', 'Favorito B', 'Novo', 'Antigo']);
    expect(loadState().state.cronogramas.find((item) => item.id === 'c2')?.favorite).toBe(
      false,
    );
  });

  it('exibe estado vazio no filtro Favoritos e retorna a Todos por Ver todos', async () => {
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade'),
        makeCronograma('c2', 'Curso'),
      ]),
    );
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Favoritos' }));
    expect(screen.getByText('Nenhum cronograma favoritado')).toBeInTheDocument();
    expect(screen.queryAllByTestId(/^cronograma-card-/)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(screen.getAllByTestId(/^cronograma-card-/)).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Favoritos' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('exclui cronograma com confirmação em dois modais, recalcula totais e limpa a seleção', async () => {
    const user = userEvent.setup();
    const today = localDate();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
          sessions: [
            makeRecord({
              id: 'r1',
              cronograma: { id: 'c1', name: 'Faculdade' },
              disciplineId: 'd1',
              disciplineName: 'Matemática',
              localDate: today,
              startedAt: 1000,
              focusSeconds: 600,
            }),
          ],
        }),
        makeCronograma('c2', 'Curso', {
          sessions: [
            makeRecord({
              id: 'r2',
              cronograma: { id: 'c2', name: 'Curso' },
              disciplineId: 'x1',
              disciplineName: 'Direito',
              localDate: today,
              startedAt: 2000,
              focusSeconds: 300,
            }),
          ],
        }),
      ]),
    );
    render(<App />);

    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 15min');
    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    await user.click(screen.getByRole('button', { name: 'Painel' }));

    const removeButton = screen.getByRole('button', {
      name: 'Excluir cronograma Faculdade',
    });
    await user.click(removeButton);
    let dialog = screen.getByRole('dialog', { name: 'Excluir cronograma' });
    expect(dialog).toHaveTextContent(
      'Tem certeza de que deseja excluir o cronograma Faculdade?',
    );
    expect(dialog).toHaveTextContent('excluídos permanentemente');
    expect(dialog).toHaveTextContent('não pode ser desfeita');
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();

    // Cancelar não remove nem altera os totais.
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Faculdade' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 15min');
    expect(removeButton).toHaveFocus();

    // Esc também cancela.
    await user.click(removeButton);
    dialog = screen.getByRole('dialog', { name: 'Excluir cronograma' });
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Faculdade' }),
    ).toBeInTheDocument();

    // Confirmar remove o cronograma, recalcula o total e exibe sucesso contextual.
    await user.click(removeButton);
    dialog = screen.getByRole('dialog', { name: 'Excluir cronograma' });
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(
      screen.queryByRole('dialog', { name: 'Excluir cronograma' }),
    ).not.toBeInTheDocument();
    const success = screen.getByRole('dialog', { name: 'Cronograma excluído' });
    expect(success).toHaveTextContent('Faculdade');
    expect(success).toHaveTextContent('excluídos permanentemente');
    const understood = within(success).getByRole('button', { name: 'Entendi' });
    expect(understood).toHaveFocus();
    expect(screen.queryByTestId('cronograma-card-c1')).not.toBeInTheDocument();
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 05min');
    expect(loadState().state.cronogramas.map((item) => item.id)).toEqual(['c2']);

    await user.click(understood);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('new-cronograma-button')).toHaveFocus();

    // A seleção em memória foi limpa: acessar Estudar volta ao Painel com aviso.
    await user.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Painel' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Selecione ou crie um cronograma no Painel para acessar Planejamento, Checklists, Estudar e Registros.',
    );

    // Excluir o último cronograma volta ao estado vazio com total zerado.
    await user.click(screen.getByRole('button', { name: 'Excluir cronograma Curso' }));
    dialog = screen.getByRole('dialog', { name: 'Excluir cronograma' });
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    const lastSuccess = screen.getByRole('dialog', { name: 'Cronograma excluído' });
    await user.click(within(lastSuccess).getByRole('button', { name: 'Entendi' }));
    expect(screen.getByText('Nenhum cronograma cadastrado')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Criar primeiro cronograma' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 00min');
    expect(loadState().state.cronogramas).toHaveLength(0);
  });

  it('bloqueia renomear e excluir com sessão ativa, mas permite favoritar', async () => {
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
    await user.click(screen.getByRole('button', { name: 'Painel' }));

    const renameButton = screen.getByRole('button', {
      name: 'Renomear cronograma Curso',
    });
    expect(renameButton).toBeEnabled();
    await user.click(renameButton);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para renomear este cronograma.',
    );

    const removeButton = screen.getByRole('button', {
      name: 'Excluir cronograma Curso',
    });
    expect(removeButton).toBeEnabled();
    await user.click(removeButton);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('panel-alert')).toHaveTextContent(
      'Conclua ou encerre a sessão ativa em "Faculdade" para excluir este cronograma.',
    );

    // Favoritar continua permitido e persiste durante a sessão ativa.
    const favoriteButton = screen.getByRole('button', {
      name: 'Favoritar cronograma Curso',
    });
    await user.click(favoriteButton);
    expect(favoriteButton).toHaveAttribute('aria-pressed', 'true');
    expect(loadState().state.cronogramas.find((item) => item.id === 'cB')?.favorite).toBe(
      true,
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'Curso' }),
    ).toBeInTheDocument();
  });
});
