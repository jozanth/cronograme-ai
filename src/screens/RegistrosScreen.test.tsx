import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { loadState } from '../domain/storage';
import { formatLocalDate, formatTime, localDate } from '../domain/time';
import type { SessionRecord } from '../domain/types';
import { AppStoreProvider, useAppStore } from '../state/store';
import {
  makeCronograma,
  makeDiscipline,
  makeGoal,
  makeRecord,
  makeState,
  seedState,
} from '../test/fixtures';
import { ScreenBoot } from '../test/screenHarness';
import { RegistrosScreen } from './RegistrosScreen';

function selectionLabel(record: SessionRecord): string {
  const block =
    typeof record.blockIndex === 'number' ? `, Bloco ${record.blockIndex + 1}` : '';
  return `Selecionar registro: ${record.disciplineName}, ${formatLocalDate(
    record.localDate,
  )}, ${formatTime(record.startedAt)}–${formatTime(record.endedAt)}${block}`;
}

function CronogramaSwitchHarness() {
  const { selectCronograma } = useAppStore();
  return (
    <>
      <ScreenBoot cronogramaId="c1" view="registros">
        <RegistrosScreen />
      </ScreenBoot>
      <button type="button" onClick={() => selectCronograma('c2')}>
        Trocar para Curso
      </button>
    </>
  );
}

function renderScreen(cronogramaId = 'c1') {
  return render(
    <AppStoreProvider>
      <ScreenBoot cronogramaId={cronogramaId} view="registros">
        <RegistrosScreen />
      </ScreenBoot>
    </AppStoreProvider>,
  );
}

function previousLocalDate(reference: Date): string {
  const date = new Date(reference.getTime());
  date.setDate(date.getDate() - 1);
  return localDate(date);
}

