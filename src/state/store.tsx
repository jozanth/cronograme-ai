import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';
import {
  addCronograma,
  addDiscipline,
  addScheduleEntry,
  addSubtopic,
  canSwitchCronograma,
  findCronograma,
  removeDiscipline,
  removeGoal,
  removeScheduleEntry,
  removeSubtopic,
  renameCronograma as renameCronogramaInState,
  removeCronograma as removeCronogramaInState,
  saveGoal,
  setCronogramaFavorite as setCronogramaFavoriteInState,
  setSubtopicsEnabled,
  toggleChecklistItem,
  updateDiscipline,
  updateScheduleEntry,
  updateSubtopic,
} from '../domain/planning';
import { removeSessionRecords } from '../domain/records';
import { advanceSession, recoverInterruptedSession } from '../domain/timer';
import { loadState, saveState } from '../domain/storage';
import { createId } from '../domain/time';
import {
  SCHEMA_VERSION,
  type AppState,
  type BlockTransitionMode,
  type Cronograma,
  type SessionRecord,
  type SessionSnapshot,
  type TimerPreset,
} from '../domain/types';
import type {
  GoalDraft,
  GoalScopeDraft,
  ScheduleDraft,
} from '../domain/validation';

export type AppView = 'painel' | 'planejamento' | 'checklists' | 'estudar' | 'registros';

export interface NavigationState {
  view: AppView;
  selectedCronogramaId?: string;
}

export type AppAction =
  | { type: 'cronograma/add'; name: string; now?: number; id?: string }
  | { type: 'cronograma/rename'; cronogramaId: string; name: string; now?: number }
  | { type: 'cronograma/favorite'; cronogramaId: string; favorite: boolean }
  | { type: 'cronograma/remove'; cronogramaId: string }
  | { type: 'records/remove'; cronogramaId: string; recordIds: string[] }
  | { type: 'preferences/block-transition-mode'; mode: BlockTransitionMode }
  | {
      type: 'discipline/add';
      cronogramaId: string;
      name: string;
      subtopicsEnabled?: boolean;
      now?: number;
      id?: string;
    }
  | {
      type: 'discipline/update';
      cronogramaId: string;
      id: string;
      name?: string;
      subtopicsEnabled?: boolean;
      now?: number;
    }
  | { type: 'discipline/remove'; cronogramaId: string; id: string }
  | {
      type: 'subtopic/add';
      cronogramaId: string;
      disciplineId: string;
      name: string;
      now?: number;
      id?: string;
    }
  | {
      type: 'subtopic/update';
      cronogramaId: string;
      disciplineId: string;
      subtopicId: string;
      name: string;
      now?: number;
    }
  | {
      type: 'subtopic/remove';
      cronogramaId: string;
      disciplineId: string;
      subtopicId: string;
      now?: number;
    }
  | {
      type: 'subtopic/toggle';
      cronogramaId: string;
      disciplineId: string;
      enabled: boolean;
      now?: number;
    }
  | {
      type: 'checklist/toggle';
      cronogramaId: string;
      disciplineId: string;
      subtopicId?: string;
    }
  | { type: 'schedule/add'; cronogramaId: string; draft: ScheduleDraft; id?: string }
  | { type: 'schedule/update'; cronogramaId: string; id: string; draft: ScheduleDraft }
  | { type: 'schedule/remove'; cronogramaId: string; id: string }
  | ({
      type: 'goal/save';
      cronogramaId: string;
      disciplineId: string;
      /** ID de meta existente para edição; ausente cria nova meta. */
      id?: string;
      /** ID opcional para uma nova meta. */
      newId?: string;
    } & GoalDraft &
      GoalScopeDraft)
  | { type: 'goal/remove'; cronogramaId: string; goalId: string }
  | {
      type: 'session/start';
      snapshot: SessionSnapshot;
      preset: TimerPreset;
      now?: number;
      /** Falso no modo Dia da grade: não sobrescreve presets das disciplinas. */
      updatePresets?: boolean;
    }
  | { type: 'session/update'; snapshot: SessionSnapshot }
  | {
      type: 'session/advance';
      snapshot: SessionSnapshot;
      records: SessionRecord[];
      completed: boolean;
    }
  | { type: 'session/start-next'; snapshot: SessionSnapshot }
  | { type: 'session/finish'; records: SessionRecord[]; sessionId?: string };

