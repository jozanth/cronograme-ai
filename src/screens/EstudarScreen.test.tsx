import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { resetAlarm } from '../alarm';
import { loadState } from '../domain/storage';
import { AppStoreProvider } from '../state/store';
import {
  makeCronograma,
  makeDiscipline,
  makeScheduleEntry,
  makeState,
  makeSubtopic,
  seedState,
} from '../test/fixtures';
import { ScreenBoot } from '../test/screenHarness';
import { EstudarScreen } from './EstudarScreen';

const START = new Date(2026, 11, 22, 10, 0, 0).getTime();

function makeCronogramaFaculdade(
  overrides: Parameters<typeof makeCronograma>[2] = {},
) {
  return makeCronograma('c1', 'Faculdade', overrides);
}

function renderScreen(cronogramaId = 'c1') {
  return render(
    <AppStoreProvider>
      <ScreenBoot cronogramaId={cronogramaId} view="estudar">
        <EstudarScreen />
      </ScreenBoot>
    </AppStoreProvider>,
  );
}

interface AlarmAudioCall {
  src: string;
  muted: boolean;
  currentTime: number;
}

function installAlarmAudioMock(
  options: { throwOnConstruct?: boolean; throwOnPlay?: boolean; rejectPlay?: boolean } = {},
) {
  const calls: AlarmAudioCall[] = [];
  const instances: Array<{
    src: string;
    preload: string;
    muted: boolean;
    currentTime: number;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
  }> = [];

  class FakeAlarmAudio {
    src: string;
    preload = '';
    muted = false;
    currentTime = 0;
    play = vi.fn(() => {
      calls.push({ src: this.src, muted: this.muted, currentTime: this.currentTime });
      if (options.throwOnPlay) throw new Error('falha ao tocar');
      if (options.rejectPlay) return Promise.reject(new Error('bloqueado'));
      return Promise.resolve();
    });
    pause = vi.fn();

    constructor(src?: string) {
      if (options.throwOnConstruct) throw new Error('sem áudio');
      this.src = src ?? '';
      instances.push(this);
    }
  }

  vi.stubGlobal('Audio', FakeAlarmAudio);
  return { calls, instances };
}

