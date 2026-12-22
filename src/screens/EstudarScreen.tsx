import { useEffect, useRef, useState, type FormEvent } from 'react';
import { playAlarm, unlockAlarm } from '../alarm';
import {
  ArrowPathIcon,
  BellIcon,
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
  EmptyState,
  ProgressBar,
  SelectInput,
  TextInput,
  cn,
} from '../components/ui';
import { disciplineHasSubtopics } from '../domain/planning';
import {
  advanceSession,
  calculateFocusSeconds,
  completeSessionFromAdvance,
  createSessionSnapshot,
  currentPhase,
  finishSessionManually,
  focusBlockProgress,
  freezeSession,
  getPhaseProgress,
  getRemainingSeconds,
  resumeSession,
} from '../domain/timer';
import { formatCountdown, formatDuration } from '../domain/time';
import {
  DEFAULT_TIMER_PRESET,
  type SessionStatus,
  type Subtopic,
} from '../domain/types';
import { validateTimerPreset } from '../domain/validation';
import { useAppStore } from '../state/store';

interface FormErrors {
  discipline?: string;
  subtopic?: string;
  focusMinutes?: string;
  breakMinutes?: string;
  pauses?: string;
}

interface LastResult {
  status: SessionStatus;
  focusSeconds: number;
}

const EMPTY_ERRORS: FormErrors = {};

const ALARM_UNAVAILABLE_START =
  'O alarme sonoro não está disponível neste navegador. As mudanças de fase serão indicadas na tela.';
const ALARM_UNAVAILABLE_TRANSITION =
  'O alarme sonoro não pôde ser tocado. A mudança de fase foi indicada na tela.';
const ALARM_UNAVAILABLE_FINISH =
  'O alarme sonoro não pôde ser tocado. A conclusão da sessão foi indicada na tela.';

