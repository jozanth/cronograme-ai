import { createInitialState, type AppState, SCHEMA_VERSION } from './types';

/** Chave única namespaced do estado do app. */
export const STATE_STORAGE_KEY = 'cronograma:estado';
/** Chave que preserva o JSON bruto quando os dados não puderam ser lidos. */
export const STATE_BACKUP_KEY = 'cronograma:estado:backup';

/** Resultado do carregamento do estado. */
export interface LoadResult {
  state: AppState;
  /** Aviso em pt-BR quando os dados salvos foram descartados por segurança. */
  warning: string | null;
}

const WARNING_CORRUPTED =
  'Não foi possível ler os dados salvos neste navegador. Um backup foi preservado e o app foi iniciado vazio.';
const WARNING_UNKNOWN_VERSION =
  'Os dados salvos usam uma versão de formato desconhecida. Um backup foi preservado e o app foi iniciado vazio.';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validação estrutural (não profunda) do estado carregado. */
function isValidStateShape(value: unknown): value is AppState {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== SCHEMA_VERSION) return false;
  const requiredArrays = ['disciplines', 'schedule', 'goals', 'records'] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(value[key])) return false;
  }
  const disciplines = value.disciplines as unknown[];
  for (const discipline of disciplines) {
    if (
      !isRecord(discipline) ||
      typeof discipline.id !== 'string' ||
      typeof discipline.name !== 'string' ||
      !Array.isArray(discipline.subtopics) ||
      !isRecord(discipline.timerPreset)
    ) {
      return false;
    }
  }
  const records = value.records as unknown[];
  for (const record of records) {
    if (
      !isRecord(record) ||
      typeof record.id !== 'string' ||
      typeof record.focusSeconds !== 'number' ||
      typeof record.localDate !== 'string'
    ) {
      return false;
    }
  }
  if (value.activeSession !== null && !isRecord(value.activeSession)) return false;
  return true;
}

/** Grava o JSON bruto na chave de backup, preservando dados irrecuperáveis. */
function backupRawData(raw: string): void {
  try {
    window.localStorage.setItem(STATE_BACKUP_KEY, raw);
  } catch {
    // Sem espaço para backup: nada mais a fazer.
  }
}

/**
 * Carrega o estado do armazenamento local. JSON inválido, estrutura corrompida
 * ou versão desconhecida preservam o conteúdo em backup e iniciam o app vazio
 * com aviso em pt-BR.
 */
export function loadState(): LoadResult {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STATE_STORAGE_KEY);
  } catch {
    return { state: createInitialState(), warning: null };
  }
  if (raw === null) {
    return { state: createInitialState(), warning: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    backupRawData(raw);
    return { state: createInitialState(), warning: WARNING_CORRUPTED };
  }

  if (isRecord(parsed) && typeof parsed.schemaVersion === 'number' && parsed.schemaVersion !== SCHEMA_VERSION) {
    backupRawData(raw);
    return { state: createInitialState(), warning: WARNING_UNKNOWN_VERSION };
  }

  if (!isValidStateShape(parsed)) {
    backupRawData(raw);
    return { state: createInitialState(), warning: WARNING_CORRUPTED };
  }

  return { state: parsed, warning: null };
}

/**
 * Salva o estado no armazenamento local. Retorna false quando a gravação
 * falha (ex.: cota excedida), permitindo aviso na interface.
 */
export function saveState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