function replaceCronograma(state: AppState, cronograma: Cronograma): AppState {
  return {
    ...state,
    schemaVersion: SCHEMA_VERSION,
    cronogramas: state.cronogramas.map((item) =>
      item.id === cronograma.id ? cronograma : item,
    ),
  };
}

function applyCronogramaResult(
  state: AppState,
  result: { ok: true; value: Cronograma } | { ok: false; error: string },
): AppState {
  return result.ok ? replaceCronograma(state, result.value) : state;
}

function isSameBlock(existing: SessionRecord, incoming: SessionRecord): boolean {
  if (existing.id === incoming.id) return true;
  return (
    incoming.sessionId !== undefined &&
    incoming.blockIndex !== undefined &&
    existing.sessionId === incoming.sessionId &&
    existing.blockIndex === incoming.blockIndex
  );
}

function addRecords(
  state: AppState,
  cronogramaId: string,
  records: SessionRecord[],
): AppState {
  if (records.length === 0) return state;
  const cronograma = findCronograma(state, cronogramaId);
  if (!cronograma) return state;
  let sessions = cronograma.sessions;
  let changed = false;
  for (const record of records) {
    if (sessions.some((existing) => isSameBlock(existing, record))) continue;
    sessions = [...sessions, record];
    changed = true;
  }
  if (!changed) return state;
  return replaceCronograma(state, { ...cronograma, sessions });
}

