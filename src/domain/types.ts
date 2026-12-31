/**
 * Tipos e estado inicial do domínio do Cronograma de Estudos.
 *
 * Todos os tempos de sessão são guardados em segundos inteiros e datas locais
 * no formato `YYYY-MM-DD`, evitando arredondamentos e problemas de fuso.
 */

/** Dias da semana, 0 = domingo ... 6 = sábado (mesmo critério de `Date#getDay`). */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Status possíveis de uma sessão registrada. */
export type SessionStatus = 'concluida' | 'interrompida';

/** Fase em curso durante uma sessão ativa. */
export type SessionPhaseKind = 'foco' | 'intervalo';

/** Preferência global de transição ao final de cada bloco. */
export type BlockTransitionMode = 'manual' | 'automatic';

/** Subtópico opcional de uma disciplina. */
export interface Subtopic {
  id: string;
  name: string;
  /** Indica se o assunto foi concluído no checklist (manual). */
  completed?: boolean;
}

/** Preset de timer: duração do foco, do intervalo e quantidade de pausas. */
export interface TimerPreset {
  /** Minutos de cada bloco de foco (inteiro >= 1). */
  focusMinutes: number;
  /** Minutos de cada intervalo (inteiro >= 1). */
  breakMinutes: number;
  /** Quantidade de pausas por sessão (inteiro >= 0); gera N intervalos e N + 1 focos. */
  pauses: number;
}

/** Disciplina de estudo, com subtópicos e preset opcionais. */
export interface Discipline {
  id: string;
  name: string;
  /** Quando falso, a disciplina não usa subtópicos. */
  subtopicsEnabled: boolean;
  subtopics: Subtopic[];
  /**
   * Conclusão do checklist quando a disciplina é o próprio item (sem subtópicos).
   * Ignorado quando há subtópicos cadastrados.
   */
  checklistCompleted?: boolean;
  /** Último preset configurado para a disciplina. */
  timerPreset: TimerPreset;
  createdAt: number;
  updatedAt: number;
}

/** Entrada da grade semanal: dia, horários e disciplina (com subtópico quando houver). */
export interface ScheduleEntry {
  id: string;
  dayOfWeek: DayOfWeek;
  /** Minutos desde a meia-noite local (ex.: 08:30 = 510). */
  startMinutes: number;
  endMinutes: number;
  disciplineId: string;
  subtopicId?: string;
}

/** Meta por disciplina: carga horária alvo e/ou prazo, com escopo de disciplina ou subtópicos. */
export interface Goal {
  id: string;
  disciplineId: string;
  /** Escopo de subtópicos; ausente ou vazio significa a disciplina inteira. */
  subtopicIds?: string[];
  /** Carga horária alvo em minutos (inteiro > 0). */
  targetMinutes?: number;
  /** Prazo em data local `YYYY-MM-DD`. */
  deadline?: string;
}

/** Registro histórico de um bloco de foco finalizado (concluído ou interrompido). */
export interface SessionRecord {
  id: string;
  cronogramaId: string;
  /** Snapshot do nome do cronograma no momento do registro. */
  cronogramaName: string;
  disciplineId: string;
  /** Snapshot do nome no momento do registro (histórico não muda ao renomear/remover). */
  disciplineName: string;
  subtopicId?: string;
  subtopicName?: string;
  /** Dia calendário local do início da sessão (`YYYY-MM-DD`). */
  localDate: string;
  startedAt: number;
  endedAt: number;
  /** Tempo de foco líquido, em segundos. */
  focusSeconds: number;
  status: SessionStatus;
  /** Identificador da sessão que originou o bloco. */
  sessionId?: string;
  /** Índice do bloco de foco dentro da sessão (base 0). */
  blockIndex?: number;
}

/** Bloco de foco planejado dentro do snapshot de uma sessão ativa. */
export interface SessionBlockPlan {
  disciplineId: string;
  disciplineName: string;
  subtopicId?: string;
  subtopicName?: string;
  focusSeconds: number;
}

/** Snapshot da sessão ativa, persistido para recuperação após recarregar. */
export interface SessionSnapshot {
  id: string;
  cronogramaId: string;
  cronogramaName: string;
  localDate: string;
  startedAt: number;
  /** Preset confirmado no início da sessão (referência para exibição). */
  preset: TimerPreset;
  /** Blocos de foco na ordem de execução. */
  blocks: SessionBlockPlan[];
  /** Duração em segundos de cada intervalo entre blocos. */
  breakSeconds: number;
  /** Fase em curso ou próxima fase (quando `pendingPhase` está preenchido). */
  phase: SessionPhaseKind;
  /**
   * Próxima fase aguardando início manual pelo usuário, ou null quando a fase
   * em `phase` está em andamento (ou a sessão terminou). Ausente em snapshots
   * antigos equivale a null.
   */
  pendingPhase: SessionPhaseKind | null;
  /** Índice do bloco atual (em foco) ou do bloco recém-concluído (em intervalo). */
  blockIndex: number;
  /** Instante (epoch ms) de início da fase em curso. */
  phaseStartedAt: number;
  /** Foco líquido já acumulado dos blocos concluídos, em segundos. */
  focusSeconds: number;
  /** Instante (epoch ms) do congelamento pela pausa de emergência; null quando rodando. */
  frozenAt: number | null;
  /** Último instante (epoch ms) em que o snapshot foi salvo. */
  heartbeatAt: number;
  /** Verdadeiro quando o último bloco de foco já terminou. */
  finished: boolean;
}

/** Cronograma independente com todo o planejamento e histórico dele. */
export interface Cronograma {
  id: string;
  name: string;
  /** Indicador de favorito; favoritos aparecem sempre antes no Painel. */
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  disciplines: Discipline[];
  scheduleEntries: ScheduleEntry[];
  goals: Goal[];
  sessions: SessionRecord[];
}

/** Estado completo persistido no banco local do navegador. */
export interface AppState {
  schemaVersion: number;
  cronogramas: Cronograma[];
  activeSession: SessionSnapshot | null;
  /** Preferência global aplicada a todos os cronogramas; padrão `manual`. */
  blockTransitionMode: BlockTransitionMode;
}

/** Versão atual do esquema de persistência local. */
export const SCHEMA_VERSION = 3;

/** Preferência inicial e padrão para estados sem o campo. */
export const DEFAULT_BLOCK_TRANSITION_MODE: BlockTransitionMode = 'manual';

/** Preset exibido para disciplinas que nunca tiveram timer configurado. */
export const DEFAULT_TIMER_PRESET: TimerPreset = {
  focusMinutes: 25,
  breakMinutes: 5,
  pauses: 1,
};

/** Estado inicial: app vazio, sem cronogramas e sem sessão ativa. */
export function createInitialState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    cronogramas: [],
    activeSession: null,
    blockTransitionMode: DEFAULT_BLOCK_TRANSITION_MODE,
  };
}
