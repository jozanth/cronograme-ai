import { useEffect, useRef, useState, type FormEvent } from 'react';
import { playAlarm, stopAlarm, unlockAlarm } from '../alarm';
import {
  ArrowPathIcon,
  BellIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  StopIcon,
} from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  CheckboxInput,
  EmptyState,
  ProgressBar,
  SelectInput,
  Tabs,
  TextInput,
  cn,
} from '../components/ui';
import { disciplineHasSubtopics } from '../domain/planning';
import {
  buildGradeDayBlocks,
  buildManualBlocks,
  gradeDayPauses,
  validateGradeBreakMinutes,
  type ManualOrganization,
  type ManualSelection,
} from '../domain/sessionPlan';
import {
  advanceSession,
  calculateFocusSeconds,
  createSessionSnapshot,
  currentDisplayBlock,
  currentPhase,
  currentPhaseSeconds,
  finishSessionManually,
  focusBlockProgress,
  freezeSession,
  getPendingPhase,
  getPhaseProgress,
  getRemainingSeconds,
  isWaitingForNextBlock,
  resumeSession,
  startPendingPhase,
} from '../domain/timer';
import {
  DAY_OF_WEEK_LABELS,
  dayOfWeekLabel,
  formatCountdown,
  formatDuration,
} from '../domain/time';
import {
  DEFAULT_TIMER_PRESET,
  type BlockTransitionMode,
  type Cronograma,
  type SessionSnapshot,
  type SessionStatus,
  type TimerPreset,
} from '../domain/types';
import { validateTimerPreset } from '../domain/validation';
import { useAppStore } from '../state/store';

interface FormErrors {
  focusMinutes?: string;
  breakMinutes?: string;
  pauses?: string;
  gradeBreakMinutes?: string;
}

interface LastResult {
  status: SessionStatus;
  focusSeconds: number;
}

const EMPTY_ERRORS: FormErrors = {};

const MODE_TABS = [
  { id: 'manual', label: 'Manual' },
  { id: 'grade', label: 'Dia da grade' },
];

const DAY_OPTIONS = DAY_OF_WEEK_LABELS.map((label, value) => ({
  value: String(value),
  label,
}));

const ALARM_UNAVAILABLE_START =
  'O alarme sonoro não está disponível neste navegador. As mudanças de fase serão indicadas na tela.';
const ALARM_UNAVAILABLE_TRANSITION =
  'O alarme sonoro não pôde ser tocado. A mudança de fase foi indicada na tela.';
const ALARM_UNAVAILABLE_FINISH =
  'O alarme sonoro não pôde ser tocado. A conclusão da sessão foi indicada na tela.';
const WAITING_INTERVAL_NOTICE =
  'Foco concluído. Aguardando você iniciar o intervalo.';
const WAITING_FOCUS_NOTICE =
  'Intervalo concluído. Aguardando você iniciar o foco.';

export function EstudarScreen() {
  const { selectedCronograma } = useAppStore();

  if (!selectedCronograma) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<ClockIcon className="size-6" />}
          title="Nenhum cronograma selecionado"
          description="Selecione ou crie um cronograma no Painel para preparar uma sessão de estudo."
        />
      </Card>
    );
  }

  return <EstudarContent key={selectedCronograma.id} cronograma={selectedCronograma} />;
}

