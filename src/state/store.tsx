import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from 'react';
import {
  addDiscipline,
  addScheduleEntry,
  addSubtopic,
  removeDiscipline,
  removeGoal,
  removeScheduleEntry,
  removeSubtopic,
  saveGoal,
  setSubtopicsEnabled,
  updateDiscipline,
  updateScheduleEntry,
  updateSubtopic,
} from '../domain/planning';
import {
  advanceSession,
  completeSessionFromAdvance,
  recoverInterruptedSession,
} from '../domain/timer';
import { loadState, saveState } from '../domain/storage';
import type {
  AppState,
  SessionRecord,
  SessionSnapshot,
  TimerPreset,
} from '../domain/types';
import type { GoalDraft, ScheduleDraft } from '../domain/validation';

export type AppAction =
  | { type: 'discipline/add'; name: string; subtopicsEnabled?: boolean; now?: number; id?: string }
  | {
      type: 'discipline/update';
      id: string;
      name?: string;
      subtopicsEnabled?: boolean;
      now?: number;
    }
  | { type: 'discipline/remove'; id: string }
  | { type: 'subtopic/add'; disciplineId: string; name: string; now?: number; id?: string }
  | { type: 'subtopic/update'; disciplineId: string; subtopicId: string; name: string; now?: number }
  | { type: 'subtopic/remove'; disciplineId: string; subtopicId: string; now?: number }
  | { type: 'subtopic/toggle'; disciplineId: string; enabled: boolean; now?: number }
  | { type: 'schedule/add'; draft: ScheduleDraft; id?: string }
  | { type: 'schedule/update'; id: string; draft: ScheduleDraft }
  | { type: 'schedule/remove'; id: string }
  | ({ type: 'goal/save'; disciplineId: string; id?: string } & GoalDraft)
  | { type: 'goal/remove'; goalId: string }
  | { type: 'session/start'; snapshot: SessionSnapshot; preset: TimerPreset; now?: number }
  | { type: 'session/update'; snapshot: SessionSnapshot }
  | { type: 'session/finish'; record: SessionRecord; sessionId?: string };

/** Aplica uma ação de domínio sobre o estado persistido. */
export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'discipline/add': {
      const result = addDiscipline(
        state,
        { name: action.name, subtopicsEnabled: action.subtopicsEnabled },
        action.now,
        action.id,
      );
      return result.ok ? result.value : state;
    }
    case 'discipline/update': {
      const result = updateDiscipline(
        state,
        action.id,
        { name: action.name, subtopicsEnabled: action.subtopicsEnabled },
        action.now,
      );
      return result.ok ? result.value : state;
    }
    case 'discipline/remove': {
      const result = removeDiscipline(state, action.id);
      return result.ok ? result.value : state;
    }
    case 'subtopic/add': {
      const result = addSubtopic(state, action.disciplineId, action.name, action.now, action.id);
      return result.ok ? result.value : state;
    }
    case 'subtopic/update': {
      const result = updateSubtopic(
        state,
        action.disciplineId,
        action.subtopicId,
        action.name,
        action.now,
      );
      return result.ok ? result.value : state;
    }
    case 'subtopic/remove': {
      const result = removeSubtopic(state, action.disciplineId, action.subtopicId, action.now);
      return result.ok ? result.value : state;
    }
    case 'subtopic/toggle': {
      const result = setSubtopicsEnabled(state, action.disciplineId, action.enabled, action.now);
      return result.ok ? result.value : state;
    }
    case 'schedule/add': {
      const result = addScheduleEntry(state, action.draft, action.id);
      return result.ok ? result.value : state;
    }
    case 'schedule/update': {
      const result = updateScheduleEntry(state, action.id, action.draft);
      return result.ok ? result.value : state;
    }
    case 'schedule/remove': {
      const result = removeScheduleEntry(state, action.id);
      return result.ok ? result.value : state;
    }
    case 'goal/save': {
      const result = saveGoal(
        state,
        {
          disciplineId: action.disciplineId,
          targetMinutes: action.targetMinutes,
          deadline: action.deadline,
        },
        action.id,
      );
      return result.ok ? result.value : state;
    }
    case 'goal/remove': {
      const result = removeGoal(state, action.goalId);
      return result.ok ? result.value : state;
    }
    case 'session/start': {
      if (state.activeSession !== null) return state;
      const changedAt = action.now ?? action.snapshot.startedAt;
      return {
        ...state,
        disciplines: state.disciplines.map((discipline) =>
          discipline.id === action.snapshot.disciplineId
            ? {
                ...discipline,
                timerPreset: { ...action.preset },
                updatedAt: changedAt,
              }
            : discipline,
        ),
        activeSession: { ...action.snapshot, preset: { ...action.preset } },
      };
    }
    case 'session/update': {
      if (!state.activeSession || state.activeSession.id !== action.snapshot.id) return state;
      return { ...state, activeSession: { ...action.snapshot } };
    }
    case 'session/finish': {
      if (!state.activeSession) return state;
      if (action.sessionId && state.activeSession.id !== action.sessionId) return state;
      const records = state.records.some((record) => record.id === action.record.id)
        ? state.records
        : [...state.records, action.record];
      return { ...state, records, activeSession: null };
    }
  }
}