function getPreviewItems(): HTMLElement[] {
  const heading = screen.getByText(/Prévia dos blocos/);
  const container = heading.parentElement;
  if (!container) throw new Error('Prévia não encontrada');
  return within(container).getAllByRole('listitem');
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
  it('carrega o preset da primeira disciplina selecionada e exibe subtópico opcional', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              subtopicsEnabled: true,
              subtopics: [makeSubtopic('s1', 'Álgebra')],
              timerPreset: { focusMinutes: 30, breakMinutes: 6, pauses: 2 },
            }),
            makeDiscipline('d2', 'Física', {
              timerPreset: { focusMinutes: 50, breakMinutes: 10, pauses: 3 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(25);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(5);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(1);
    expect(screen.queryByLabelText('Subtópico de Matemática')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(30);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(6);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(2);
    const subtopicSelect = screen.getByLabelText('Subtópico de Matemática');
    expect(subtopicSelect).toHaveValue('');
    expect(within(subtopicSelect).getByRole('option', { name: 'Sem subtópico' })).toBeInTheDocument();
    await user.selectOptions(subtopicSelect, 's1');
    expect(subtopicSelect).toHaveValue('s1');

    // A segunda disciplina não altera o preset carregado da primeira.
    await user.click(screen.getByRole('checkbox', { name: 'Física' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(30);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(6);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(2);
    expect(screen.queryByLabelText('Subtópico de Física')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Alternar entre disciplinas' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Uma disciplina por vez' })).toBeInTheDocument();

    // Remover a primeira disciplina carrega o preset da nova primeira.
    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(screen.queryByLabelText('Subtópico de Matemática')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(50);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(10);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(3);
    expect(screen.queryByRole('radio', { name: 'Alternar entre disciplinas' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Física' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(25);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(5);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(1);
    expect(screen.queryByText(/Prévia dos blocos/)).not.toBeInTheDocument();
  });

  it('ordena disciplinas e monta a prévia nas duas organizações de blocos', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              subtopicsEnabled: true,
              subtopics: [makeSubtopic('s1', 'Álgebra')],
              timerPreset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
            }),
            makeDiscipline('d2', 'Física', {
              timerPreset: { focusMinutes: 50, breakMinutes: 10, pauses: 3 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    await user.selectOptions(screen.getByLabelText('Subtópico de Matemática'), 's1');
    await user.click(screen.getByRole('checkbox', { name: 'Física' }));

    expect(screen.getByText('1º')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mover Matemática para cima' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mover Física para baixo' })).toBeDisabled();

    expect(getPreviewItems().map((item) => item.textContent)).toEqual([
      'Bloco 1: Matemática — Álgebra · 0h 30min',
      'Bloco 2: Física · 0h 30min',
      'Bloco 3: Matemática — Álgebra · 0h 30min',
    ]);

    await user.click(screen.getByRole('radio', { name: 'Uma disciplina por vez' }));
    expect(getPreviewItems().map((item) => item.textContent)).toEqual([
      'Bloco 1: Matemática — Álgebra · 0h 30min',
      'Bloco 2: Matemática — Álgebra · 0h 30min',
      'Bloco 3: Física · 0h 30min',
    ]);

    await user.click(screen.getByRole('button', { name: 'Mover Física para cima' }));
    expect(getPreviewItems().map((item) => item.textContent)).toEqual([
      'Bloco 1: Física · 0h 30min',
      'Bloco 2: Física · 0h 30min',
      'Bloco 3: Matemática — Álgebra · 0h 30min',
    ]);
    // Reordenar não troca o preset confirmado no formulário.
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(30);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(2);

    await user.click(screen.getByRole('radio', { name: 'Alternar entre disciplinas' }));
    expect(getPreviewItems().map((item) => item.textContent)).toEqual([
      'Bloco 1: Física · 0h 30min',
      'Bloco 2: Matemática — Álgebra · 0h 30min',
      'Bloco 3: Física · 0h 30min',
    ]);
  });

  it('valida seleção, campos do timer e blocos insuficientes sem iniciar a sessão', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 0 },
            }),
            makeDiscipline('d2', 'Física', {
              timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 0 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.getByText('Selecione ao menos uma disciplina para estudar.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    await user.clear(screen.getByLabelText('Foco (minutos)'));
    await user.type(screen.getByLabelText('Foco (minutos)'), '0');
    await user.clear(screen.getByLabelText('Intervalo (minutos)'));
    await user.type(screen.getByLabelText('Intervalo (minutos)'), '0');
    await user.clear(screen.getByLabelText('Quantidade de pausas'));
    await user.type(screen.getByLabelText('Quantidade de pausas'), '-1');
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(
      screen.getByText('Informe uma duração de foco inteira de pelo menos 1 minuto.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Informe uma duração de intervalo inteira de pelo menos 1 minuto.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Informe uma quantidade de pausas inteira maior ou igual a zero.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Foco (minutos)'));
    await user.type(screen.getByLabelText('Foco (minutos)'), '1');
    await user.clear(screen.getByLabelText('Intervalo (minutos)'));
    await user.type(screen.getByLabelText('Intervalo (minutos)'), '1');
    await user.clear(screen.getByLabelText('Quantidade de pausas'));
    await user.type(screen.getByLabelText('Quantidade de pausas'), '0');
    await user.click(screen.getByRole('checkbox', { name: 'Física' }));
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(
      screen.getByText(
        'Há 2 disciplinas selecionadas, mas apenas 1 bloco de foco. Aumente a quantidade de pausas ou remova disciplinas.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Quantidade de pausas'));
    await user.type(screen.getByLabelText('Quantidade de pausas'), '1');
    expect(getPreviewItems()).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
    expect(screen.getByText('Bloco 1 de 2')).toBeInTheDocument();
  });

  it('inicia sessão manual multi-disciplina, salva o preset para todas as participantes e registra blocos concluídos', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              subtopicsEnabled: true,
              subtopics: [makeSubtopic('s1', 'Álgebra')],
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
            makeDiscipline('d2', 'Física', {
              timerPreset: { focusMinutes: 5, breakMinutes: 5, pauses: 0 },
            }),
            makeDiscipline('d3', 'Química', {
              timerPreset: { focusMinutes: 9, breakMinutes: 9, pauses: 9 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.change(screen.getByLabelText('Subtópico de Matemática'), {
      target: { value: 's1' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Física' }));
    fireEvent.change(screen.getByLabelText('Intervalo (minutos)'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
    expect(screen.getByText('Cronograma: Faculdade')).toBeInTheDocument();
    expect(screen.getByText('Foco')).toBeInTheDocument();
    expect(screen.getByText('Bloco 1 de 2')).toBeInTheDocument();
    expect(screen.getAllByText('Matemática').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Álgebra').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    const stored = loadState().state;
    const active = stored.activeSession;
    expect(active).not.toBeNull();
    expect(active).toMatchObject({
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      preset: { focusMinutes: 1, breakMinutes: 2, pauses: 1 },
      breakSeconds: 120,
      phase: 'foco',
    });
    expect(active!.blocks).toHaveLength(2);
    expect(active!.blocks[0]).toMatchObject({
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      focusSeconds: 60,
    });
    expect(active!.blocks[1]).toMatchObject({
      disciplineId: 'd2',
      disciplineName: 'Física',
      focusSeconds: 60,
    });
    const disciplines = stored.cronogramas[0].disciplines;
    expect(disciplines.find((item) => item.id === 'd1')!.timerPreset).toEqual({
      focusMinutes: 1,
      breakMinutes: 2,
      pauses: 1,
    });
    expect(disciplines.find((item) => item.id === 'd2')!.timerPreset).toEqual({
      focusMinutes: 1,
      breakMinutes: 2,
      pauses: 1,
    });
    expect(disciplines.find((item) => item.id === 'd3')!.timerPreset).toEqual({
      focusMinutes: 9,
      breakMinutes: 9,
      pauses: 9,
    });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(
      screen.getByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:02:00');
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(1);
    expect(loadState().state.activeSession?.pendingPhase).toBe('intervalo');

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar intervalo' }));
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:02:00');

    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(
      screen.getByText('Intervalo concluído. Aguardando você iniciar o foco.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar foco' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(screen.getAllByText('Física').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar foco' }));
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();

    const finalState = loadState().state;
    expect(finalState.activeSession).toBeNull();
    const records = finalState.cronogramas[0].sessions;
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      blockIndex: 0,
      focusSeconds: 60,
      status: 'concluida',
      localDate: '2026-12-22',
    });
    expect(records[1]).toMatchObject({
      disciplineId: 'd2',
      disciplineName: 'Física',
      blockIndex: 1,
      focusSeconds: 60,
      status: 'concluida',
      localDate: '2026-12-22',
    });
    expect(records[0].sessionId).toBe(records[1].sessionId);
    expect(records[0].id).toBe(`record_${records[0].sessionId}_0`);
    expect(records[1].id).toBe(`record_${records[1].sessionId}_1`);
    expect(records[0].endedAt).toBe(START + 60_000);
    expect(records[1].endedAt).toBe(START + 240_000);
  });

  it('congela na pausa de emergência sem contar tempo e encerra manualmente como interrompida', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:50');

    fireEvent.click(screen.getByRole('button', { name: 'Pausa de emergência' }));
    expect(screen.getByText('Timer congelado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retomar' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:50');

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:50');

    fireEvent.click(screen.getByRole('button', { name: 'Retomar' }));
    expect(screen.queryByText('Timer congelado')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:50');

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:45');

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    const stored = loadState().state;
    expect(stored.activeSession).toBeNull();
    expect(stored.cronogramas[0].sessions).toHaveLength(1);
    expect(stored.cronogramas[0].sessions[0]).toMatchObject({
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      blockIndex: 0,
      status: 'interrompida',
      focusSeconds: 15,
      localDate: '2026-12-22',
      // O tempo congelado desloca o início da fase e não entra na duração.
      startedAt: START + 30_000,
      endedAt: START + 45_000,
    });
    expect(stored.cronogramas[0].sessions[0].sessionId).toBeTruthy();

    // Encerramento imediato (0 s) também registra o bloco em foco como interrompido.
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    const afterZero = loadState().state.cronogramas[0].sessions;
    expect(afterZero).toHaveLength(2);
    expect(afterZero[1]).toMatchObject({
      blockIndex: 0,
      status: 'interrompida',
      focusSeconds: 0,
      startedAt: START + 45_000,
      endedAt: START + 45_000,
    });
    expect(afterZero[0].sessionId).not.toBe(afterZero[1].sessionId);

    // Interrupção durante o intervalo não cria registro extra além do bloco concluído.
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar intervalo' }));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:50');
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    const afterInterval = loadState().state.cronogramas[0].sessions;
    expect(afterInterval).toHaveLength(3);
    const thirdSession = afterInterval[2].sessionId;
    const thirdRecords = afterInterval.filter((record) => record.sessionId === thirdSession);
    expect(thirdRecords).toHaveLength(1);
    expect(thirdRecords[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
    });
    expect(loadState().state.activeSession).toBeNull();
  });

  it('toca o alarme ao final de cada bloco, aguarda início manual e conclui no último foco', () => {
    const { calls, instances } = installAlarmAudioMock();

    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(instances).toHaveLength(1);
    expect(instances[0].src).toBe('/alarm_sound.mp3');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ muted: true, currentTime: 0 });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({
      src: '/alarm_sound.mp3',
      muted: false,
      currentTime: 0,
    });

    // O tempo de espera não reduz a contagem nem gera novo alarme.
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(2);
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(1);

    instances[0].pause.mockClear();
    instances[0].currentTime = 7;
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar intervalo' }));
    expect(instances[0].pause).toHaveBeenCalledTimes(1);
    expect(instances[0].currentTime).toBe(0);
    expect(
      screen.queryByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(calls).toHaveLength(2);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText('Intervalo concluído. Aguardando você iniciar o foco.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar foco' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(3);
    expect(calls[2]).toMatchObject({
      src: '/alarm_sound.mp3',
      muted: false,
      currentTime: 0,
    });

    instances[0].pause.mockClear();
    instances[0].currentTime = 4;
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar foco' }));
    expect(instances[0].pause).toHaveBeenCalledTimes(1);
    expect(instances[0].currentTime).toBe(0);
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(calls).toHaveLength(3);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();
    expect(calls).toHaveLength(4);
    expect(calls[3]).toMatchObject({
      src: '/alarm_sound.mp3',
      muted: false,
      currentTime: 0,
    });
    expect(instances).toHaveLength(1);

    const stored = loadState().state;
    expect(stored.activeSession).toBeNull();
    const records = stored.cronogramas[0].sessions;
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      disciplineName: 'Matemática',
      status: 'concluida',
      focusSeconds: 60,
      localDate: '2026-12-22',
      blockIndex: 0,
      startedAt: START,
      endedAt: START + 60_000,
    });
    expect(records[1]).toMatchObject({
      disciplineName: 'Matemática',
      status: 'concluida',
      focusSeconds: 60,
      localDate: '2026-12-22',
      blockIndex: 1,
      startedAt: START + 150_000,
      endedAt: START + 210_000,
    });
    expect(records[0].sessionId).toBe(records[1].sessionId);
  });

  it('para o alarme imediatamente ao encerrar manualmente a sessão durante a espera', () => {
    const { calls, instances } = installAlarmAudioMock();
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(calls).toHaveLength(2);

    instances[0].pause.mockClear();
    instances[0].currentTime = 8;
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));

    expect(instances[0].pause).toHaveBeenCalledTimes(1);
    expect(instances[0].currentTime).toBe(0);
    expect(calls).toHaveLength(2);
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();
    const stored = loadState().state;
    expect(stored.activeSession).toBeNull();
    expect(stored.cronogramas[0].sessions).toHaveLength(1);
    expect(stored.cronogramas[0].sessions[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
    });
  });

  it('encerra durante a espera sem registrar o bloco ainda não iniciado', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();

    const stored = loadState().state;
    expect(stored.activeSession).toBeNull();
    expect(stored.cronogramas[0].sessions).toHaveLength(1);
    expect(stored.cronogramas[0].sessions[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
    });
    expect(
      stored.cronogramas[0].sessions.some((record) => record.blockIndex === 1),
    ).toBe(false);
  });

  it('exibe a preferência global de transição, inicia em Manual e permite alterar antes e durante a sessão', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    const group = screen.getByRole('group', { name: 'Transição entre blocos' });
    const manual = within(group).getByRole('radio', { name: 'Manual' });
    const automatic = within(group).getByRole('radio', { name: 'Automático' });
    expect(manual).toBeChecked();
    expect(automatic).not.toBeChecked();
    expect(loadState().state.blockTransitionMode).toBe('manual');

    fireEvent.click(automatic);
    expect(automatic).toBeChecked();
    expect(manual).not.toBeChecked();
    expect(loadState().state.blockTransitionMode).toBe('automatic');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();

    const sessionGroup = screen.getByRole('group', { name: 'Transição entre blocos' });
    expect(within(sessionGroup).getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(within(sessionGroup).getByText('Automático')).toBeInTheDocument();
    expect(screen.getByText('Preferência de transição')).toBeInTheDocument();

    fireEvent.click(within(sessionGroup).getByRole('radio', { name: 'Manual' }));
    expect(within(sessionGroup).getByRole('radio', { name: 'Manual' })).toBeChecked();
    expect(loadState().state.blockTransitionMode).toBe('manual');
    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
  });

  it('no modo Automático avança blocos sem espera, toca o alarme em cada término e conclui no último foco', () => {
    const { calls } = installAlarmAudioMock();
    seedState(
      makeState(
        [
          makeCronogramaFaculdade({
            disciplines: [
              makeDiscipline('d1', 'Matemática', {
                timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
              }),
            ],
          }),
        ],
        null,
        'automatic',
      ),
    );
    renderScreen();
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar intervalo' })).not.toBeInTheDocument();
    expect(screen.queryByText('Foco concluído. Aguardando você iniciar o intervalo.')).not.toBeInTheDocument();
    expect(screen.getByText('Intervalo')).toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ src: '/alarm_sound.mp3', muted: false, currentTime: 0 });
    const afterFocus = loadState().state;
    expect(afterFocus.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      blockIndex: 0,
      phaseStartedAt: START + 60_000,
    });
    expect(afterFocus.cronogramas[0].sessions).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar foco' })).not.toBeInTheDocument();
    expect(screen.getByText('Foco')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(calls).toHaveLength(3);
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 1,
      phaseStartedAt: START + 120_000,
    });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();
    expect(calls).toHaveLength(4);
    expect(calls[3]).toMatchObject({ src: '/alarm_sound.mp3', muted: false, currentTime: 0 });

    const finalState = loadState().state;
    expect(finalState.activeSession).toBeNull();
    const records = finalState.cronogramas[0].sessions;
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(records.map((record) => record.status)).toEqual(['concluida', 'concluida']);
    expect(records.map((record) => record.focusSeconds)).toEqual([60, 60]);
    expect(records[0].endedAt).toBe(START + 60_000);
    expect(records[1].endedAt).toBe(START + 180_000);
  });

  it('troca de Automático para Manual durante um bloco em contagem e entra em espera no término', () => {
    seedState(
      makeState(
        [
          makeCronogramaFaculdade({
            disciplines: [
              makeDiscipline('d1', 'Matemática', {
                timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
              }),
            ],
          }),
        ],
        null,
        'automatic',
      ),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:30');

    fireEvent.click(screen.getByRole('radio', { name: 'Manual' }));
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00:30');
    expect(loadState().state.blockTransitionMode).toBe('manual');
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
    });

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(
      screen.getByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: 'intervalo',
      blockIndex: 0,
    });
  });

  it('troca de Manual para Automático durante a espera sem iniciar o bloco e mantém a pausa indisponível', () => {
    const { calls, instances } = installAlarmAudioMock();
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();
    expect(calls).toHaveLength(2);

    fireEvent.click(screen.getByRole('radio', { name: 'Automático' }));
    expect(loadState().state.blockTransitionMode).toBe('automatic');
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: 'intervalo',
      blockIndex: 0,
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(
      screen.getByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pausa de emergência' }),
    ).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(2);
    expect(loadState().state.activeSession?.pendingPhase).toBe('intervalo');

    instances[0].pause.mockClear();
    instances[0].currentTime = 9;
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar intervalo' }));
    expect(instances[0].pause).toHaveBeenCalledTimes(1);
    expect(instances[0].currentTime).toBe(0);
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(2);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar foco' })).not.toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(3);
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'foco',
      pendingPhase: null,
      blockIndex: 1,
    });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(calls).toHaveLength(4);
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(2);
  });

  it('recarrega durante a espera após trocar para Automático e restaura a preferência sem contar o bloco pendente', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    const first = renderScreen();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Automático' }));
    expect(loadState().state.activeSession?.pendingPhase).toBe('intervalo');
    expect(loadState().state.blockTransitionMode).toBe('automatic');

    first.unmount();
    renderScreen();
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).not.toBeInTheDocument();

    const recovered = loadState().state;
    expect(recovered.blockTransitionMode).toBe('automatic');
    expect(recovered.activeSession).toBeNull();
    expect(recovered.cronogramas[0].sessions).toHaveLength(1);
    expect(recovered.cronogramas[0].sessions[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
    });
  });

  it('exibe fallback visual do alarme nas transições automáticas e na conclusão', () => {
    vi.stubGlobal('Audio', undefined);
    seedState(
      makeState(
        [
          makeCronogramaFaculdade({
            disciplines: [
              makeDiscipline('d1', 'Matemática', {
                timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
              }),
            ],
          }),
        ],
        null,
        'automatic',
      ),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.getByText(
        'O alarme sonoro não está disponível neste navegador. As mudanças de fase serão indicadas na tela.',
      ),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText('O alarme sonoro não pôde ser tocado. A mudança de fase foi indicada na tela.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Intervalo')).toBeInTheDocument();
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
    });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Foco')).toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(
      screen.getByText(
        'O alarme sonoro não pôde ser tocado. A conclusão da sessão foi indicada na tela.',
      ),
    ).toBeInTheDocument();
  });

  it('exibe fallback visual quando o áudio não está disponível', () => {
    vi.stubGlobal('Audio', undefined);
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.getByText(
        'O alarme sonoro não está disponível neste navegador. As mudanças de fase serão indicadas na tela.',
      ),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText('O alarme sonoro não pôde ser tocado. A mudança de fase foi indicada na tela.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar intervalo' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText('Intervalo concluído. Aguardando você iniciar o foco.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar foco' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar foco' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByText(
        'O alarme sonoro não pôde ser tocado. A conclusão da sessão foi indicada na tela.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
  });

  it('mantém a transição e exibe aviso quando o navegador bloqueia a reprodução do alarme', async () => {
    installAlarmAudioMock({ rejectPlay: true });
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.queryByText(
        'O alarme sonoro não está disponível neste navegador. As mudanças de fase serão indicadas na tela.',
      ),
    ).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      screen.getByText('O alarme sonoro não pôde ser tocado. A mudança de fase foi indicada na tela.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Foco concluído. Aguardando você iniciar o intervalo.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
  });

  it('recarrega durante a espera e recupera a sessão como interrompida sem contar o próximo bloco', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 1, breakMinutes: 1, pauses: 1 },
            }),
          ],
        }),
      ]),
    );
    const first = renderScreen();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(loadState().state.activeSession?.pendingPhase).toBe('intervalo');
    expect(loadState().state.cronogramas[0].sessions).toHaveLength(1);

    first.unmount();
    renderScreen();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    const recovered = loadState().state;
    expect(recovered.activeSession).toBeNull();
    expect(recovered.cronogramas[0].sessions).toHaveLength(1);
    expect(recovered.cronogramas[0].sessions[0]).toMatchObject({
      blockIndex: 0,
      status: 'concluida',
      focusSeconds: 60,
    });
  });

  it('modo Dia da grade lista blocos ordenados, valida intervalo e orienta dia vazio', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              subtopicsEnabled: true,
              subtopics: [makeSubtopic('s1', 'Álgebra')],
              timerPreset: { focusMinutes: 30, breakMinutes: 6, pauses: 2 },
            }),
            makeDiscipline('d2', 'Física', {
              timerPreset: { focusMinutes: 50, breakMinutes: 10, pauses: 3 },
            }),
          ],
          scheduleEntries: [
            makeScheduleEntry('e2', {
              disciplineId: 'd1',
              subtopicId: 's1',
              dayOfWeek: 1,
              startMinutes: 8 * 60,
              endMinutes: 8 * 60 + 45,
            }),
            makeScheduleEntry('e1', {
              disciplineId: 'd2',
              dayOfWeek: 1,
              startMinutes: 7 * 60,
              endMinutes: 7 * 60 + 30,
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    await user.click(screen.getByRole('tab', { name: 'Dia da grade' }));
    expect(screen.getByLabelText('Dia da semana')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Dia da semana'), '1');
    expect(
      screen.getByText('2 blocos de foco · 1 pausa automática'),
    ).toBeInTheDocument();
    const blockList = screen.getByLabelText('Blocos do dia selecionado');
    const items = within(blockList).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Bloco 1: Física');
    expect(items[0]).toHaveTextContent('0h 30min');
    expect(items[1]).toHaveTextContent('Bloco 2: Matemática — Álgebra');
    expect(items[1]).toHaveTextContent('0h 45min');

    await user.clear(screen.getByLabelText('Intervalo (minutos)'));
    await user.type(screen.getByLabelText('Intervalo (minutos)'), '0');
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(
      screen.getByText('Informe uma duração de intervalo inteira de pelo menos 1 minuto.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sessão em andamento')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Dia da semana'), '0');
    expect(screen.getByText('Sem horários em Domingo')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nenhum horário na grade para Domingo. Cadastre horários no Planejamento.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar sessão' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Ir para o planejamento' }));
    expect(screen.getByTestId('test-view')).toHaveTextContent('planejamento');
  });

  it('inicia Dia da grade com blocos da grade, pausas automáticas e sem alterar presets', () => {
    seedState(
      makeState([
        makeCronogramaFaculdade({
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              timerPreset: { focusMinutes: 30, breakMinutes: 6, pauses: 2 },
            }),
            makeDiscipline('d2', 'Física', {
              timerPreset: { focusMinutes: 50, breakMinutes: 10, pauses: 3 },
            }),
          ],
          scheduleEntries: [
            makeScheduleEntry('e1', {
              disciplineId: 'd1',
              dayOfWeek: 1,
              startMinutes: 8 * 60,
              endMinutes: 8 * 60 + 2,
            }),
            makeScheduleEntry('e2', {
              disciplineId: 'd2',
              dayOfWeek: 1,
              startMinutes: 8 * 60 + 10,
              endMinutes: 8 * 60 + 13,
            }),
          ],
        }),
      ]),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('tab', { name: 'Dia da grade' }));
    fireEvent.change(screen.getByLabelText('Dia da semana'), {
      target: { value: '1' },
    });
    const blockList = screen.getByLabelText('Blocos do dia selecionado');
    const items = within(blockList).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Bloco 1: Matemática');
    expect(items[0]).toHaveTextContent('0h 02min');
    expect(items[1]).toHaveTextContent('Bloco 2: Física');
    expect(items[1]).toHaveTextContent('0h 03min');

    fireEvent.change(screen.getByLabelText('Intervalo (minutos)'), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));

    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
    expect(screen.getByText('Cronograma: Faculdade')).toBeInTheDocument();
    expect(screen.getByText('Bloco 1 de 2')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:02:00');

    const started = loadState().state;
    expect(started.activeSession).toMatchObject({
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      breakSeconds: 60,
      preset: { focusMinutes: 2, breakMinutes: 1, pauses: 1 },
    });
    expect(started.activeSession!.blocks).toHaveLength(2);
    expect(started.activeSession!.blocks[0]).toMatchObject({
      disciplineId: 'd1',
      focusSeconds: 120,
    });
    expect(started.activeSession!.blocks[1]).toMatchObject({
      disciplineId: 'd2',
      focusSeconds: 180,
    });
    expect(started.cronogramas[0].disciplines[0].timerPreset).toEqual({
      focusMinutes: 30,
      breakMinutes: 6,
      pauses: 2,
    });
    expect(started.cronogramas[0].disciplines[1].timerPreset).toEqual({
      focusMinutes: 50,
      breakMinutes: 10,
      pauses: 3,
    });

    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar intervalo' })).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar intervalo' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Aguardando')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar foco' })).toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:03:00');

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar foco' }));
    act(() => {
      vi.advanceTimersByTime(180_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(screen.getByText('Preparar sessão')).toBeInTheDocument();

    const finalState = loadState().state;
    expect(finalState.activeSession).toBeNull();
    const records = finalState.cronogramas[0].sessions;
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      disciplineId: 'd1',
      blockIndex: 0,
      focusSeconds: 120,
      status: 'concluida',
      localDate: '2026-12-22',
    });
    expect(records[1]).toMatchObject({
      disciplineId: 'd2',
      blockIndex: 1,
      focusSeconds: 180,
      status: 'concluida',
      localDate: '2026-12-22',
    });
    expect(records[0].sessionId).toBe(records[1].sessionId);
    expect(finalState.cronogramas[0].disciplines[0].timerPreset).toEqual({
      focusMinutes: 30,
      breakMinutes: 6,
      pauses: 2,
    });
    expect(finalState.cronogramas[0].disciplines[1].timerPreset).toEqual({
      focusMinutes: 50,
      breakMinutes: 10,
      pauses: 3,
    });
  });

  it('no modo Automático executa Dia da grade sem espera, toca o alarme em cada término e preserva presets', () => {
    const { calls } = installAlarmAudioMock();
    seedState(
      makeState(
        [
          makeCronogramaFaculdade({
            disciplines: [
              makeDiscipline('d1', 'Matemática', {
                timerPreset: { focusMinutes: 30, breakMinutes: 6, pauses: 2 },
              }),
              makeDiscipline('d2', 'Física', {
                timerPreset: { focusMinutes: 50, breakMinutes: 10, pauses: 3 },
              }),
            ],
            scheduleEntries: [
              makeScheduleEntry('e1', {
                disciplineId: 'd1',
                dayOfWeek: 1,
                startMinutes: 8 * 60,
                endMinutes: 8 * 60 + 1,
              }),
              makeScheduleEntry('e2', {
                disciplineId: 'd2',
                dayOfWeek: 1,
                startMinutes: 8 * 60 + 10,
                endMinutes: 8 * 60 + 12,
              }),
            ],
          }),
        ],
        null,
        'automatic',
      ),
    );
    renderScreen();

    fireEvent.click(screen.getByRole('tab', { name: 'Dia da grade' }));
    fireEvent.change(screen.getByLabelText('Dia da semana'), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText('Intervalo (minutos)'), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByRole('radio', { name: 'Automático' })).toBeChecked();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.getByText('Intervalo')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:01:00');
    expect(calls).toHaveLength(2);
    expect(loadState().state.activeSession).toMatchObject({
      phase: 'intervalo',
      pendingPhase: null,
      blockIndex: 0,
      phaseStartedAt: START + 60_000,
    });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Aguardando')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar foco' })).not.toBeInTheDocument();
    expect(screen.getByText('Foco')).toBeInTheDocument();
    expect(screen.getByText('Bloco 2 de 2')).toBeInTheDocument();
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:02:00');
    expect(calls).toHaveLength(3);

    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.getByText('Sessão concluída')).toBeInTheDocument();
    expect(calls).toHaveLength(4);

    const finalState = loadState().state;
    expect(finalState.activeSession).toBeNull();
    const records = finalState.cronogramas[0].sessions;
    expect(records.map((record) => record.blockIndex)).toEqual([0, 1]);
    expect(records.map((record) => record.focusSeconds)).toEqual([60, 120]);
    expect(records.every((record) => record.status === 'concluida')).toBe(true);
    expect(finalState.cronogramas[0].disciplines[0].timerPreset).toEqual({
      focusMinutes: 30,
      breakMinutes: 6,
      pauses: 2,
    });
    expect(finalState.cronogramas[0].disciplines[1].timerPreset).toEqual({
      focusMinutes: 50,
      breakMinutes: 10,
      pauses: 3,
    });
  });

  it('isola disciplinas, subtópicos e presets entre cronogramas ao preparar e encerrar no contexto', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [
            makeDiscipline('d1', 'Matemática', {
              subtopicsEnabled: true,
              subtopics: [makeSubtopic('s1', 'Álgebra')],
              timerPreset: { focusMinutes: 30, breakMinutes: 6, pauses: 2 },
            }),
          ],
        }),
        makeCronograma('c2', 'Concurso', {
          disciplines: [
            makeDiscipline('d2', 'Matemática', {
              subtopicsEnabled: true,
              subtopics: [makeSubtopic('s2', 'Geometria')],
              timerPreset: { focusMinutes: 45, breakMinutes: 9, pauses: 3 },
            }),
          ],
        }),
      ]),
    );
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    await user.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );

    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(30);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(6);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(2);
    const faculdadeSubtopic = screen.getByLabelText('Subtópico de Matemática');
    expect(
      within(faculdadeSubtopic).getByRole('option', { name: 'Álgebra' }),
    ).toBeInTheDocument();
    expect(
      within(faculdadeSubtopic).queryByRole('option', { name: 'Geometria' }),
    ).not.toBeInTheDocument();
    await user.selectOptions(faculdadeSubtopic, 's1');

    // Prepara, inicia, pausa, retoma e encerra no cronograma selecionado.
    await user.clear(screen.getByLabelText('Foco (minutos)'));
    await user.type(screen.getByLabelText('Foco (minutos)'), '1');
    await user.clear(screen.getByLabelText('Intervalo (minutos)'));
    await user.type(screen.getByLabelText('Intervalo (minutos)'), '1');
    await user.clear(screen.getByLabelText('Quantidade de pausas'));
    await user.type(screen.getByLabelText('Quantidade de pausas'), '0');
    await user.click(screen.getByRole('button', { name: 'Iniciar sessão' }));
    expect(screen.getByText('Sessão em andamento')).toBeInTheDocument();
    expect(screen.getAllByText('Cronograma: Faculdade').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Matemática').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Álgebra').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Pausa de emergência' }));
    expect(screen.getByText('Timer congelado')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retomar' }));
    expect(screen.getByRole('button', { name: 'Pausa de emergência' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    expect(screen.getByText('Sessão encerrada como interrompida')).toBeInTheDocument();

    const stored = loadState().state;
    const updatedFaculdade = stored.cronogramas.find((item) => item.id === 'c1')!;
    const concurso = stored.cronogramas.find((item) => item.id === 'c2')!;
    expect(updatedFaculdade.disciplines[0].timerPreset).toEqual({
      focusMinutes: 1,
      breakMinutes: 1,
      pauses: 0,
    });
    expect(updatedFaculdade.sessions).toHaveLength(1);
    expect(updatedFaculdade.sessions[0]).toMatchObject({
      cronogramaId: 'c1',
      cronogramaName: 'Faculdade',
      disciplineId: 'd1',
      subtopicId: 's1',
      status: 'interrompida',
    });
    expect(concurso.disciplines[0].timerPreset).toEqual({
      focusMinutes: 45,
      breakMinutes: 9,
      pauses: 3,
    });
    expect(concurso.sessions).toHaveLength(0);

    // No outro cronograma, a disciplina de mesmo nome carrega o próprio preset e subtópico.
    await user.click(screen.getByRole('button', { name: 'Painel' }));
    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Concurso' }),
    );
    await user.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Concurso',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Matemática' }));
    expect(screen.getByLabelText('Foco (minutos)')).toHaveValue(45);
    expect(screen.getByLabelText('Intervalo (minutos)')).toHaveValue(9);
    expect(screen.getByLabelText('Quantidade de pausas')).toHaveValue(3);
    const concursoSubtopic = screen.getByLabelText('Subtópico de Matemática');
    expect(
      within(concursoSubtopic).getByRole('option', { name: 'Geometria' }),
    ).toBeInTheDocument();
    expect(
      within(concursoSubtopic).queryByRole('option', { name: 'Álgebra' }),
    ).not.toBeInTheDocument();
  });

  it('orienta ir ao Planejamento quando não há disciplinas no cronograma', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    seedState(makeState([makeCronogramaFaculdade()]));
    renderScreen();

    expect(screen.getByText('Nenhuma disciplina para estudar')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ir para o planejamento' }));
    expect(screen.getByTestId('test-view')).toHaveTextContent('planejamento');
  });

  it('sem cronograma selecionado exibe estado vazio orientando o Painel', () => {
    vi.useRealTimers();
    seedState(makeState([makeCronogramaFaculdade()]));
    render(
      <AppStoreProvider>
        <EstudarScreen />
      </AppStoreProvider>,
    );

    expect(screen.getByText('Nenhum cronograma selecionado')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Selecione ou crie um cronograma no Painel para preparar uma sessão de estudo.',
      ),
    ).toBeInTheDocument();
  });
});