describe('Tela Registros', () => {
  it('exibe total do dia, totais por disciplina (incluindo removida) e histórico por bloco', () => {
    const now = Date.now();
    const today = localDate(now);
    const yesterday = previousLocalDate(new Date(now));
    const base = now - 300_000;
    const cronogramaRef = { id: 'c1', name: 'Faculdade' };
    const records = [
      makeRecord({
        id: 'rA',
        cronograma: cronogramaRef,
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        subtopicId: 's1',
        subtopicName: 'Álgebra',
        localDate: today,
        startedAt: base - 10_000,
        endedAt: base - 5_000,
        focusSeconds: 1500,
        sessionId: 'session_A',
        blockIndex: 0,
      }),
      makeRecord({
        id: 'rB',
        cronograma: cronogramaRef,
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: yesterday,
        startedAt: base - 50_000,
        endedAt: base - 45_000,
        focusSeconds: 600,
        status: 'interrompida',
        sessionId: 'session_B',
        blockIndex: 1,
      }),
      makeRecord({
        id: 'rC',
        cronograma: cronogramaRef,
        disciplineId: 'd2',
        disciplineName: 'Física',
        localDate: today,
        startedAt: base - 30_000,
        endedAt: base - 25_000,
        focusSeconds: 900,
        sessionId: 'session_C',
      }),
      makeRecord({
        id: 'rD',
        cronograma: cronogramaRef,
        disciplineId: 'removed',
        disciplineName: 'História',
        localDate: today,
        startedAt: base,
        endedAt: base + 1_000,
        focusSeconds: 300,
        sessionId: 'session_D',
        blockIndex: 2,
      }),
    ];

    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [
            makeDiscipline('d1', 'Matemática'),
            makeDiscipline('d2', 'Física'),
            makeDiscipline('d3', 'Química'),
          ],
          sessions: records,
        }),
      ]),
    );
    renderScreen();

    expect(screen.getByText('Faculdade')).toBeInTheDocument();
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 45min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 55min');

    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('Matemática');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 35min');
    expect(screen.getByTestId('discipline-total-d2')).toHaveTextContent('Física');
    expect(screen.getByTestId('discipline-total-d2')).toHaveTextContent('0h 15min');
    expect(screen.getByTestId('discipline-total-d3')).toHaveTextContent('Química');
    expect(screen.getByTestId('discipline-total-d3')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('discipline-total-removed')).toHaveTextContent('História');
    expect(screen.getByTestId('discipline-total-removed')).toHaveTextContent(
      'Disciplina removida',
    );
    expect(screen.getByTestId('discipline-total-removed')).toHaveTextContent('0h 05min');
    expect(
      screen.getByText(
        'Os registros históricos são preservados mesmo quando a disciplina é removida do planejamento.',
      ),
    ).toBeInTheDocument();

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(5);
    // Do mais recente para o mais antigo.
    expect(within(rows[1]).getByText('História')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Bloco 3')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Concluída')).toBeInTheDocument();
    expect(within(rows[1]).getByText('0h 05min')).toBeInTheDocument();

    expect(within(rows[2]).getByText('Matemática')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Álgebra')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Bloco 1')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Concluída')).toBeInTheDocument();
    expect(within(rows[2]).getByText('0h 25min')).toBeInTheDocument();
    expect(within(rows[2]).getByText(formatLocalDate(today))).toBeInTheDocument();
    expect(
      within(rows[2]).getByText(
        `${formatTime(records[0].startedAt)}–${formatTime(records[0].endedAt)}`,
      ),
    ).toBeInTheDocument();

    expect(within(rows[3]).getByText('Física')).toBeInTheDocument();
    expect(within(rows[3]).getAllByText('—')).toHaveLength(2);
    expect(within(rows[3]).getByText('0h 15min')).toBeInTheDocument();

    expect(within(rows[4]).getByText('Matemática')).toBeInTheDocument();
    expect(within(rows[4]).getByText('Bloco 2')).toBeInTheDocument();
    expect(within(rows[4]).getByText('Interrompida')).toBeInTheDocument();
    expect(within(rows[4]).getByText('0h 10min')).toBeInTheDocument();

    // Seletor de data altera apenas o total do dia selecionado.
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: yesterday } });
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 55min');
    expect(screen.getByText('1 registro neste dia.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Data'), {
      target: { value: '2020-01-01' },
    });
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(
      screen.getByText('Nenhuma sessão registrada em 01/01/2020.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 55min');

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar hoje' }));
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 45min');
    expect(screen.getByRole('button', { name: 'Mostrar hoje' })).toBeDisabled();
  });

  it('isola registros e totais por cronograma selecionado', () => {
    const today = localDate();
    const now = Date.now();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [
            makeDiscipline('d1', 'Matemática'),
            makeDiscipline('d3', 'Química'),
          ],
          sessions: [
            makeRecord({
              id: 'r1',
              cronograma: { id: 'c1', name: 'Faculdade' },
              disciplineId: 'd1',
              disciplineName: 'Matemática',
              localDate: today,
              startedAt: now - 60_000,
              endedAt: now - 1_000,
              focusSeconds: 600,
            }),
          ],
        }),
        makeCronograma('c2', 'Curso', {
          disciplines: [
            makeDiscipline('d2', 'Matemática'),
            makeDiscipline('d4', 'Física'),
          ],
          sessions: [
            makeRecord({
              id: 'r2',
              cronograma: { id: 'c2', name: 'Curso' },
              disciplineId: 'd2',
              disciplineName: 'Matemática',
              localDate: today,
              startedAt: now - 30_000,
              endedAt: now - 20_000,
              focusSeconds: 1200,
            }),
            makeRecord({
              id: 'r3',
              cronograma: { id: 'c2', name: 'Curso' },
              disciplineId: 'd4',
              disciplineName: 'Física',
              localDate: today,
              startedAt: now - 10_000,
              endedAt: now - 5_000,
              focusSeconds: 300,
            }),
          ],
        }),
      ]),
    );

    const first = renderScreen('c1');
    expect(screen.getByText('Faculdade')).toBeInTheDocument();
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('discipline-total-d3')).toHaveTextContent('0h 00min');
    expect(screen.queryByTestId('discipline-total-d2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('discipline-total-d4')).not.toBeInTheDocument();
    let rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(within(rows[1]).getByText('Matemática')).toBeInTheDocument();
    expect(within(rows[1]).getByText('0h 10min')).toBeInTheDocument();
    first.unmount();

    renderScreen('c2');
    expect(screen.getByText('Curso')).toBeInTheDocument();
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 25min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 25min');
    expect(screen.getByTestId('discipline-total-d2')).toHaveTextContent('0h 20min');
    expect(screen.getByTestId('discipline-total-d4')).toHaveTextContent('0h 05min');
    expect(screen.queryByTestId('discipline-total-d1')).not.toBeInTheDocument();
    rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText('Física')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Matemática')).toBeInTheDocument();
  });

  it('preserva o nome histórico no registro mesmo após renomear a disciplina', () => {
    const today = localDate();
    const now = Date.now();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática Atual')],
          sessions: [
            makeRecord({
              id: 'r1',
              cronograma: { id: 'c1', name: 'Faculdade' },
              disciplineId: 'd1',
              disciplineName: 'Matemática Antiga',
              localDate: today,
              startedAt: now - 60_000,
              focusSeconds: 600,
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('Matemática Atual');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 10min');
    const row = within(screen.getByRole('table')).getAllByRole('row')[1];
    expect(within(row).getByText('Matemática Antiga')).toBeInTheDocument();
  });

  it('exibe estados vazios quando não há registros nem disciplinas', () => {
    seedState(makeState([makeCronograma('c1', 'Faculdade')]));
    renderScreen();

    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 00min');
    expect(
      screen.getByText(`Nenhuma sessão registrada em ${formatLocalDate(localDate())}.`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Cadastre disciplinas no Planejamento deste cronograma para acompanhar as horas líquidas acumuladas de cada uma.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Nenhum bloco registrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('sem cronograma selecionado exibe estado vazio orientando o Painel', () => {
    seedState(makeState([makeCronograma('c1', 'Faculdade')]));
    render(
      <AppStoreProvider>
        <RegistrosScreen />
      </AppStoreProvider>,
    );

    expect(screen.getByText('Nenhum cronograma selecionado')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Selecione ou crie um cronograma no Painel para consultar os registros de estudo.',
      ),
    ).toBeInTheDocument();
  });

  it('seleciona individualmente e em lote com estado indeterminado, cancela e recalcula totais', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const today = localDate(now);
    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = localDate(yesterdayDate);
    const base = now - 300_000;
    const ref = { id: 'c1', name: 'Faculdade' };
    const r1 = makeRecord({
      id: 'r1',
      cronograma: ref,
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: today,
      startedAt: base - 10_000,
      endedAt: base - 5_000,
      focusSeconds: 1500,
      sessionId: 's1',
      blockIndex: 0,
    });
    const r2 = makeRecord({
      id: 'r2',
      cronograma: ref,
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: today,
      startedAt: base - 20_000,
      endedAt: base - 15_000,
      focusSeconds: 900,
      sessionId: 's1',
      blockIndex: 1,
    });
    const r3 = makeRecord({
      id: 'r3',
      cronograma: ref,
      disciplineId: 'd2',
      disciplineName: 'Física',
      localDate: yesterday,
      startedAt: base - 30_000,
      endedAt: base - 25_000,
      focusSeconds: 600,
      sessionId: 's2',
      blockIndex: 0,
    });
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [
            makeDiscipline('d1', 'Matemática'),
            makeDiscipline('d2', 'Física'),
          ],
          sessions: [r1, r2, r3],
        }),
      ]),
    );
    const first = renderScreen('c1');

    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 40min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 50min');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 40min');
    expect(screen.getByTestId('discipline-total-d2')).toHaveTextContent('0h 10min');

    const deleteButton = screen.getByRole('button', {
      name: 'Excluir selecionados',
    });
    expect(deleteButton).toBeDisabled();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
    const selectAll = screen.getByRole('checkbox', {
      name: 'Selecionar todos',
    }) as HTMLInputElement;
    expect(selectAll).not.toBeChecked();
    expect(selectAll.indeterminate).toBe(false);

    const table = screen.getByRole('table');
    const mobileList = screen.getByTestId('history-mobile-list');
    const labelR1 = selectionLabel(r1);
    const labelR2 = selectionLabel(r2);
    const labelR3 = selectionLabel(r3);
    expect(within(table).getByRole('checkbox', { name: labelR1 })).toBeInTheDocument();
    expect(
      within(mobileList).getByRole('checkbox', { name: labelR1 }),
    ).toBeInTheDocument();

    await user.click(within(table).getByRole('checkbox', { name: labelR1 }));
    expect(within(table).getByRole('checkbox', { name: labelR1 })).toBeChecked();
    expect(within(mobileList).getByRole('checkbox', { name: labelR1 })).toBeChecked();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('1 selecionado');
    expect(deleteButton).toBeEnabled();
    expect(selectAll).not.toBeChecked();
    expect(selectAll.indeterminate).toBe(true);

    // Marcar pelo card mobile reflete na tabela e no contador.
    await user.click(within(mobileList).getByRole('checkbox', { name: labelR2 }));
    expect(within(table).getByRole('checkbox', { name: labelR2 })).toBeChecked();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('2 selecionados');
    expect(selectAll.indeterminate).toBe(true);

    // Selecionar todos a partir do estado parcial marca o restante.
    await user.click(selectAll);
    expect(selectAll).toBeChecked();
    expect(selectAll.indeterminate).toBe(false);
    expect(screen.getByTestId('selection-count')).toHaveTextContent('3 selecionados');
    expect(within(table).getByRole('checkbox', { name: labelR3 })).toBeChecked();

    // Desmarcar Selecionar todos limpa a seleção e desabilita a exclusão.
    await user.click(selectAll);
    expect(selectAll).not.toBeChecked();
    expect(selectAll.indeterminate).toBe(false);
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
    expect(deleteButton).toBeDisabled();

    await user.click(within(table).getByRole('checkbox', { name: labelR1 }));
    await user.click(within(table).getByRole('checkbox', { name: labelR2 }));
    expect(screen.getByTestId('selection-count')).toHaveTextContent('2 selecionados');

    await user.click(deleteButton);
    let confirm = screen.getByRole('dialog', { name: 'Excluir registros' });
    expect(confirm).toHaveTextContent('2 registros');
    expect(confirm).toHaveTextContent('0h 40min');
    expect(confirm).toHaveTextContent('permanentemente');
    expect(confirm).toHaveTextContent('progresso das metas');
    expect(confirm).toHaveTextContent('total consolidado');
    expect(confirm).toHaveTextContent('não pode ser desfeita');
    expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(
      within(confirm).getByRole('button', { name: 'Excluir' }),
    ).toBeInTheDocument();

    // Cancelar preserva a seleção e os registros.
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('2 selecionados');
    expect(deleteButton).toHaveFocus();

    // Esc também cancela e mantém a seleção.
    await user.click(deleteButton);
    confirm = screen.getByRole('dialog', { name: 'Excluir registros' });
    expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('2 selecionados');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 50min');

    // Confirmar remove somente os selecionados e recalcula tudo imediatamente.
    await user.click(deleteButton);
    confirm = screen.getByRole('dialog', { name: 'Excluir registros' });
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }));
    expect(
      screen.queryByRole('dialog', { name: 'Excluir registros' }),
    ).not.toBeInTheDocument();
    const success = screen.getByRole('dialog', { name: 'Registros excluídos' });
    expect(success).toHaveTextContent('2 registros foram excluídos permanentemente.');
    expect(success).toHaveTextContent('0h 40min');
    expect(success).toHaveTextContent('progresso das metas');
    const understood = within(success).getByRole('button', { name: 'Entendi' });
    expect(understood).toHaveFocus();

    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('discipline-total-d2')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
    expect(
      screen.getByRole('button', { name: 'Excluir selecionados' }),
    ).toBeDisabled();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    expect(
      within(screen.getByRole('table')).queryByRole('checkbox', { name: labelR1 }),
    ).not.toBeInTheDocument();
    expect(loadState().state.cronogramas[0].sessions.map((item) => item.id)).toEqual([
      'r3',
    ]);

    await user.click(understood);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Persistência após recarregar: os registros excluídos não retornam.
    first.unmount();
    renderScreen('c1');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 10min');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
  });

  it('exclui um único registro preservando o bloco irmão e exibe estado vazio ao excluir todos', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const today = localDate(now);
    const ref = { id: 'c1', name: 'Faculdade' };
    const r1 = makeRecord({
      id: 'r1',
      cronograma: ref,
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: today,
      startedAt: now - 30_000,
      endedAt: now - 25_000,
      focusSeconds: 600,
      sessionId: 's1',
      blockIndex: 0,
    });
    const r2 = makeRecord({
      id: 'r2',
      cronograma: ref,
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: today,
      startedAt: now - 20_000,
      endedAt: now - 15_000,
      focusSeconds: 600,
      sessionId: 's1',
      blockIndex: 1,
    });
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
          sessions: [r1, r2],
        }),
      ]),
    );
    renderScreen('c1');

    const labelR1 = selectionLabel(r1);
    const labelR2 = selectionLabel(r2);
    let table = screen.getByRole('table');

    await user.click(within(table).getByRole('checkbox', { name: labelR1 }));
    await user.click(screen.getByRole('button', { name: 'Excluir selecionados' }));
    let confirm = screen.getByRole('dialog', { name: 'Excluir registro' });
    expect(confirm).toHaveTextContent('este registro');
    expect(confirm).toHaveTextContent('1 registro');
    expect(confirm).toHaveTextContent('0h 10min');
    expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }));

    let success = screen.getByRole('dialog', { name: 'Registro excluído' });
    expect(success).toHaveTextContent('1 registro foi excluído permanentemente.');
    const understood = within(success).getByRole('button', { name: 'Entendi' });
    expect(understood).toHaveFocus();
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 10min');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 10min');
    table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByRole('checkbox', { name: labelR2 })).toBeInTheDocument();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
    const persisted = loadState().state.cronogramas[0].sessions;
    expect(persisted.map((item) => item.id)).toEqual(['r2']);
    expect(persisted[0].sessionId).toBe('s1');
    await user.click(understood);

    // Excluir o último registro deixa o histórico vazio e os totais zerados.
    await user.click(
      within(screen.getByRole('table')).getByRole('checkbox', { name: labelR2 }),
    );
    await user.click(screen.getByRole('button', { name: 'Excluir selecionados' }));
    confirm = screen.getByRole('dialog', { name: 'Excluir registro' });
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }));
    success = screen.getByRole('dialog', { name: 'Registro excluído' });
    await user.click(within(success).getByRole('button', { name: 'Entendi' }));

    expect(screen.getByText('Nenhum bloco registrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Excluir selecionados' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 00min');
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(0);
  });

  it('limpa a seleção ao trocar de cronograma e ao sair da tela', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const today = localDate(now);
    const r1 = makeRecord({
      id: 'r1',
      cronograma: { id: 'c1', name: 'Faculdade' },
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: today,
      startedAt: now - 20_000,
      endedAt: now - 15_000,
      focusSeconds: 300,
      sessionId: 's1',
      blockIndex: 0,
    });
    const r2 = makeRecord({
      id: 'r2',
      cronograma: { id: 'c2', name: 'Curso' },
      disciplineId: 'd2',
      disciplineName: 'Física',
      localDate: today,
      startedAt: now - 10_000,
      endedAt: now - 5_000,
      focusSeconds: 600,
      sessionId: 's2',
      blockIndex: 0,
    });
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', { sessions: [r1] }),
        makeCronograma('c2', 'Curso', { sessions: [r2] }),
      ]),
    );

    // Troca de cronograma com a tela ainda montada limpa a seleção.
    const first = render(
      <AppStoreProvider>
        <CronogramaSwitchHarness />
      </AppStoreProvider>,
    );
    await user.click(
      within(screen.getByRole('table')).getByRole('checkbox', {
        name: selectionLabel(r1),
      }),
    );
    expect(screen.getByTestId('selection-count')).toHaveTextContent('1 selecionado');
    await user.click(screen.getByRole('button', { name: 'Trocar para Curso' }));
    expect(screen.getByText('Curso')).toBeInTheDocument();
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
    const selectAll = screen.getByRole('checkbox', {
      name: 'Selecionar todos',
    }) as HTMLInputElement;
    expect(selectAll).not.toBeChecked();
    expect(selectAll.indeterminate).toBe(false);
    expect(
      within(screen.getByRole('table')).getByRole('checkbox', {
        name: selectionLabel(r2),
      }),
    ).not.toBeChecked();
    first.unmount();

    // Sair da tela e voltar também recomeça sem seleção.
    render(<App />);
    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    await user.click(screen.getByRole('button', { name: 'Registros' }));
    await user.click(
      within(screen.getByRole('table')).getByRole('checkbox', {
        name: selectionLabel(r1),
      }),
    );
    expect(screen.getByTestId('selection-count')).toHaveTextContent('1 selecionado');
    await user.click(screen.getByRole('button', { name: 'Painel' }));
    await user.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByTestId('selection-count')).toHaveTextContent('0 selecionados');
    expect(
      within(screen.getByRole('table')).getByRole('checkbox', {
        name: selectionLabel(r1),
      }),
    ).not.toBeChecked();
  });

  it('atualiza metas e total consolidado do painel ao excluir registros', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const today = localDate(now);
    const r1 = makeRecord({
      id: 'r1',
      cronograma: { id: 'c1', name: 'Faculdade' },
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      localDate: today,
      startedAt: now - 30_000,
      endedAt: now - 20_000,
      focusSeconds: 600,
      sessionId: 's1',
      blockIndex: 0,
    });
    const r2 = makeRecord({
      id: 'r2',
      cronograma: { id: 'c2', name: 'Curso' },
      disciplineId: 'd2',
      disciplineName: 'Física',
      localDate: today,
      startedAt: now - 10_000,
      endedAt: now - 5_000,
      focusSeconds: 300,
      sessionId: 's2',
      blockIndex: 0,
    });
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
          goals: [makeGoal('g1', 'd1', { targetMinutes: 10 })],
          sessions: [r1],
        }),
        makeCronograma('c2', 'Curso', { sessions: [r2] }),
      ]),
    );
    render(<App />);

    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 15min');
    expect(
      within(screen.getByTestId('cronograma-card-c1')).getByText(
        '1 de 1 metas com carga horária',
      ),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    await user.click(screen.getByRole('button', { name: 'Registros' }));
    await user.click(
      within(screen.getByRole('table')).getByRole('checkbox', {
        name: selectionLabel(r1),
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Excluir selecionados' }));
    const confirm = screen.getByRole('dialog', { name: 'Excluir registro' });
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }));
    const success = screen.getByRole('dialog', { name: 'Registro excluído' });
    await user.click(within(success).getByRole('button', { name: 'Entendi' }));

    expect(screen.getByTestId('day-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('accumulated-total')).toHaveTextContent('0h 00min');
    expect(screen.getByTestId('discipline-total-d1')).toHaveTextContent('0h 00min');

    await user.click(screen.getByRole('button', { name: 'Planejamento' }));
    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(
      screen.getByRole('progressbar', {
        name: 'Progresso da meta de Matemática (Disciplina inteira)',
      }),
    ).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByTestId('goal-card-g1')).toHaveTextContent(
      '0h 00min de 0h 10min',
    );

    await user.click(screen.getByRole('button', { name: 'Painel' }));
    expect(screen.getByTestId('combined-day-total')).toHaveTextContent('0h 05min');
    expect(
      within(screen.getByTestId('cronograma-card-c1')).getByText(
        '0 de 1 metas com carga horária',
      ),
    ).toBeInTheDocument();
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(0);
  });
});