/** Aplica uma ação de domínio sobre o estado persistido. */
export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'cronograma/add': {
      const result = addCronograma(
        state,
        { name: action.name },
        action.now,
        action.id,
      );
      return result.ok ? result.value : state;
    }
    case 'cronograma/rename': {
      if (state.activeSession) return state;
      const result = renameCronogramaInState(
        state,
        action.cronogramaId,
        action.name,
        action.now,
      );
      return result.ok ? result.value : state;
    }
    case 'cronograma/favorite': {
      const result = setCronogramaFavoriteInState(
        state,
        action.cronogramaId,
        action.favorite,
      );
      return result.ok ? result.value : state;
    }
    case 'cronograma/remove': {
      if (state.activeSession) return state;
      const result = removeCronogramaInState(state, action.cronogramaId);
      return result.ok ? result.value : state;
    }
    case 'records/remove': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        removeSessionRecords(cronograma, action.recordIds),
      );
    }
    case 'preferences/block-transition-mode': {
      if (action.mode !== 'manual' && action.mode !== 'automatic') return state;
      if (state.blockTransitionMode === action.mode) return state;
      return { ...state, blockTransitionMode: action.mode };
    }
    case 'discipline/add': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        addDiscipline(
          cronograma,
          { name: action.name, subtopicsEnabled: action.subtopicsEnabled },
          action.now,
          action.id,
        ),
      );
    }
    case 'discipline/update': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        updateDiscipline(
          cronograma,
          action.id,
          { name: action.name, subtopicsEnabled: action.subtopicsEnabled },
          action.now,
        ),
      );
    }
    case 'discipline/remove': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(state, removeDiscipline(cronograma, action.id));
    }
    case 'subtopic/add': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        addSubtopic(
          cronograma,
          action.disciplineId,
          action.name,
          action.now,
          action.id,
        ),
      );
    }
    case 'subtopic/update': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        updateSubtopic(
          cronograma,
          action.disciplineId,
          action.subtopicId,
          action.name,
          action.now,
        ),
      );
    }
    case 'subtopic/remove': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        removeSubtopic(
          cronograma,
          action.disciplineId,
          action.subtopicId,
          action.now,
        ),
      );
    }
    case 'subtopic/toggle': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        setSubtopicsEnabled(
          cronograma,
          action.disciplineId,
          action.enabled,
          action.now,
        ),
      );
    }
    case 'checklist/toggle': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        toggleChecklistItem(cronograma, action.disciplineId, action.subtopicId),
      );
    }
    case 'schedule/add': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        addScheduleEntry(cronograma, action.draft, action.id),
      );
    }
    case 'schedule/update': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        updateScheduleEntry(cronograma, action.id, action.draft),
      );
    }
    case 'schedule/remove': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        removeScheduleEntry(cronograma, action.id),
      );
    }
    case 'goal/save': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(
        state,
        saveGoal(
          cronograma,
          {
            disciplineId: action.disciplineId,
            targetMinutes: action.targetMinutes,
            deadline: action.deadline,
            scope: action.scope,
            subtopicIds: action.subtopicIds,
            id: action.id,
          },
          action.newId,
        ),
      );
    }
    case 'goal/remove': {
      const cronograma = findCronograma(state, action.cronogramaId);
      if (!cronograma) return state;
      return applyCronogramaResult(state, removeGoal(cronograma, action.goalId));
    }
    case 'session/start': {
      if (state.activeSession !== null) return state;
      const originIndex = state.cronogramas.findIndex(
        (cronograma) => cronograma.id === action.snapshot.cronogramaId,
      );
      if (originIndex < 0) return state;
      const changedAt = action.now ?? action.snapshot.startedAt;
      const origin = state.cronogramas[originIndex];
      let cronograma = origin;
      if (action.updatePresets !== false) {
        const participants = new Set(
          action.snapshot.blocks.map((block) => block.disciplineId),
        );
        cronograma = {
          ...origin,
          disciplines: origin.disciplines.map((discipline) =>
            participants.has(discipline.id)
              ? {
                  ...discipline,
                  timerPreset: { ...action.preset },
                  updatedAt: changedAt,
                }
              : discipline,
          ),
        };
      }
      const cronogramas = state.cronogramas.map((item, index) =>
        index === originIndex ? cronograma : item,
      );
      return {
        ...state,
        schemaVersion: SCHEMA_VERSION,
        cronogramas,
        activeSession: { ...action.snapshot, preset: { ...action.preset } },
      };
    }
    case 'session/update': {
      if (!state.activeSession || state.activeSession.id !== action.snapshot.id) {
        return state;
      }
      return { ...state, activeSession: { ...action.snapshot } };
    }
    case 'session/advance': {
      if (!state.activeSession || state.activeSession.id !== action.snapshot.id) {
        return state;
      }
      const withRecords = addRecords(
        state,
        state.activeSession.cronogramaId,
        action.records,
      );
      return {
        ...withRecords,
        activeSession: action.completed ? null : { ...action.snapshot },
      };
    }
    case 'session/start-next': {
      const active = state.activeSession;
      if (!active || active.id !== action.snapshot.id) return state;
      const pending = active.pendingPhase;
      if (active.finished || (pending !== 'foco' && pending !== 'intervalo')) {
        return state;
      }
      if (
        action.snapshot.finished ||
        action.snapshot.pendingPhase !== null ||
        action.snapshot.phase !== pending
      ) {
        return state;
      }
      return {
        ...state,
        schemaVersion: SCHEMA_VERSION,
        activeSession: { ...action.snapshot },
      };
    }
    case 'session/finish': {
      if (!state.activeSession) return state;
      if (action.sessionId && state.activeSession.id !== action.sessionId) {
        return state;
      }
      const originId = state.activeSession.cronogramaId;
      const withRecords = addRecords(state, originId, action.records);
      return { ...withRecords, activeSession: null };
    }
  }
}

const ORPHAN_ACTIVE_SESSION_WARNING =
  'A sessão ativa foi descartada porque o cronograma de origem não existe mais. Nenhum registro foi criado.';

const STORAGE_WARNING =
  'Não foi possível salvar os dados neste navegador. Verifique o espaço disponível.';

interface StoreContainer {
  app: AppState;
  warning: string | null;
  notice: string | null;
  storageError: boolean;
}

type ContainerAction =
  | AppAction
  | { type: 'load/dismiss-warning' }
  | { type: 'load/dismiss-notice' }
  | { type: 'storage/result'; ok: boolean };