export function EstudarScreen({ onNavigate }: { onNavigate?: (sectionId: string) => void }) {
  const { state, dispatch } = useAppStore();
  const activeSession = state.activeSession;

  const [disciplineId, setDisciplineId] = useState('');
  const [subtopicId, setSubtopicId] = useState('');
  const [focusMinutes, setFocusMinutes] = useState(String(DEFAULT_TIMER_PRESET.focusMinutes));
  const [breakMinutes, setBreakMinutes] = useState(String(DEFAULT_TIMER_PRESET.breakMinutes));
  const [pauses, setPauses] = useState(String(DEFAULT_TIMER_PRESET.pauses));
  const [errors, setErrors] = useState<FormErrors>(EMPTY_ERRORS);

  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);
  const [alarmNotice, setAlarmNotice] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<LastResult | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const finishedRef = useRef<string | null>(null);
  const transitionKeyRef = useRef<string | null>(null);

  // Motor do timer: recalcula o estado a partir de timestamps a cada 250 ms.
  useEffect(() => {
    if (!activeSession || activeSession.frozenAt !== null) return;

    const tick = () => {
      const currentTime = Date.now();
      setNow(currentTime);
      const advanced = advanceSession(activeSession, currentTime);

      if (advanced.completed && advanced.completedAt !== null) {
        if (finishedRef.current === activeSession.id) return;
        finishedRef.current = activeSession.id;
        if (advanced.transitions > 0) {
          const sounded = playAlarm();
          if (!sounded) setAlarmNotice(ALARM_UNAVAILABLE_FINISH);
        }
        const record = completeSessionFromAdvance(advanced, currentTime);
        setLastResult({ status: record.status, focusSeconds: record.focusSeconds });
        setPhaseNotice(null);
        dispatch({ type: 'session/finish', record, sessionId: activeSession.id });
        return;
      }

      if (advanced.transitions > 0) {
        const key = `${activeSession.id}:${advanced.snapshot.phaseIndex}:${advanced.snapshot.phaseStartedAt}`;
        if (transitionKeyRef.current === key) return;
        transitionKeyRef.current = key;

        const sounded = playAlarm();
        if (!sounded) setAlarmNotice(ALARM_UNAVAILABLE_TRANSITION);
        const phase = currentPhase(advanced.snapshot);
        setPhaseNotice(
          phase === 'intervalo'
            ? 'Foco concluído. Agora é hora do intervalo.'
            : phase === 'foco'
              ? 'Intervalo concluído. Hora de focar!'
              : 'Sessão concluída.',
        );
        dispatch({ type: 'session/update', snapshot: advanced.snapshot });
      }
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [activeSession, dispatch]);

  const selectedDiscipline = state.disciplines.find((item) => item.id === disciplineId);
  const showSubtopic = selectedDiscipline ? disciplineHasSubtopics(selectedDiscipline) : false;

  const disciplineOptions = [
    { value: '', label: 'Selecione uma disciplina' },
    ...state.disciplines.map((item) => ({ value: item.id, label: item.name })),
  ];
  const subtopicOptions = [
    { value: '', label: 'Selecione um subtópico' },
    ...(selectedDiscipline?.subtopics ?? []).map((item) => ({
      value: item.id,
      label: item.name,
    })),
  ];

  const handleDisciplineChange = (nextId: string) => {
    setDisciplineId(nextId);
    setSubtopicId('');
    const discipline = state.disciplines.find((item) => item.id === nextId);
    const preset = discipline?.timerPreset ?? DEFAULT_TIMER_PRESET;
    setFocusMinutes(String(preset.focusMinutes));
    setBreakMinutes(String(preset.breakMinutes));
    setPauses(String(preset.pauses));
    setErrors((previous) => ({
      discipline: undefined,
      subtopic: undefined,
      focusMinutes: previous.focusMinutes,
      breakMinutes: previous.breakMinutes,
      pauses: previous.pauses,
    }));
  };

  const handleStart = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    if (!selectedDiscipline) {
      nextErrors.discipline = 'Selecione uma disciplina.';
    }

    let selectedSubtopic: Subtopic | undefined;
    if (selectedDiscipline && showSubtopic) {
      selectedSubtopic = selectedDiscipline.subtopics.find((item) => item.id === subtopicId);
      if (!selectedSubtopic) {
        nextErrors.subtopic = 'Selecione um subtópico da disciplina.';
      }
    }

    const presetValidation = validateTimerPreset({ focusMinutes, breakMinutes, pauses });
    if (!presetValidation.valid) {
      Object.assign(nextErrors, presetValidation.errors);
    }

    if (
      Object.keys(nextErrors).length > 0 ||
      !selectedDiscipline ||
      !presetValidation.preset
    ) {
      setErrors(nextErrors);
      return;
    }

    setErrors(EMPTY_ERRORS);
    const unlocked = unlockAlarm();
    const startedAt = Date.now();
    const snapshot = createSessionSnapshot({
      discipline: selectedDiscipline,
      subtopic: selectedSubtopic,
      preset: presetValidation.preset,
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
      preset: presetValidation.preset,
      now: startedAt,
    });
  };

  const handleEmergencyToggle = () => {
    if (!activeSession) return;
    const currentTime = Date.now();
    setNow(currentTime);

    if (activeSession.frozenAt === null) {
      const frozen = freezeSession(activeSession, currentTime);
      if (frozen.completed && frozen.completedAt !== null) {
        if (finishedRef.current === activeSession.id) return;
        finishedRef.current = activeSession.id;
        const sounded = playAlarm();
        if (!sounded) setAlarmNotice(ALARM_UNAVAILABLE_FINISH);
        const record = completeSessionFromAdvance(frozen, currentTime);
        setLastResult({ status: record.status, focusSeconds: record.focusSeconds });
        setPhaseNotice(null);
        dispatch({ type: 'session/finish', record, sessionId: activeSession.id });
        return;
      }
      dispatch({ type: 'session/update', snapshot: frozen.snapshot });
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
    const currentTime = Date.now();
    setNow(currentTime);
    const result = finishSessionManually(activeSession, currentTime);
    dispatch({
      type: 'session/finish',
      record: result.record,
      sessionId: activeSession.id,
    });
    setLastResult({ status: result.record.status, focusSeconds: result.record.focusSeconds });
    setPhaseNotice(null);
    setAlarmNotice(null);
  };

  const frozen = activeSession !== null && activeSession.frozenAt !== null;

  return (
    <div className="space-y-6">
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
          onFinish={handleFinish}
        />
      ) : state.disciplines.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<BellIcon className="size-6" />}
            title="Nenhuma disciplina para estudar"
            description="Cadastre ao menos uma disciplina no Planejamento para preparar uma sessão de estudo com timer e alarme."
            action={
              onNavigate ? (
                <Button onClick={() => onNavigate('planejamento')}>
                  Ir para o planejamento
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader title="Preparar sessão" />
            <form onSubmit={handleStart} className="space-y-5 p-5" noValidate>
              <div className="grid gap-4 md:grid-cols-2">
                <SelectInput
                  label="Disciplina"
                  id="study-discipline"
                  value={disciplineId}
                  onChange={(event) => handleDisciplineChange(event.target.value)}
                  options={disciplineOptions}
                  error={errors.discipline}
                />
                {showSubtopic ? (
                  <SelectInput
                    label="Subtópico"
                    id="study-subtopic"
                    value={subtopicId}
                    onChange={(event) => {
                      setSubtopicId(event.target.value);
                      setErrors((previous) => ({ ...previous, subtopic: undefined }));
                    }}
                    options={subtopicOptions}
                    error={errors.subtopic}
                  />
                ) : null}
              </div>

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
                      setErrors((previous) => ({ ...previous, focusMinutes: undefined }));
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
                      setErrors((previous) => ({ ...previous, breakMinutes: undefined }));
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
                      setErrors((previous) => ({ ...previous, pauses: undefined }));
                    }}
                    error={errors.pauses}
                  />
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Com N pausas, a sessão executa N intervalos e N + 1 blocos de foco, começando
                  pelo foco. O preset usado fica salvo para esta disciplina.
                </p>
              </fieldset>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit">
                  <PlayIcon className="size-4" />
                  Iniciar sessão
                </Button>
              </div>
            </form>
          </Card>

          <Card className="h-fit">
            <CardHeader title="Como funciona" />
            <div className="space-y-3 p-5 text-sm text-gray-600 dark:text-gray-300">
              <p>
                Escolha a disciplina e, quando houver, o subtópico. A sessão será vinculada a
                eles no registro de horas líquidas.
              </p>
              <p>
                O timer alterna automaticamente entre foco e intervalo, com alarme ao final de
                cada bloco, e encerra ao concluir o último foco.
              </p>
              <p>
                A pausa de emergência congela o timer sem contar esse período como tempo
                estudado. Ao encerrar manualmente, a sessão é registrada como interrompida com
                o foco parcial já cumprido.
              </p>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function ActiveSessionView({
  now,
  frozen,
  phaseNotice,
  onEmergencyToggle,
  onFinish,
}: {
  now: number;
  frozen: boolean;
  phaseNotice: string | null;
  onEmergencyToggle: () => void;
  onFinish: () => void;
}) {
  const { state } = useAppStore();
  const activeSession = state.activeSession;
  if (!activeSession) return null;

  const phase = currentPhase(activeSession);
  const phaseLabel = phase === 'intervalo' ? 'Intervalo' : 'Foco';
  const remaining = getRemainingSeconds(activeSession, now);
  const progress = getPhaseProgress(activeSession, now);
  const block = focusBlockProgress(activeSession);
  const accumulated = calculateFocusSeconds(activeSession, now);
  const countdown = formatCountdown(remaining);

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
            actions={
              <Badge tone={frozen ? 'warning' : phase === 'intervalo' ? 'success' : 'info'}>
                {frozen ? 'Congelado' : phaseLabel}
              </Badge>
            }
          />
          <div className="space-y-6 p-6">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                {activeSession.disciplineName}
              </p>
              {activeSession.subtopicName ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {activeSession.subtopicName}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col items-start gap-2">
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                {phase === 'intervalo' ? 'Tempo restante do intervalo' : 'Tempo restante de foco'}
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
                <span className="font-medium">Bloco {block.current} de {block.total}</span>
                <span className="tabular-nums text-gray-500 dark:text-gray-400">
                  {Math.round((progress.elapsedSeconds / Math.max(1, progress.totalSeconds)) * 100)}%
                </span>
              </div>
              <ProgressBar
                value={Math.min(progress.elapsedSeconds, progress.totalSeconds)}
                max={Math.max(1, progress.totalSeconds)}
                label={`Progresso do bloco de ${phaseLabel.toLocaleLowerCase('pt-BR')}`}
                tone={phase === 'intervalo' ? 'success' : 'brand'}
              />
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Fase atual: {phaseLabel}. O bloco tem {Math.round(activeSession.phaseSeconds / 60)}{' '}
                {Math.round(activeSession.phaseSeconds / 60) === 1 ? 'minuto' : 'minutos'}.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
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
              <dt className="text-gray-500 dark:text-gray-400">Disciplina</dt>
              <dd className="text-right font-medium text-gray-900 dark:text-gray-100">
                {activeSession.disciplineName}
              </dd>
            </div>
            {activeSession.subtopicName ? (
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-gray-500 dark:text-gray-400">Subtópico</dt>
                <dd className="text-right font-medium text-gray-900 dark:text-gray-100">
                  {activeSession.subtopicName}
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
                {activeSession.preset.pauses}
              </dd>
            </div>
          </dl>
          <p className="border-t border-gray-200 px-5 py-4 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {frozen
              ? 'Retome o timer para continuar do mesmo ponto. Você também pode encerrar a sessão enquanto ela estiver congelada.'
              : 'Se a aba ficar em segundo plano, o tempo é recalculado automaticamente ao retornar.'}
          </p>
        </Card>
      </div>
    </div>
  );
}
