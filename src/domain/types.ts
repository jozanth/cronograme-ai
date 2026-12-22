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

/** Subtópico opcional de uma disciplina. */
export interface Subtopic {
  id: string;
  name: string;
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

/** Meta por disciplina: carga horária alvo e/ou prazo. Ao menos um deve existir. */
export interface Goal {
  id: string;
  disciplineId: string;
  /** Carga horária alvo em minutos (inteiro > 0). */
  targetMinutes?: number;
  /** Prazo em data local `YYYY-MM-DD`. */
  deadline?: string;
}

/** Registro histórico de uma sessão finalizada (concluída ou interrompida). */
export interface SessionRecord {
  id: string;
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
}

/**
 * Snapshot da sessão ativa, persistido para recuperação após recarregar.
 * Uma snapshot ainda presente no carregamento vira sessão interrompida.
 */
export interface SessionSnapshot {
  id: string;
  disciplineId: string;
  disciplineName: string;
  subtopicId?: string;
  subtopicName?: string;
  localDate: string;
  startedAt: number;
  /** Preset confirmado no início da sessão (define a duração de cada fase). */
  preset: TimerPreset;
  /** Sequência de fases da sessão (N intervalos e N + 1 focos, começando pelo foco). */
  phases: SessionPhaseKind[];
  /** Índice da fase em curso em `phases`. */
  phaseIndex: number;
  /** Duração em segundos da fase em curso. */
  phaseSeconds: number;
  /** Instante (epoch ms) de início da fase em curso. */
  phaseStartedAt: number;
  /** Foco líquido acumulado nas fases já concluídas, em segundos. */
  focusSeconds: number;
  /** Instante (epoch ms) do congelamento pela pausa de emergência; null quando rodando. */
  frozenAt: number | null;
  /** Último instante (epoch ms) em que a snapshot foi salva. */
  heartbeatAt: number;
}

/** Estado completo persistido no navegador. */
export interface AppState {
  schemaVersion: number;
  disciplines: Discipline[];
  schedule: ScheduleEntry[];
  goals: Goal[];
  records: SessionRecord[];
  activeSession: SessionSnapshot | null;
}

/** Versão atual do esquema de persistência local. */
export const SCHEMA_VERSION = 1;

/** Preset exibido para disciplinas que nunca tiveram timer configurado. */
export const DEFAULT_TIMER_PRESET: TimerPreset = {
  focusMinutes: 25,
  breakMinutes: 5,
  pauses: 1,
};

/** Estado inicial: app vazio, sem dados e sem sessão ativa. */
export function createInitialState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    disciplines: [],
    schedule: [],
    goals: [],
    records: [],
    activeSession: null,
  };
}