interface StoreContainer {
  app: AppState;
  warning: string | null;
  storageError: boolean;
}

type ContainerAction =
  | AppAction
  | { type: 'load/dismiss-warning' }
  | { type: 'storage/result'; ok: boolean };

function createInitialContainer(): StoreContainer {
  const { state, warning } = loadState();
  if (!state.activeSession) {
    return { app: state, warning, storageError: false };
  }
  // Sessão ativa encontrada ao carregar: encerrada como interrompida.
  const record = recoverInterruptedSession(state.activeSession, state.activeSession.id);
  const alreadyRecorded = state.records.some((item) => item.id === record.id);
  return {
    app: {
      ...state,
      records: alreadyRecorded ? state.records : [...state.records, record],
      activeSession: null,
    },
    warning,
    storageError: false,
  };
}

function containerReducer(container: StoreContainer, action: ContainerAction): StoreContainer {
  switch (action.type) {
    case 'load/dismiss-warning':
      return container.warning ? { ...container, warning: null } : container;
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

export interface AppStoreValue {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  warning: string | null;
  storageError: boolean;
  dismissWarning: () => void;
}

const StoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [container, dispatch] = useReducer(containerReducer, undefined, createInitialContainer);
  const latestAppRef = useRef(container.app);
  latestAppRef.current = container.app;

  // Persiste a cada alteração (inclusive estado inicial recuperado).
  useEffect(() => {
    const ok = saveState(container.app);
    dispatch({ type: 'storage/result', ok });
  }, [container.app]);

  // Snapshot de melhor esforço ao ocultar a aba ou sair: recalcula o avanço
  // por timestamp, grava o heartbeat imediatamente e atualiza o estado.
  useEffect(() => {
    const flushActiveSession = () => {
      const current = latestAppRef.current;
      const active = current.activeSession;
      if (!active) return;
      const now = Date.now();
      const advanced = advanceSession(active, now);
      if (advanced.completed) {
        const record = completeSessionFromAdvance(advanced, now);
        const next: AppState = { ...current, activeSession: null, records: [...current.records, record] };
        latestAppRef.current = next;
        saveState(next);
        dispatch({ type: 'session/finish', record, sessionId: active.id });
        return;
      }
      const next: AppState = { ...current, activeSession: advanced.snapshot };
      latestAppRef.current = next;
      saveState(next);
      dispatch({ type: 'session/update', snapshot: advanced.snapshot });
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

  const dismissWarning = () => dispatch({ type: 'load/dismiss-warning' });

  const warning =
    container.warning ??
    (container.storageError
      ? 'Não foi possível salvar os dados neste navegador. Verifique o espaço disponível.'
      : null);

  return (
    <StoreContext.Provider
      value={{
        state: container.app,
        dispatch,
        warning,
        storageError: container.storageError,
        dismissWarning,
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