function createInitialContainer(): StoreContainer {
  const loaded = loadState();
  let app = loaded.state;
  let warning = loaded.warning;

  if (app.activeSession) {
    const active = app.activeSession;
    if (!findCronograma(app, active.cronogramaId)) {
      app = { ...app, activeSession: null };
      warning = warning ?? ORPHAN_ACTIVE_SESSION_WARNING;
    } else {
      const recovered = recoverInterruptedSession(
        active,
        app.blockTransitionMode,
      );
      app = { ...app, activeSession: null };
      app = addRecords(app, active.cronogramaId, recovered.records);
    }
  }

  return {
    app,
    warning,
    notice: loaded.notice,
    storageError: false,
  };
}

function containerReducer(
  container: StoreContainer,
  action: ContainerAction,
): StoreContainer {
  switch (action.type) {
    case 'load/dismiss-warning':
      return container.warning ? { ...container, warning: null } : container;
    case 'load/dismiss-notice':
      return container.notice ? { ...container, notice: null } : container;
    case 'storage/result':
      return container.storageError === !action.ok
        ? container
        : { ...container, storageError: !action.ok };
    default: {
      const next = appReducer(container.app, action);
      return next === container.app ? container : { ...container, app: next };
    }
  }
}

export interface CreateCronogramaResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export interface CronogramaActionResult {
  ok: boolean;
  error?: string;
}

function sessionBlockMessage(
  state: Pick<AppState, 'activeSession'>,
  verb: 'renomear' | 'excluir' | 'criar um novo' | 'trocar de',
): string | null {
  if (!state.activeSession) return null;
  const originName = state.activeSession.cronogramaName ?? 'outro cronograma';
  if (verb === 'criar um novo') {
    return `Conclua ou encerre a sessão ativa em "${originName}" para criar um novo cronograma.`;
  }
  if (verb === 'trocar de') {
    return `Conclua ou encerre a sessão ativa em "${originName}" para trocar de cronograma.`;
  }
  return `Conclua ou encerre a sessão ativa em "${originName}" para ${verb} este cronograma.`;
}

export interface AppStoreValue {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  warning: string | null;
  notice: string | null;
  storageError: boolean;
  dismissWarning: () => void;
  dismissNotice: () => void;
  navigation: NavigationState;
  selectedCronograma: Cronograma | null;
  /** Alerta inline do Painel (bloqueio de troca/criação ou seção sem seleção). */
  panelAlert: string | null;
  navigate: (sectionId: string) => void;
  selectCronograma: (cronogramaId: string) => boolean;
  requestCreateCronograma: () => boolean;
  createCronograma: (name: string) => CreateCronogramaResult;
  requestRenameCronograma: (cronogramaId: string) => boolean;
  requestRemoveCronograma: (cronogramaId: string) => boolean;
  renameCronograma: (cronogramaId: string, name: string) => CronogramaActionResult;
  setCronogramaFavorite: (
    cronogramaId: string,
    favorite: boolean,
  ) => CronogramaActionResult;
  removeCronograma: (cronogramaId: string) => CronogramaActionResult;
  removeRecords: (
    cronogramaId: string,
    recordIds: string[],
  ) => CronogramaActionResult;
  resumeActiveSession: () => void;
}

const StoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [container, dispatch] = useReducer(
    containerReducer,
    undefined,
    createInitialContainer,
  );
  const latestAppRef = useRef(container.app);
  latestAppRef.current = container.app;

  const [navigation, setNavigation] = useState<NavigationState>({
    view: 'painel',
  });
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  const [panelAlert, setPanelAlert] = useState<string | null>(null);

  // Persiste a cada alteração (inclusive estado inicial recuperado ou migrado).
  useEffect(() => {
    const ok = saveState(container.app);
    dispatch({ type: 'storage/result', ok });
  }, [container.app]);

  // Snapshot de melhor esforço ao ocultar a aba ou sair: recalcula o avanço
  // por timestamp, grava registros de blocos concluídos e o heartbeat.
  useEffect(() => {
    const flushActiveSession = () => {
      const current = latestAppRef.current;
      const active = current.activeSession;
      if (!active) return;
      const now = Date.now();
      const advanced = advanceSession(
        active,
        now,
        current.blockTransitionMode,
      );
      const action: AppAction = advanced.completed
        ? {
            type: 'session/finish',
            records: advanced.completedRecords,
            sessionId: active.id,
          }
        : {
            type: 'session/advance',
            snapshot: advanced.snapshot,
            records: advanced.completedRecords,
            completed: false,
          };
      const next = appReducer(current, action);
      if (next === current) return;
      latestAppRef.current = next;
      saveState(next);
      dispatch(action);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushActiveSession();
    };
    window.addEventListener('pagehide', flushActiveSession);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushActiveSession);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const dismissWarning = useCallback(
    () => dispatch({ type: 'load/dismiss-warning' }),
    [],
  );
  const dismissNotice = useCallback(
    () => dispatch({ type: 'load/dismiss-notice' }),
    [],
  );

  const navigate = useCallback((sectionId: string) => {
    const current = latestAppRef.current;
    if (sectionId === 'painel') {
      setPanelAlert(null);
      setNavigation((previous) => ({ ...previous, view: 'painel' }));
      return;
    }
    if (
      sectionId !== 'planejamento' &&
      sectionId !== 'checklists' &&
      sectionId !== 'estudar' &&
      sectionId !== 'registros'
    ) {
      return;
    }
    const selectedId = navigationRef.current.selectedCronogramaId;
    const selected = findCronograma(current, selectedId);
    if (!selected) {
      setPanelAlert(
        'Selecione ou crie um cronograma no Painel para acessar Planejamento, Checklists, Estudar e Registros.',
      );
      setNavigation((previous) => ({ ...previous, view: 'painel' }));
      return;
    }
    setPanelAlert(null);
    setNavigation((previous) => ({ ...previous, view: sectionId }));
  }, []);

  const selectCronograma = useCallback((cronogramaId: string) => {
    const current = latestAppRef.current;
    const target = findCronograma(current, cronogramaId);
    if (!target) return false;
    if (!canSwitchCronograma(current, cronogramaId)) {
      const originName = current.activeSession?.cronogramaName ?? 'outro cronograma';
      setPanelAlert(
        `Conclua ou encerre a sessão ativa em "${originName}" para trocar de cronograma.`,
      );
      return false;
    }
    setPanelAlert(null);
    setNavigation({ view: 'planejamento', selectedCronogramaId: cronogramaId });
    return true;
  }, []);

  const requestCreateCronograma = useCallback(() => {
    const current = latestAppRef.current;
    if (current.activeSession) {
      const originName =
        current.activeSession.cronogramaName ?? 'outro cronograma';
      setPanelAlert(
        `Conclua ou encerre a sessão ativa em "${originName}" para criar um novo cronograma.`,
      );
      return false;
    }
    setPanelAlert(null);
    return true;
  }, []);

  const createCronograma = useCallback((name: string): CreateCronogramaResult => {
    const current = latestAppRef.current;
    if (current.activeSession) {
      const originName =
        current.activeSession.cronogramaName ?? 'outro cronograma';
      const message = `Conclua ou encerre a sessão ativa em "${originName}" para criar um novo cronograma.`;
      setPanelAlert(message);
      return { ok: false, error: message };
    }
    const now = Date.now();
    const id = createId('cron');
    const result = addCronograma(current, { name }, now, id);
    if (!result.ok) return { ok: false, error: result.error };
    const action: AppAction = { type: 'cronograma/add', name, now, id };
    const next = appReducer(current, action);
    dispatch(action);
    latestAppRef.current = next;
    setPanelAlert(null);
    setNavigation({ view: 'planejamento', selectedCronogramaId: id });
    return { ok: true, id };
  }, []);

  const requestRenameCronograma = useCallback((cronogramaId: string) => {
    const current = latestAppRef.current;
    if (!findCronograma(current, cronogramaId)) return false;
    const message = sessionBlockMessage(current, 'renomear');
    if (message) {
      setPanelAlert(message);
      return false;
    }
    setPanelAlert(null);
    return true;
  }, []);

  const requestRemoveCronograma = useCallback((cronogramaId: string) => {
    const current = latestAppRef.current;
    if (!findCronograma(current, cronogramaId)) return false;
    const message = sessionBlockMessage(current, 'excluir');
    if (message) {
      setPanelAlert(message);
      return false;
    }
    setPanelAlert(null);
    return true;
  }, []);

  const renameCronograma = useCallback(
    (cronogramaId: string, name: string): CronogramaActionResult => {
      const current = latestAppRef.current;
      const message = sessionBlockMessage(current, 'renomear');
      if (message) {
        setPanelAlert(message);
        return { ok: false, error: message };
      }
      const now = Date.now();
      const result = renameCronogramaInState(current, cronogramaId, name, now);
      if (!result.ok) return { ok: false, error: result.error };
      const action: AppAction = {
        type: 'cronograma/rename',
        cronogramaId,
        name,
        now,
      };
      latestAppRef.current = result.value;
      dispatch(action);
      setPanelAlert(null);
      return { ok: true };
    },
    [],
  );

  const setCronogramaFavorite = useCallback(
    (cronogramaId: string, favorite: boolean): CronogramaActionResult => {
      const current = latestAppRef.current;
      const result = setCronogramaFavoriteInState(current, cronogramaId, favorite);
      if (!result.ok) return { ok: false, error: result.error };
      const action: AppAction = {
        type: 'cronograma/favorite',
        cronogramaId,
        favorite,
      };
      latestAppRef.current = result.value;
      dispatch(action);
      return { ok: true };
    },
    [],
  );

  const removeCronograma = useCallback(
    (cronogramaId: string): CronogramaActionResult => {
      const current = latestAppRef.current;
      const message = sessionBlockMessage(current, 'excluir');
      if (message) {
        setPanelAlert(message);
        return { ok: false, error: message };
      }
      const result = removeCronogramaInState(current, cronogramaId);
      if (!result.ok) return { ok: false, error: result.error };
      const action: AppAction = { type: 'cronograma/remove', cronogramaId };
      latestAppRef.current = result.value;
      dispatch(action);
      if (navigationRef.current.selectedCronogramaId === cronogramaId) {
        navigationRef.current = { view: 'painel' };
        setNavigation({ view: 'painel' });
      }
      setPanelAlert(null);
      return { ok: true };
    },
    [],
  );

  const removeRecords = useCallback(
    (cronogramaId: string, recordIds: string[]): CronogramaActionResult => {
      const current = latestAppRef.current;
      const cronograma = findCronograma(current, cronogramaId);
      if (!cronograma) {
        return { ok: false, error: 'Cronograma não encontrado.' };
      }
      const result = removeSessionRecords(cronograma, recordIds);
      if (!result.ok) return { ok: false, error: result.error };
      if (result.value.sessions.length === cronograma.sessions.length) {
        return { ok: true };
      }
      const action: AppAction = {
        type: 'records/remove',
        cronogramaId,
        recordIds,
      };
      latestAppRef.current = replaceCronograma(current, result.value);
      dispatch(action);
      return { ok: true };
    },
    [],
  );

  const resumeActiveSession = useCallback(() => {
    const current = latestAppRef.current;
    const active = current.activeSession;
    if (!active || !findCronograma(current, active.cronogramaId)) return;
    setPanelAlert(null);
    setNavigation({
      view: 'estudar',
      selectedCronogramaId: active.cronogramaId,
    });
  }, []);

  const selectedCronograma =
    findCronograma(container.app, navigation.selectedCronogramaId) ?? null;

  const warning =
    container.warning ?? (container.storageError ? STORAGE_WARNING : null);

  return (
    <StoreContext.Provider
      value={{
        state: container.app,
        dispatch,
        warning,
        notice: container.notice,
        storageError: container.storageError,
        dismissWarning,
        dismissNotice,
        navigation,
        selectedCronograma,
        panelAlert,
        navigate,
        selectCronograma,
        requestCreateCronograma,
        createCronograma,
        requestRenameCronograma,
        requestRemoveCronograma,
        renameCronograma,
        setCronogramaFavorite,
        removeCronograma,
        removeRecords,
        resumeActiveSession,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useAppStore(): AppStoreValue {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useAppStore deve ser usado dentro de AppStoreProvider.');
  }
  return context;
}