function EstudarContent({ cronograma }: { cronograma: Cronograma }) {
  const { state, dispatch, navigate } = useAppStore();
  const activeSession = state.activeSession;
  const transitionMode = state.blockTransitionMode;

  const [mode, setMode] = useState<'manual' | 'grade'>('manual');

  // Modo manual
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [subtopicByDiscipline, setSubtopicByDiscipline] = useState<Record<string, string>>({});
  const [organization, setOrganization] = useState<ManualOrganization>('alternar');
  const [focusMinutes, setFocusMinutes] = useState(String(DEFAULT_TIMER_PRESET.focusMinutes));
  const [breakMinutes, setBreakMinutes] = useState(String(DEFAULT_TIMER_PRESET.breakMinutes));
  const [pauses, setPauses] = useState(String(DEFAULT_TIMER_PRESET.pauses));

  // Modo Dia da grade
  const [gradeDay, setGradeDay] = useState(() => String(new Date().getDay()));
  const [gradeBreakMinutes, setGradeBreakMinutes] = useState(
    String(DEFAULT_TIMER_PRESET.breakMinutes),
  );

  const [errors, setErrors] = useState<FormErrors>(EMPTY_ERRORS);
  const [formError, setFormError] = useState<string | null>(null);

  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);
  const [alarmNotice, setAlarmNotice] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<LastResult | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const finishedRef = useRef<string | null>(null);
  const transitionKeyRef = useRef<string | null>(null);

  const triggerAlarm = (fallback: string) => {
    const sounded = playAlarm(() => setAlarmNotice(fallback));
    if (!sounded) setAlarmNotice(fallback);
  };

  const announceBlockTransition = (snapshot: SessionSnapshot, fallback: string) => {
    const pending = getPendingPhase(snapshot);
    const key =
      pending !== null
        ? `${snapshot.id}:${snapshot.blockIndex}:${pending}:${snapshot.phaseStartedAt}`
        : `${snapshot.id}:auto:${snapshot.phase}:${snapshot.blockIndex}:${snapshot.phaseStartedAt}`;
    if (transitionKeyRef.current === key) return;
    transitionKeyRef.current = key;
    triggerAlarm(fallback);
    if (pending !== null) {
      setPhaseNotice(
        pending === 'intervalo' ? WAITING_INTERVAL_NOTICE : WAITING_FOCUS_NOTICE,
      );
    } else {
      setPhaseNotice(null);
    }
  };

  const handleTransitionModeChange = (mode: BlockTransitionMode) => {
    dispatch({ type: 'preferences/block-transition-mode', mode });
  };

  // Motor do timer: recalcula o estado a partir de timestamps a cada 250 ms.
  // Na espera pelo próximo bloco a contagem fica parada até a ação do usuário,
  // inclusive se a preferência for trocada para Automático durante a espera.
  useEffect(() => {
    if (!activeSession || activeSession.frozenAt !== null) return;
    if (isWaitingForNextBlock(activeSession)) return;

    const tick = () => {
      const currentTime = Date.now();
      setNow(currentTime);
      const advanced = advanceSession(
        activeSession,
        currentTime,
        transitionMode,
      );

      if (advanced.completed) {
        if (finishedRef.current === activeSession.id) return;
        finishedRef.current = activeSession.id;
        if (advanced.transitions > 0) {
          triggerAlarm(ALARM_UNAVAILABLE_FINISH);
        }
        setLastResult({
          status: 'concluida',
          focusSeconds: advanced.snapshot.focusSeconds,
        });
        setPhaseNotice(null);
        dispatch({
          type: 'session/advance',
          snapshot: advanced.snapshot,
          records: advanced.completedRecords,
          completed: true,
        });
        return;
      }

      if (advanced.transitions > 0) {
        announceBlockTransition(advanced.snapshot, ALARM_UNAVAILABLE_TRANSITION);
        dispatch({
          type: 'session/advance',
          snapshot: advanced.snapshot,
          records: advanced.completedRecords,
          completed: false,
        });
      }
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [activeSession, dispatch, transitionMode]);

  const startSession = (
    blocks: Parameters<typeof createSessionSnapshot>[0]['blocks'],
    preset: TimerPreset,
    breakSeconds: number,
    updatePresets: boolean,
  ) => {
    const unlocked = unlockAlarm();
    const startedAt = Date.now();
    const snapshot = createSessionSnapshot({
      cronograma,
      blocks,
      preset,
      breakSeconds,
      now: startedAt,
    });
    finishedRef.current = null;
    transitionKeyRef.current = null;
    setNow(startedAt);
    setLastResult(null);
    setPhaseNotice(null);
    setAlarmNotice(unlocked ? null : ALARM_UNAVAILABLE_START);
    dispatch({
      type: 'session/start',
      snapshot,
      preset,
      now: startedAt,
      updatePresets,
    });
  };

  const handleStartNext = () => {
    if (!activeSession || !isWaitingForNextBlock(activeSession)) return;
    const currentTime = Date.now();
    const started = startPendingPhase(activeSession, currentTime);
    if (started === activeSession) return;
    stopAlarm();
    setNow(currentTime);
    setPhaseNotice(null);
    dispatch({ type: 'session/start-next', snapshot: started });
  };

  const toggleDiscipline = (id: string, checked: boolean) => {
    const next = checked
      ? selectedIds.includes(id)
        ? selectedIds
        : [...selectedIds, id]
      : selectedIds.filter((item) => item !== id);

    if ((next[0] ?? null) !== (selectedIds[0] ?? null)) {
      const first = next[0]
        ? cronograma.disciplines.find((item) => item.id === next[0])
        : undefined;
      const preset = first?.timerPreset ?? DEFAULT_TIMER_PRESET;
      setFocusMinutes(String(preset.focusMinutes));
      setBreakMinutes(String(preset.breakMinutes));
      setPauses(String(preset.pauses));
      setErrors((previous) => ({
        ...previous,
        focusMinutes: undefined,
        breakMinutes: undefined,
        pauses: undefined,
      }));
    }

    setSelectedIds(next);
    if (!checked) {
      setSubtopicByDiscipline((previous) => {
        if (!(id in previous)) return previous;
        const copy = { ...previous };
        delete copy[id];
        return copy;
      });
    }
    setFormError(null);
  };

  const moveDiscipline = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    [next[index], next[target]] = [next[target], next[index]];
    setSelectedIds(next);
    setFormError(null);
  };

  const manualSelections: ManualSelection[] = selectedIds.map((id) => {
    const subtopicId = subtopicByDiscipline[id];
    return subtopicId ? { disciplineId: id, subtopicId } : { disciplineId: id };
  });

  const manualTimerValidation = validateTimerPreset({
    focusMinutes,
    breakMinutes,
    pauses,
  });
  const manualPlan =
    manualTimerValidation.valid && manualTimerValidation.preset && selectedIds.length > 0
      ? buildManualBlocks(cronograma, {
          selections: manualSelections,
          organization,
          pauses: manualTimerValidation.preset.pauses,
          focusMinutes: manualTimerValidation.preset.focusMinutes,
        })
      : null;

  const gradeBlocksResult = buildGradeDayBlocks(cronograma, Number(gradeDay));
  const gradeBlocks = gradeBlocksResult.ok ? gradeBlocksResult.value : null;
  const gradeError = gradeBlocksResult.ok ? null : gradeBlocksResult.error;
  const gradePauses = gradeBlocks ? gradeDayPauses(gradeBlocks.length) : 0;

  const handleStartManual = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const presetValidation = validateTimerPreset({
      focusMinutes,
      breakMinutes,
      pauses,
    });
    const nextErrors: FormErrors = { ...presetValidation.errors };
    if (selectedIds.length === 0) {
      setErrors(nextErrors);
      setFormError('Selecione ao menos uma disciplina para estudar.');
      return;
    }
    if (!presetValidation.valid || !presetValidation.preset) {
      setErrors(nextErrors);
      return;
    }
    const result = buildManualBlocks(cronograma, {
      selections: manualSelections,
      organization,
      pauses: presetValidation.preset.pauses,
      focusMinutes: presetValidation.preset.focusMinutes,
    });
    if (!result.ok) {
      setErrors(nextErrors);
      setFormError(result.error);
      return;
    }
    setErrors(EMPTY_ERRORS);
    startSession(
      result.value,
      presetValidation.preset,
      presetValidation.preset.breakMinutes * 60,
      true,
    );
  };

  const handleStartGrade = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const blocksResult = buildGradeDayBlocks(cronograma, Number(gradeDay));
    if (!blocksResult.ok) {
      setFormError(blocksResult.error);
      return;
    }
    const breakValidation = validateGradeBreakMinutes(gradeBreakMinutes);
    if (!breakValidation.valid || breakValidation.breakMinutes === null) {
      setErrors({
        ...errors,
        gradeBreakMinutes:
          breakValidation.error ??
          'Informe uma duração de intervalo inteira de pelo menos 1 minuto.',
      });
      return;
    }
    setErrors(EMPTY_ERRORS);
    const pausesCount = gradeDayPauses(blocksResult.value.length);
    const referencePreset: TimerPreset = {
      focusMinutes: Math.max(1, Math.round(blocksResult.value[0].focusSeconds / 60)),
      breakMinutes: breakValidation.breakMinutes,
      pauses: pausesCount,
    };
    startSession(
      blocksResult.value,
      referencePreset,
      breakValidation.breakMinutes * 60,
      false,
    );
  };

  const handleEmergencyToggle = () => {
    if (!activeSession) return;
    if (isWaitingForNextBlock(activeSession)) return;
    const currentTime = Date.now();
    setNow(currentTime);

    if (activeSession.frozenAt === null) {
      const frozen = freezeSession(
        activeSession,
        currentTime,
        transitionMode,
      );
      if (frozen.completed) {
        if (finishedRef.current === activeSession.id) return;
        finishedRef.current = activeSession.id;
        if (frozen.transitions > 0) {
          triggerAlarm(ALARM_UNAVAILABLE_FINISH);
        }
        setLastResult({
          status: 'concluida',
          focusSeconds: frozen.snapshot.focusSeconds,
        });
        setPhaseNotice(null);
        dispatch({
          type: 'session/finish',
          records: frozen.completedRecords,
          sessionId: activeSession.id,
        });
        return;
      }
      if (isWaitingForNextBlock(frozen.snapshot)) {
        announceBlockTransition(frozen.snapshot, ALARM_UNAVAILABLE_TRANSITION);
        dispatch({
          type: 'session/advance',
          snapshot: frozen.snapshot,
          records: frozen.completedRecords,
          completed: false,
        });
        return;
      }
      if (frozen.transitions > 0) {
        announceBlockTransition(frozen.snapshot, ALARM_UNAVAILABLE_TRANSITION);
      }
      dispatch({
        type: 'session/advance',
        snapshot: frozen.snapshot,
        records: frozen.completedRecords,
        completed: false,
      });
      setPhaseNotice('Timer congelado pela pausa de emergência.');
      return;
    }

    const resumed = resumeSession(activeSession, currentTime);
    dispatch({ type: 'session/update', snapshot: resumed });
    setPhaseNotice('Timer retomado do ponto em que parou.');
  };

  const handleFinish = () => {
    if (!activeSession) return;
    if (finishedRef.current === activeSession.id) return;
    finishedRef.current = activeSession.id;
    stopAlarm();
    const currentTime = Date.now();
    setNow(currentTime);
    const result = finishSessionManually(
      activeSession,
      currentTime,
      transitionMode,
    );
    dispatch({
      type: 'session/finish',
      records: result.records,
      sessionId: activeSession.id,
    });
    setLastResult({
      status: result.completed ? 'concluida' : 'interrompida',
      focusSeconds: result.focusSeconds,
    });
    setPhaseNotice(null);
    setAlarmNotice(null);
  };

  const frozen = activeSession !== null && activeSession.frozenAt !== null;

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-5">
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Transição entre blocos
          </legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input
                type="radio"
                name="block-transition-mode"
                value="manual"
                checked={transitionMode === 'manual'}
                onChange={() => handleTransitionModeChange('manual')}
                className="size-4 accent-brand-500"
              />
              Manual
            </label>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input
                type="radio"
                name="block-transition-mode"
                value="automatic"
                checked={transitionMode === 'automatic'}
                onChange={() => handleTransitionModeChange('automatic')}
                className="size-4 accent-brand-500"
              />
              Automático
            </label>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Preferência global para todos os cronogramas, salva neste navegador. No modo
            Manual, o alarme toca e a sessão aguarda você iniciar o próximo bloco; no modo
            Automático, o próximo bloco começa sozinho ao término do bloco. Uma espera já
            aberta permanece até você iniciar o bloco pendente.
          </p>
        </fieldset>
      </Card>

      {!activeSession && lastResult ? (
        <Alert
          tone={lastResult.status === 'concluida' ? 'success' : 'info'}
          title={
            lastResult.status === 'concluida'
              ? 'Sessão concluída'
              : 'Sessão encerrada como interrompida'
          }
        >
          Foco líquido registrado: <strong>{formatDuration(lastResult.focusSeconds)}</strong>.
        </Alert>
      ) : null}

      {alarmNotice ? <Alert tone="warning">{alarmNotice}</Alert> : null}

      {activeSession ? (
        <ActiveSessionView
          now={now}
          frozen={frozen}
          phaseNotice={phaseNotice}
          onEmergencyToggle={handleEmergencyToggle}
          onStartNext={handleStartNext}
          onFinish={handleFinish}
        />
      ) : cronograma.disciplines.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<BellIcon className="size-6" />}
            title="Nenhuma disciplina para estudar"
            description="Cadastre ao menos uma disciplina no Planejamento deste cronograma para preparar uma sessão de estudo com timer e alarme."
            action={
              <Button onClick={() => navigate('planejamento')}>
                Ir para o planejamento
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <Tabs
            tabs={MODE_TABS}
            active={mode}
            onChange={(id) => {
              setMode(id as 'manual' | 'grade');
              setFormError(null);
              setErrors(EMPTY_ERRORS);
            }}
            ariaLabel="Modo de preparação da sessão"
          />
          <div
            role="tabpanel"
            id={`panel-${mode}`}
            aria-labelledby={`tab-${mode}`}
            className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
          >
            <Card>
              <CardHeader title="Preparar sessão" />
              <form
                onSubmit={mode === 'manual' ? handleStartManual : handleStartGrade}
                className="space-y-5 p-5"
                noValidate
              >
                {mode === 'manual' ? (
                  <>
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Disciplinas
                      </legend>
                      <div className="grid gap-1 sm:grid-cols-2">
                        {cronograma.disciplines.map((discipline) => (
                          <CheckboxInput
                            key={discipline.id}
                            label={discipline.name}
                            checked={selectedIds.includes(discipline.id)}
                            onChange={(event) =>
                              toggleDiscipline(discipline.id, event.target.checked)
                            }
                          />
                        ))}
                      </div>

                      {selectedIds.length > 0 ? (
                        <div className="space-y-2">
                          <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Ordem dos blocos
                          </p>
                          <ol className="space-y-2">
                            {selectedIds.map((id, index) => {
                              const discipline = cronograma.disciplines.find(
                                (item) => item.id === id,
                              );
                              if (!discipline) return null;
                              return (
                                <li
                                  key={id}
                                  className="space-y-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                                      {index + 1}º
                                    </span>
                                    <span className="flex-1 text-sm font-medium text-gray-900 dark:text-gray-100">
                                      {discipline.name}
                                    </span>
                                    <Button
                                      variant="secondary"
                                      className="px-2.5 py-1.5 text-xs"
                                      aria-label={`Mover ${discipline.name} para cima`}
                                      disabled={index === 0}
                                      onClick={() => moveDiscipline(index, -1)}
                                    >
                                      Subir
                                    </Button>
                                    <Button
                                      variant="secondary"
                                      className="px-2.5 py-1.5 text-xs"
                                      aria-label={`Mover ${discipline.name} para baixo`}
                                      disabled={index === selectedIds.length - 1}
                                      onClick={() => moveDiscipline(index, 1)}
                                    >
                                      Descer
                                    </Button>
                                  </div>
                                  {disciplineHasSubtopics(discipline) ? (
                                    <SelectInput
                                      label={`Subtópico de ${discipline.name}`}
                                      id={`study-subtopic-${discipline.id}`}
                                      value={subtopicByDiscipline[discipline.id] ?? ''}
                                      onChange={(event) =>
                                        setSubtopicByDiscipline((previous) => ({
                                          ...previous,
                                          [discipline.id]: event.target.value,
                                        }))
                                      }
                                      options={[
                                        { value: '', label: 'Sem subtópico' },
                                        ...discipline.subtopics.map((subtopic) => ({
                                          value: subtopic.id,
                                          label: subtopic.name,
                                        })),
                                      ]}
                                      hint="Opcional"
                                    />
                                  ) : null}
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      ) : null}
                    </fieldset>

                    {selectedIds.length >= 2 ? (
                      <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          Organização dos blocos
                        </legend>
                        <div className="flex flex-wrap gap-4">
                          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                            <input
                              type="radio"
                              name="manual-organization"
                              value="alternar"
                              checked={organization === 'alternar'}
                              onChange={() => setOrganization('alternar')}
                              className="size-4 accent-brand-500"
                            />
                            Alternar entre disciplinas
                          </label>
                          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                            <input
                              type="radio"
                              name="manual-organization"
                              value="uma-por-vez"
                              checked={organization === 'uma-por-vez'}
                              onChange={() => setOrganization('uma-por-vez')}
                              className="size-4 accent-brand-500"
                            />
                            Uma disciplina por vez
                          </label>
                        </div>
                      </fieldset>
                    ) : null}

                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Configuração do timer
                      </legend>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <TextInput
                          label="Foco (minutos)"
                          id="timer-focus"
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          value={focusMinutes}
                          onChange={(event) => {
                            setFocusMinutes(event.target.value);
                            setErrors((previous) => ({
                              ...previous,
                              focusMinutes: undefined,
                            }));
                            setFormError(null);
                          }}
                          error={errors.focusMinutes}
                        />
                        <TextInput
                          label="Intervalo (minutos)"
                          id="timer-break"
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          value={breakMinutes}
                          onChange={(event) => {
                            setBreakMinutes(event.target.value);
                            setErrors((previous) => ({
                              ...previous,
                              breakMinutes: undefined,
                            }));
                            setFormError(null);
                          }}
                          error={errors.breakMinutes}
                        />
                        <TextInput
                          label="Quantidade de pausas"
                          id="timer-pauses"
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={pauses}
                          onChange={(event) => {
                            setPauses(event.target.value);
                            setErrors((previous) => ({
                              ...previous,
                              pauses: undefined,
                            }));
                            setFormError(null);
                          }}
                          error={errors.pauses}
                        />
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Com N pausas, a sessão executa N intervalos e N + 1 blocos de foco,
                        começando pelo foco. O preset usado fica salvo para as disciplinas
                        participantes.
                      </p>
                    </fieldset>

                    {manualPlan?.ok ? (
                      <div
                        aria-label="Prévia dos blocos"
                        className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 text-sm dark:border-gray-800 dark:bg-white/[0.02]"
                      >
                        <p className="font-medium text-gray-900 dark:text-gray-100">
                          Prévia dos blocos ({manualPlan.value.length}{' '}
                          {manualPlan.value.length === 1 ? 'bloco de foco' : 'blocos de foco'}
                          {manualTimerValidation.preset
                            ? ` · ${manualTimerValidation.preset.pauses} ${
                                manualTimerValidation.preset.pauses === 1
                                  ? 'intervalo'
                                  : 'intervalos'
                              }`
                            : ''}
                          )
                        </p>
                        <ol className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-300">
                          {manualPlan.value.map((block, index) => (
                            <li key={index}>
                              Bloco {index + 1}: {block.disciplineName}
                              {block.subtopicName ? ` — ${block.subtopicName}` : ''} ·{' '}
                              {formatDuration(block.focusSeconds)}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="space-y-4">
                    <SelectInput
                      label="Dia da semana"
                      id="study-grade-day"
                      value={gradeDay}
                      onChange={(event) => {
                        setGradeDay(event.target.value);
                        setErrors((previous) => ({
                          ...previous,
                          gradeBreakMinutes: undefined,
                        }));
                        setFormError(null);
                      }}
                      options={DAY_OPTIONS}
                    />

                    {gradeBlocks ? (
                      <>
                        <div
                          aria-label="Blocos do dia selecionado"
                          className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 text-sm dark:border-gray-800 dark:bg-white/[0.02]"
                        >
                          <p className="font-medium text-gray-900 dark:text-gray-100">
                            {gradeBlocks.length}{' '}
                            {gradeBlocks.length === 1 ? 'bloco de foco' : 'blocos de foco'} ·{' '}
                            {gradePauses}{' '}
                            {gradePauses === 1 ? 'pausa automática' : 'pausas automáticas'}
                          </p>
                          <ol className="mt-2 space-y-1.5 text-xs text-gray-600 dark:text-gray-300">
                            {gradeBlocks.map((block, index) => (
                              <li
                                key={index}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
                              >
                                <span>
                                  Bloco {index + 1}: {block.disciplineName}
                                  {block.subtopicName ? ` — ${block.subtopicName}` : ''}
                                </span>
                                <span className="font-medium tabular-nums text-gray-900 dark:text-gray-100">
                                  {formatDuration(block.focusSeconds)}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>

                        <TextInput
                          label="Intervalo (minutos)"
                          id="study-grade-break"
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          value={gradeBreakMinutes}
                          onChange={(event) => {
                            setGradeBreakMinutes(event.target.value);
                            setErrors((previous) => ({
                              ...previous,
                              gradeBreakMinutes: undefined,
                            }));
                            setFormError(null);
                          }}
                          error={errors.gradeBreakMinutes}
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          As pausas são automáticas: uma entre cada bloco. A duração de cada
                          foco vem dos horários da grade e os presets das disciplinas não são
                          alterados.
                        </p>
                      </>
                    ) : (
                      <EmptyState
                        icon={<ClockIcon className="size-6" />}
                        title={`Sem horários em ${dayOfWeekLabel(Number(gradeDay))}`}
                        description={
                          gradeError ??
                          'Cadastre horários na grade semanal do Planejamento para estudar por dia da grade.'
                        }
                        action={
                          <Button
                            variant="secondary"
                            onClick={() => navigate('planejamento')}
                          >
                            Ir para o planejamento
                          </Button>
                        }
                      />
                    )}
                  </div>
                )}

                {formError ? <Alert tone="error">{formError}</Alert> : null}

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="submit"
                    disabled={mode === 'grade' && gradeBlocks === null}
                  >
                    <PlayIcon className="size-4" />
                    Iniciar sessão
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="h-fit">
              <CardHeader title="Como funciona" />
              <div className="space-y-3 p-5 text-sm text-gray-600 dark:text-gray-300">
                {mode === 'manual' ? (
                  <>
                    <p>
                      Selecione uma ou mais disciplinas do cronograma e ajuste a ordem dos
                      blocos. Para disciplinas com subtópicos, escolha um subtópico ou deixe
                      apenas a disciplina.
                    </p>
                    <p>
                      Com N pausas são executados N intervalos e N + 1 blocos de foco. Na
                      organização &ldquo;Alternar entre disciplinas&rdquo; os blocos seguem em
                      rodízio; em &ldquo;Uma disciplina por vez&rdquo; ficam em grupos
                      contíguos.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Escolha um dia da semana para carregar as entradas da grade como blocos
                      de foco, ordenadas pelo horário de início e com duração igual ao
                      horário de fim menos o de início.
                    </p>
                    <p>
                      A quantidade de pausas é automática: uma entre cada dois blocos. Cada
                      bloco mantém a disciplina e o subtópico da entrada da grade.
                    </p>
                  </>
                )}
                <p>
                  O alarme toca ao final de cada bloco (foco ou intervalo, inclusive no
                  último foco).{' '}
                  {transitionMode === 'manual'
                    ? 'No modo Manual, após cada bloco, exceto o último foco, a contagem fica aguardando você tocar em “Iniciar intervalo” ou “Iniciar foco” para começar o próximo bloco.'
                    : 'No modo Automático, o próximo bloco começa sozinho ao final de cada bloco, exceto o último foco, sem esperar ação sua.'}{' '}
                  O último foco encerra a sessão automaticamente.
                </p>
                <p>
                  A pausa de emergência congela o timer sem contar esse período como tempo
                  estudado e fica indisponível enquanto a sessão aguarda o próximo bloco.
                  Ao encerrar manualmente, a sessão é registrada como interrompida com o
                  foco parcial do bloco em curso, sem contar tempo do bloco ainda não
                  iniciado.
                </p>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function ActiveSessionView({
  now,
  frozen,
  phaseNotice,
  onEmergencyToggle,
  onStartNext,
  onFinish,
}: {
  now: number;
  frozen: boolean;
  phaseNotice: string | null;
  onEmergencyToggle: () => void;
  onStartNext: () => void;
  onFinish: () => void;
}) {
  const { state } = useAppStore();
  const activeSession = state.activeSession;
  if (!activeSession) return null;
  const transitionMode = state.blockTransitionMode;

  const displayBlock = currentDisplayBlock(activeSession);
  const pendingPhase = getPendingPhase(activeSession);
  const pending = pendingPhase !== null;
  const phase = currentPhase(activeSession);
  const activePhase = phase ?? pendingPhase ?? activeSession.phase;
  const phaseLabel = activePhase === 'intervalo' ? 'Intervalo' : 'Foco';
  const badgeLabel = frozen ? 'Congelado' : pending ? 'Aguardando' : phaseLabel;
  const badgeTone = frozen
    ? 'warning'
    : pending
      ? 'warning'
      : phase === 'intervalo'
        ? 'success'
        : 'info';
  const remaining = getRemainingSeconds(activeSession, now);
  const progress = getPhaseProgress(activeSession, now);
  const block = focusBlockProgress(activeSession);
  const accumulated = calculateFocusSeconds(activeSession, now, transitionMode);
  const countdown = formatCountdown(remaining);
  const phaseSeconds = currentPhaseSeconds(activeSession);
  const pauseCount = Math.max(0, activeSession.blocks.length - 1);
  const countdownLabel = pending
    ? pendingPhase === 'intervalo'
      ? 'Intervalo aguardando início'
      : 'Próximo foco aguardando início'
    : phase === 'intervalo'
      ? 'Tempo restante do intervalo'
      : 'Tempo restante de foco';
  const startNextLabel =
    pendingPhase === 'intervalo' ? 'Iniciar intervalo' : 'Iniciar foco';

  return (
    <div className="space-y-6">
      <div aria-live="polite" aria-atomic="true">
        {phaseNotice ? (
          <Alert tone="info" live={false}>
            {phaseNotice}
          </Alert>
        ) : null}
      </div>

      {frozen ? (
        <Alert
          tone="warning"
          title={
            <span className="inline-flex items-center gap-1.5">
              <ExclamationTriangleIcon className="size-4" />
              Timer congelado
            </span>
          }
        >
          Pausa de emergência ativa. A contagem regressiva está parada e o tempo congelado não
          será somado às horas líquidas.
        </Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card
          className={cn(
            'overflow-hidden',
            frozen &&
              'border-warning-300 ring-2 ring-warning-400/70 dark:border-warning-500/50 dark:ring-warning-500/40',
          )}
        >
          <CardHeader
            title="Sessão em andamento"
            actions={<Badge tone={badgeTone}>{badgeLabel}</Badge>}
          />
          <div className="space-y-6 p-6">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                Cronograma: {activeSession.cronogramaName}
              </p>
              {displayBlock ? (
                <>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                    {displayBlock.disciplineName}
                  </p>
                  {displayBlock.subtopicName ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {displayBlock.subtopicName}
                    </p>
                  ) : null}
                </>
              ) : null}
              {pending ? (
                <p className="mt-1 text-sm font-medium text-warning-800 dark:text-warning-400">
                  Próximo bloco: {pendingPhase === 'intervalo' ? 'intervalo' : 'foco'} de{' '}
                  {formatDuration(phaseSeconds)}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col items-start gap-2">
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                {countdownLabel}
              </p>
              <p
                data-testid="timer-countdown"
                aria-label={`Tempo restante: ${countdown}`}
                className="font-semibold tabular-nums tracking-tight text-gray-900 dark:text-white text-5xl sm:text-6xl"
              >
                {countdown}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600 dark:text-gray-300">
                <span className="font-medium">
                  Bloco {block.current} de {block.total}
                </span>
                <span className="tabular-nums text-gray-500 dark:text-gray-400">
                  {Math.round(
                    (progress.elapsedSeconds / Math.max(1, progress.totalSeconds)) * 100,
                  )}
                  %
                </span>
              </div>
              <ProgressBar
                value={Math.min(progress.elapsedSeconds, progress.totalSeconds)}
                max={Math.max(1, progress.totalSeconds)}
                label={`Progresso do bloco de ${phaseLabel.toLocaleLowerCase('pt-BR')}`}
                tone={activePhase === 'intervalo' ? 'success' : 'brand'}
              />
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {pending
                  ? `Aguardando início do ${
                      pendingPhase === 'intervalo' ? 'intervalo' : 'próximo foco'
                    }. Duração: ${formatDuration(phaseSeconds)}.`
                  : `Fase atual: ${phaseLabel}. Duração desta fase: ${formatDuration(phaseSeconds)}.`}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {pending ? (
                <Button onClick={onStartNext}>
                  <PlayIcon className="size-4" />
                  {startNextLabel}
                </Button>
              ) : (
                <Button
                  variant="warning"
                  onClick={onEmergencyToggle}
                  aria-pressed={frozen}
                >
                  {frozen ? (
                    <>
                      <ArrowPathIcon className="size-4" />
                      Retomar
                    </>
                  ) : (
                    <>
                      <ExclamationTriangleIcon className="size-4" />
                      Pausa de emergência
                    </>
                  )}
                </Button>
              )}
              <Button variant="danger" onClick={onFinish}>
                <StopIcon className="size-4" />
                Encerrar sessão
              </Button>
            </div>
          </div>
        </Card>

        <Card className="h-fit">
          <CardHeader title="Resumo da sessão" />
          <dl className="divide-y divide-gray-200 text-sm dark:divide-gray-800">
            <div className="flex items-center justify-between gap-4 px-5 py-3">
              <dt className="text-gray-500 dark:text-gray-400">Cronograma</dt>
              <dd className="text-right font-medium text-gray-900 dark:text-gray-100">
                {activeSession.cronogramaName}
              </dd>
            </div>
            {displayBlock ? (
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-gray-500 dark:text-gray-400">Disciplina</dt>
                <dd className="text-right font-medium text-gray-900 dark:text-gray-100">
                  {displayBlock.disciplineName}
                </dd>
              </div>
            ) : null}
            {displayBlock?.subtopicName ? (
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-gray-500 dark:text-gray-400">Subtópico</dt>
                <dd className="text-right font-medium text-gray-900 dark:text-gray-100">
                  {displayBlock.subtopicName}
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-4 px-5 py-3">
              <dt className="text-gray-500 dark:text-gray-400">Foco líquido até agora</dt>
              <dd className="text-right font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                {formatDuration(accumulated)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3">
              <dt className="text-gray-500 dark:text-gray-400">Blocos de foco</dt>
              <dd className="text-right font-medium tabular-nums text-gray-900 dark:text-gray-100">
                {block.total}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3">
              <dt className="text-gray-500 dark:text-gray-400">Intervalos</dt>
              <dd className="text-right font-medium tabular-nums text-gray-900 dark:text-gray-100">
                {pauseCount}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3">
              <dt className="text-gray-500 dark:text-gray-400">
                Preferência de transição
              </dt>
              <dd className="text-right font-medium text-gray-900 dark:text-gray-100">
                {transitionMode === 'automatic' ? 'Automático' : 'Manual'}
              </dd>
            </div>
          </dl>
          <p className="border-t border-gray-200 px-5 py-4 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {frozen
              ? 'Retome o timer para continuar do mesmo ponto. Você também pode encerrar a sessão enquanto ela estiver congelada.'
              : pending
                ? `A contagem do próximo bloco só começa depois que você tocar em "${startNextLabel}". Você também pode encerrar a sessão enquanto aguarda.`
                : transitionMode === 'automatic'
                  ? 'No modo Automático, o próximo bloco começa sozinho ao término do bloco atual; o alarme toca em cada transição.'
                  : 'Se a aba ficar em segundo plano, o tempo é recalculado automaticamente ao retornar.'}
          </p>
        </Card>
      </div>
    </div>
  );
}
