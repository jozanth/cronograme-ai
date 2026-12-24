import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { loadState } from '../domain/storage';
import { AppStoreProvider } from '../state/store';
import {
  makeCronograma,
  makeDiscipline,
  makeGoal,
  makeRecord,
  makeScheduleEntry,
  makeState,
  makeSubtopic,
  seedState,
} from '../test/fixtures';
import { ScreenBoot } from '../test/screenHarness';
import { PlanejamentoScreen } from './PlanejamentoScreen';

function renderScreen(cronogramaId: string) {
  return render(
    <AppStoreProvider>
      <ScreenBoot cronogramaId={cronogramaId} view="planejamento">
        <PlanejamentoScreen />
      </ScreenBoot>
    </AppStoreProvider>,
  );
}

describe('Tela de Planejamento', () => {
  it('cadastra disciplina com subtópico, grade semanal e metas por escopo', async () => {
    const user = userEvent.setup();
    seedState(makeState([makeCronograma('c1', 'Faculdade')]));
    renderScreen('c1');

    expect(screen.getByText('Nenhuma disciplina cadastrada')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nome da disciplina'), 'Matemática');
    await user.click(screen.getByLabelText('Habilitar subtópicos nesta disciplina'));
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));

    expect(screen.getByText('Disciplina cadastrada.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Matemática' })).toBeInTheDocument();
    expect(screen.getByText('Com subtópicos')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Novo subtópico'), 'Álgebra');
    await user.click(screen.getByRole('button', { name: 'Adicionar subtópico' }));
    expect(screen.getByText('Subtópico adicionado.')).toBeInTheDocument();
    expect(screen.getByText('Álgebra')).toBeInTheDocument();

    // Grade semanal
    await user.click(screen.getByRole('tab', { name: 'Grade semanal' }));
    expect(screen.getByText('Grade semanal vazia')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    await user.click(screen.getByRole('button', { name: 'Adicionar horário' }));
    expect(screen.getByText('Selecione um subtópico da disciplina.')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Subtópico'), 'Álgebra');
    await user.click(screen.getByRole('button', { name: 'Adicionar horário' }));

    expect(screen.getByText('Horário adicionado à grade.')).toBeInTheDocument();
    expect(screen.getByText('08:00–09:00')).toBeInTheDocument();
    const monday = screen.getByRole('region', { name: 'Segunda-feira' });
    expect(within(monday).getByText('Matemática')).toBeInTheDocument();
    expect(within(monday).getByText('Álgebra')).toBeInTheDocument();

    // Metas: disciplina inteira e subtópico
    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('Nenhuma meta definida')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    await user.type(screen.getByLabelText('Carga horária (horas)'), '10');
    await user.click(screen.getByRole('button', { name: 'Adicionar meta' }));

    expect(screen.getByText('Meta salva.')).toBeInTheDocument();
    const wholeCard = screen
      .getByText('Escopo: Disciplina inteira')
      .closest<HTMLElement>('[data-testid^="goal-card-"]');
    expect(wholeCard).not.toBeNull();
    expect(within(wholeCard!).getByText('Matemática')).toBeInTheDocument();
    expect(within(wholeCard!).getByText('Carga horária alvo: 10h 00min')).toBeInTheDocument();
    expect(within(wholeCard!).getByText('Em andamento')).toBeInTheDocument();
    expect(within(wholeCard!).getByText('0h 00min de 10h 00min')).toBeInTheDocument();
    expect(
      within(wholeCard!).getByRole('progressbar', {
        name: 'Progresso da meta de Matemática (Disciplina inteira)',
      }),
    ).toHaveAttribute('aria-valuemax', '36000');

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    await user.click(screen.getByRole('radio', { name: 'Subtópicos' }));
    await user.click(screen.getByRole('checkbox', { name: 'Álgebra' }));
    await user.type(screen.getByLabelText('Carga horária (horas)'), '5');
    await user.click(screen.getByRole('button', { name: 'Adicionar meta' }));

    expect(screen.getAllByTestId(/^goal-card-/)).toHaveLength(2);
    const subtopicCard = screen
      .getByText('Escopo: Álgebra')
      .closest<HTMLElement>('[data-testid^="goal-card-"]');
    expect(subtopicCard).not.toBeNull();
    expect(within(subtopicCard!).getByText('Carga horária alvo: 5h 00min')).toBeInTheDocument();
    expect(
      within(subtopicCard!).getByRole('progressbar', {
        name: 'Progresso da meta de Matemática (Álgebra)',
      }),
    ).toHaveAttribute('aria-valuemax', '18000');
  });

  it('valida nomes de disciplina e escopo/dados de metas em pt-BR', async () => {
    const user = userEvent.setup();
    seedState(makeState([makeCronograma('c1', 'Faculdade')]));
    renderScreen('c1');

    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));
    expect(screen.getByText('Informe o nome da disciplina.')).toBeInTheDocument();

    const nameField = screen.getByLabelText('Nome da disciplina') as HTMLInputElement;
    await user.type(nameField, 'Química');
    await user.click(screen.getByLabelText('Habilitar subtópicos nesta disciplina'));
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));
    expect(screen.getByRole('heading', { name: 'Química' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nome da disciplina'), 'química');
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));
    expect(screen.getByText('Já existe uma disciplina com esse nome.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Nome da disciplina'));

    await user.type(screen.getByLabelText('Novo subtópico'), 'Termoquímica');
    await user.click(screen.getByRole('button', { name: 'Adicionar subtópico' }));
    expect(screen.getByText('Termoquímica')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Química');
    await user.click(screen.getByRole('button', { name: 'Adicionar meta' }));
    expect(
      screen.getByText('Informe uma carga horária maior que zero ou um prazo.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Subtópicos' }));
    await user.type(screen.getByLabelText('Carga horária (horas)'), '5');
    await user.click(screen.getByRole('button', { name: 'Adicionar meta' }));
    expect(
      screen.getByText('Selecione ao menos um subtópico para o escopo da meta.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Nenhuma meta definida')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Termoquímica' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar meta' }));
    expect(screen.getAllByTestId(/^goal-card-/)).toHaveLength(1);
    expect(screen.getByText('Escopo: Termoquímica')).toBeInTheDocument();
  });

  it('exibe várias metas da mesma disciplina com progressos e estados independentes', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const discipline = makeDiscipline('d1', 'Matemática', {
      subtopicsEnabled: true,
      subtopics: [makeSubtopic('s1', 'Álgebra'), makeSubtopic('s2', 'Geometria')],
    });
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [discipline],
      goals: [
        makeGoal('g1', 'd1', { targetMinutes: 10 }),
        makeGoal('g2', 'd1', { targetMinutes: 10, subtopicIds: ['s1'] }),
      ],
      sessions: [
        makeRecord({
          id: 'r1',
          cronograma: { id: 'c1', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          subtopicId: 's1',
          subtopicName: 'Álgebra',
          localDate: '2026-06-10',
          startedAt: now - 100_000,
          focusSeconds: 300,
        }),
        makeRecord({
          id: 'r2',
          cronograma: { id: 'c1', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Matemática',
          subtopicId: 's2',
          subtopicName: 'Geometria',
          localDate: '2026-06-10',
          startedAt: now - 50_000,
          focusSeconds: 300,
        }),
      ],
    });
    seedState(makeState([cronograma]));
    renderScreen('c1');

    await user.click(screen.getByRole('tab', { name: 'Metas' }));

    const wholeCard = screen
      .getByText('Escopo: Disciplina inteira')
      .closest<HTMLElement>('[data-testid^="goal-card-"]')!;
    const subtopicCard = screen
      .getByText('Escopo: Álgebra')
      .closest<HTMLElement>('[data-testid^="goal-card-"]')!;
    expect(within(wholeCard).getByText('Atingida')).toBeInTheDocument();
    expect(within(wholeCard).getByText('0h 10min de 0h 10min')).toBeInTheDocument();
    expect(within(wholeCard).getByText('100%')).toBeInTheDocument();
    expect(within(subtopicCard).getByText('Em andamento')).toBeInTheDocument();
    expect(within(subtopicCard).getByText('0h 05min de 0h 10min')).toBeInTheDocument();
    expect(within(subtopicCard).getByText('50%')).toBeInTheDocument();

    // Editar uma meta não altera a outra.
    await user.click(
      within(wholeCard).getByRole('button', {
        name: 'Editar meta de Matemática (Disciplina inteira)',
      }),
    );
    expect(screen.getByLabelText('Disciplina')).toBeDisabled();
    const hours = screen.getByLabelText('Carga horária (horas)');
    await user.clear(hours);
    await user.type(hours, '20');
    await user.click(screen.getByRole('button', { name: 'Salvar meta' }));
    expect(screen.getByText('Meta atualizada.')).toBeInTheDocument();

    const editedCard = screen
      .getByText('Escopo: Disciplina inteira')
      .closest<HTMLElement>('[data-testid^="goal-card-"]')!;
    expect(within(editedCard).getByText('Carga horária alvo: 20h 00min')).toBeInTheDocument();
    expect(within(editedCard).getByText('Em andamento')).toBeInTheDocument();
    expect(within(editedCard).getByText('0h 10min de 20h 00min')).toBeInTheDocument();
    expect(within(subtopicCard).getByText('0h 05min de 0h 10min')).toBeInTheDocument();
    expect(within(subtopicCard).getByText('Em andamento')).toBeInTheDocument();
  });

  it('remove disciplina em cascata com Cancelar/Esc, um par de modais e foco seguro', async () => {
    const user = userEvent.setup();
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [
        makeDiscipline('d1', 'Química', {
          subtopicsEnabled: true,
          subtopics: [makeSubtopic('s1', 'Orgânica')],
        }),
      ],
      scheduleEntries: [
        makeScheduleEntry('e1', { disciplineId: 'd1', subtopicId: 's1' }),
      ],
      goals: [makeGoal('g1', 'd1', { targetMinutes: 10 })],
      sessions: [
        makeRecord({
          id: 'r1',
          cronograma: { id: 'c1', name: 'Faculdade' },
          disciplineId: 'd1',
          disciplineName: 'Química',
          localDate: '2026-06-10',
          startedAt: 1000,
          focusSeconds: 600,
        }),
      ],
    });
    seedState(makeState([cronograma]));
    renderScreen('c1');

    const trigger = screen.getByRole('button', { name: 'Remover disciplina Química' });
    await user.click(trigger);

    let dialog = screen.getByRole('dialog', { name: 'Remover disciplina' });
    expect(within(dialog).getByText(/Química/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Remover' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Química' })).toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // Cancelar também fecha sem remover nem abrir modal de sucesso.
    await user.click(trigger);
    dialog = screen.getByRole('dialog', { name: 'Remover disciplina' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Química' })).toBeInTheDocument();

    await user.click(trigger);
    dialog = screen.getByRole('dialog', { name: 'Remover disciplina' });
    await user.click(within(dialog).getByRole('button', { name: 'Remover' }));

    const success = screen.getByRole('dialog', { name: 'Disciplina removida' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(within(success).getByText(/Química/)).toBeInTheDocument();
    expect(within(success).getByText(/registros históricos/)).toBeInTheDocument();
    expect(within(success).getByRole('button', { name: 'Entendi' })).toHaveFocus();

    await user.click(within(success).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const empty = screen.getByText('Nenhuma disciplina cadastrada');
    expect(empty).toBeInTheDocument();
    const listContainer = empty.closest<HTMLElement>('div[tabindex="-1"]');
    expect(listContainer).not.toBeNull();
    expect(listContainer).toHaveFocus();

    const persisted = loadState().state.cronogramas[0];
    expect(persisted.disciplines).toHaveLength(0);
    expect(persisted.goals).toHaveLength(0);
    expect(persisted.scheduleEntries).toHaveLength(0);
    expect(persisted.sessions).toHaveLength(1);
    expect(persisted.sessions[0].disciplineName).toBe('Química');
  });

  it('remove subtópico e retira-o do escopo das metas, excluindo metas vazias', async () => {
    const user = userEvent.setup();
    const discipline = makeDiscipline('d1', 'Matemática', {
      subtopicsEnabled: true,
      subtopics: [makeSubtopic('s1', 'Álgebra'), makeSubtopic('s2', 'Geometria')],
    });
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [discipline],
      goals: [
        makeGoal('g1', 'd1', { targetMinutes: 10 }),
        makeGoal('g2', 'd1', { targetMinutes: 5, subtopicIds: ['s1'] }),
        makeGoal('g3', 'd1', { targetMinutes: 5, subtopicIds: ['s1', 's2'] }),
      ],
    });
    seedState(makeState([cronograma]));
    renderScreen('c1');

    const trigger = screen.getByRole('button', { name: 'Remover subtópico Álgebra' });
    await user.click(trigger);
    let dialog = screen.getByRole('dialog', { name: 'Remover subtópico' });
    expect(within(dialog).getByText(/Álgebra/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Álgebra')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(trigger);
    dialog = screen.getByRole('dialog', { name: 'Remover subtópico' });
    await user.click(within(dialog).getByRole('button', { name: 'Remover' }));

    const success = screen.getByRole('dialog', { name: 'Subtópico removido' });
    expect(within(success).getByText(/Álgebra/)).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.click(within(success).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Álgebra')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getAllByTestId(/^goal-card-/)).toHaveLength(2);
    expect(screen.getByText('Escopo: Disciplina inteira')).toBeInTheDocument();
    expect(screen.getByText('Escopo: Geometria')).toBeInTheDocument();
    expect(screen.queryByText('Escopo: Álgebra')).not.toBeInTheDocument();
  });

  it('remove entrada da grade e meta com confirmação e modal de sucesso', async () => {
    const user = userEvent.setup();
    const cronograma = makeCronograma('c1', 'Faculdade', {
      disciplines: [makeDiscipline('d1', 'Matemática')],
      scheduleEntries: [makeScheduleEntry('e1', { disciplineId: 'd1' })],
      goals: [makeGoal('g1', 'd1', { targetMinutes: 10 })],
    });
    seedState(makeState([cronograma]));
    renderScreen('c1');

    await user.click(screen.getByRole('tab', { name: 'Grade semanal' }));
    await user.click(
      screen.getByRole('button', {
        name: 'Remover horário de Matemática em Segunda-feira às 08:00',
      }),
    );
    let dialog = screen.getByRole('dialog', { name: 'Remover horário da grade' });
    expect(within(dialog).getByText(/Segunda-feira/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Remover' }));

    const gradeSuccess = screen.getByRole('dialog', { name: 'Horário removido' });
    await user.click(within(gradeSuccess).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Grade semanal vazia')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    await user.click(
      screen.getByRole('button', {
        name: 'Remover meta de Matemática (Disciplina inteira)',
      }),
    );
    dialog = screen.getByRole('dialog', { name: 'Remover meta' });
    expect(within(dialog).getByText(/Matemática/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Remover' }));

    const goalSuccess = screen.getByRole('dialog', { name: 'Meta removida' });
    await user.click(within(goalSuccess).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhuma meta definida')).toBeInTheDocument();
  });

  it('isola disciplinas, grade e metas ao alternar entre cronogramas nas três abas', async () => {
    const user = userEvent.setup();
    const faculdade = makeCronograma('c1', 'Faculdade', {
      disciplines: [
        makeDiscipline('d1', 'Matemática', {
          subtopicsEnabled: true,
          subtopics: [makeSubtopic('s1', 'Álgebra')],
        }),
      ],
      scheduleEntries: [
        makeScheduleEntry('e1', {
          disciplineId: 'd1',
          subtopicId: 's1',
          dayOfWeek: 1,
          startMinutes: 8 * 60,
          endMinutes: 9 * 60,
        }),
      ],
      goals: [
        makeGoal('g1', 'd1', { targetMinutes: 600, subtopicIds: ['s1'] }),
      ],
    });
    const concurso = makeCronograma('c2', 'Concurso', {
      disciplines: [
        makeDiscipline('d2', 'Matemática', {
          subtopicsEnabled: true,
          subtopics: [makeSubtopic('s2', 'Geometria')],
        }),
      ],
      scheduleEntries: [
        makeScheduleEntry('e2', {
          disciplineId: 'd2',
          subtopicId: 's2',
          dayOfWeek: 2,
          startMinutes: 19 * 60,
          endMinutes: 20 * 60,
        }),
      ],
      goals: [
        makeGoal('g2', 'd2', { targetMinutes: 300, subtopicIds: ['s2'] }),
      ],
    });
    seedState(makeState([faculdade, concurso]));
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );

    // Disciplinas: apenas os subtópicos do cronograma selecionado.
    const faculdadeSubtopics = screen.getByRole('region', {
      name: 'Subtópicos de Matemática',
    });
    expect(within(faculdadeSubtopics).getByText('Álgebra')).toBeInTheDocument();
    expect(screen.queryByText('Geometria')).not.toBeInTheDocument();

    // Grade semanal: apenas os horários do cronograma selecionado.
    await user.click(screen.getByRole('tab', { name: 'Grade semanal' }));
    expect(screen.getByText('08:00–09:00')).toBeInTheDocument();
    expect(screen.queryByText('19:00–20:00')).not.toBeInTheDocument();

    // Metas: apenas metas e progresso do cronograma selecionado.
    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('Carga horária alvo: 10h 00min')).toBeInTheDocument();
    expect(screen.queryByText('Carga horária alvo: 5h 00min')).not.toBeInTheDocument();
    expect(screen.getByText('Escopo: Álgebra')).toBeInTheDocument();

    // Troca para Concurso pelo Painel e confere as três abas no novo contexto.
    await user.click(screen.getByRole('button', { name: 'Painel' }));
    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Concurso' }),
    );
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Concurso',
    );
    const concursoSubtopics = screen.getByRole('region', {
      name: 'Subtópicos de Matemática',
    });
    expect(within(concursoSubtopics).getByText('Geometria')).toBeInTheDocument();
    expect(screen.queryByText('Álgebra')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Grade semanal' }));
    expect(screen.getByText('19:00–20:00')).toBeInTheDocument();
    expect(screen.queryByText('08:00–09:00')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('Carga horária alvo: 5h 00min')).toBeInTheDocument();
    expect(screen.queryByText('Carga horária alvo: 10h 00min')).not.toBeInTheDocument();
    expect(screen.getByText('Escopo: Geometria')).toBeInTheDocument();
  });
});
