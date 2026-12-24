import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatLocalDate, formatTime, localDate } from '../domain/time';
import { AppStoreProvider } from '../state/store';
import {
  makeCronograma,
  makeDiscipline,
  makeRecord,
  makeState,
  seedState,
} from '../test/fixtures';
import { ScreenBoot } from '../test/screenHarness';
import { RegistrosScreen } from './RegistrosScreen';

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
});
