import initSqlite from '@sqlite.org/sqlite-wasm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MIGRATION_NOTICE } from './migration';
import {
  LEGACY_V1_BACKUP_KEY,
  loadState,
  saveState,
  SQLITE_FALLBACK_KEY,
  STATE_BACKUP_KEY,
  STATE_STORAGE_KEY,
} from './storage';
import { createSessionSnapshot } from './timer';
import { createInitialState, SCHEMA_VERSION, type AppState } from './types';

const NOW = new Date(2026, 11, 22, 10, 0, 0).getTime();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function rewriteStoredBlockTransitionMode(value: string | null): Promise<void> {
  const encoded = window.localStorage.getItem(SQLITE_FALLBACK_KEY);
  if (!encoded) throw new Error('Banco local ausente para o teste.');
  const bytes = base64ToBytes(encoded);
  const sqlite3 = await initSqlite();
  const db = new sqlite3.oo1.DB(':memory:');
  const pointer = sqlite3.wasm.allocFromTypedArray(bytes);
  const flags =
    sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
    sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE;
  const result = sqlite3.capi.sqlite3_deserialize(
    db.pointer!,
    'main',
    pointer,
    bytes.length,
    bytes.length,
    flags,
  );
  if (result !== 0) throw new Error('Falha ao abrir banco do teste.');
  if (value === null) {
    db.exec("DELETE FROM meta WHERE key = 'block_transition_mode'");
  } else {
    db.exec({
      sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
      bind: ['block_transition_mode', value],
    });
  }
  const updated = sqlite3.capi.sqlite3_js_db_export(db.pointer!);
  db.close();
  window.localStorage.setItem(SQLITE_FALLBACK_KEY, bytesToBase64(updated));
}

function sampleState(): AppState {
  const c1 = {
    id: 'c1',
    name: 'Faculdade',
    favorite: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    disciplines: [
      {
        id: 'disc-1',
        name: 'Matemática',
        subtopicsEnabled: true,
        checklistCompleted: false,
        subtopics: [{ id: 'sub-1', name: 'Álgebra', completed: false }],
        timerPreset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
        createdAt: 1000,
        updatedAt: 2000,
      },
    ],
    scheduleEntries: [
      {
        id: 'sched-1',
        dayOfWeek: 1 as const,
        startMinutes: 8 * 60,
        endMinutes: 9 * 60,
        disciplineId: 'disc-1',
        subtopicId: 'sub-1',
      },
    ],
    goals: [
      {
        id: 'goal-1',
        disciplineId: 'disc-1',
        subtopicIds: ['sub-1'],
        targetMinutes: 600,
        deadline: '2026-12-31',
      },
      { id: 'goal-2', disciplineId: 'disc-1', deadline: '2026-12-31' },
    ],
    sessions: [
      {
        id: 'rec-1',
        cronogramaId: 'c1',
        cronogramaName: 'Faculdade',
        disciplineId: 'disc-1',
        disciplineName: 'Matemática',
        subtopicId: 'sub-1',
        subtopicName: 'Álgebra',
        localDate: '2026-12-22',
        startedAt: 1000,
        endedAt: 2000,
        focusSeconds: 1500,
        status: 'concluida' as const,
        sessionId: 'session-1',
        blockIndex: 0,
      },
      {
        id: 'rec-2',
        cronogramaId: 'c1',
        cronogramaName: 'Faculdade',
        disciplineId: 'disc-1',
        disciplineName: 'Matemática',
        localDate: '2026-12-21',
        startedAt: 3000,
        endedAt: 4000,
        focusSeconds: 600,
        status: 'interrompida' as const,
      },
    ],
  };
  const c2 = {
    id: 'c2',
    name: 'Concurso',
    favorite: false,
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    disciplines: [
      {
        id: 'disc-1',
        name: 'Matemática',
        subtopicsEnabled: false,
        checklistCompleted: false,
        subtopics: [],
        timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
        createdAt: 5000,
        updatedAt: 5000,
      },
    ],
    scheduleEntries: [],
    goals: [],
    sessions: [],
  };

  const activeSession = createSessionSnapshot({
    cronograma: c1,
    blocks: [
      {
        disciplineId: 'disc-1',
        disciplineName: 'Matemática',
        subtopicId: 'sub-1',
        subtopicName: 'Álgebra',
        focusSeconds: 1800,
      },
      {
        disciplineId: 'disc-1',
        disciplineName: 'Matemática',
        focusSeconds: 1800,
      },
    ],
    preset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
    breakSeconds: 300,
    now: NOW,
    id: 'session-active',
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    cronogramas: [c1, c2],
    activeSession: { ...activeSession, heartbeatAt: NOW + 5000 },
    blockTransitionMode: 'automatic',
  };
}

function legacyV1State(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    disciplines: [
      {
        id: 'd1',
        name: 'Matemática',
        subtopicsEnabled: true,
        subtopics: [{ id: 's1', name: 'Álgebra' }],
        timerPreset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
        createdAt: 1000,
        updatedAt: 2000,
      },
    ],
    schedule: [
      {
        id: 'e1',
        dayOfWeek: 1,
        startMinutes: 480,
        endMinutes: 540,
        disciplineId: 'd1',
        subtopicId: 's1',
      },
    ],
    goals: [{ id: 'g1', disciplineId: 'd1', targetMinutes: 600, deadline: '2026-12-31' }],
    records: [
      {
        id: 'r1',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        subtopicId: 's1',
        subtopicName: 'Álgebra',
        localDate: '2026-12-22',
        startedAt: 1000,
        endedAt: 2000,
        focusSeconds: 900,
        status: 'concluida',
      },
    ],
    activeSession: {
      id: 'legacy-session',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      localDate: '2026-12-22',
      startedAt: NOW,
      preset: { focusMinutes: 25, breakMinutes: 5, pauses: 1 },
      phases: ['foco', 'intervalo', 'foco'],
      phaseIndex: 0,
      phaseSeconds: 1500,
      phaseStartedAt: NOW,
      focusSeconds: 0,
      frozenAt: null,
      heartbeatAt: NOW + 60_000,
    },
    ...overrides,
  };
}

async function storeSqliteWithUserVersion(version: number): Promise<string> {
  const sqlite3 = await initSqlite();
  const db = new sqlite3.oo1.DB(':memory:');
  db.exec('CREATE TABLE marker (value TEXT);');
  db.exec(`PRAGMA user_version = ${version};`);
  const bytes = sqlite3.capi.sqlite3_js_db_export(db.pointer!);
  db.close();
  const encoded = bytesToBase64(bytes);
  window.localStorage.setItem(SQLITE_FALLBACK_KEY, encoded);
  return encoded;
}

beforeEach(() => {
  window.localStorage.clear();
  // Reinicia o banco em memória do módulo a partir do armazenamento vazio.
  loadState();
});

describe('armazenamento local SQLite v3', () => {
  it('faz round-trip completo com cronogramas, metas, registros e sessão ativa', () => {
    const state = sampleState();
    expect(saveState(state)).toBe(true);
    expect(window.localStorage.getItem(SQLITE_FALLBACK_KEY)).toBeTruthy();
    expect(window.localStorage.getItem(STATE_STORAGE_KEY)).toBeNull();

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.notice).toBeNull();
    expect(result.state).toEqual(state);
    expect(result.state.cronogramas.map((item) => item.favorite)).toEqual([true, false]);
  });

  it('abre banco v2 legado sem coluna favorite/checklist e adiciona colunas com padrão falso', async () => {
    const sqlite3 = await initSqlite();
    const db = new sqlite3.oo1.DB(':memory:');
    db.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE cronogramas (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE disciplines (
        cronograma_id TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL,
        subtopics_enabled INTEGER NOT NULL, subtopics_json TEXT NOT NULL,
        timer_preset_json TEXT NOT NULL, created_at REAL NOT NULL, updated_at REAL NOT NULL,
        position INTEGER NOT NULL, PRIMARY KEY (cronograma_id, id)
      );
      CREATE TABLE schedule_entries (
        cronograma_id TEXT NOT NULL, id TEXT NOT NULL, day_of_week INTEGER NOT NULL,
        start_minutes INTEGER NOT NULL, end_minutes INTEGER NOT NULL, discipline_id TEXT NOT NULL,
        subtopic_id TEXT, position INTEGER NOT NULL, PRIMARY KEY (cronograma_id, id)
      );
      CREATE TABLE goals (
        cronograma_id TEXT NOT NULL, id TEXT NOT NULL, discipline_id TEXT NOT NULL,
        subtopic_ids_json TEXT, target_minutes INTEGER, deadline TEXT,
        position INTEGER NOT NULL, PRIMARY KEY (cronograma_id, id)
      );
      CREATE TABLE session_records (
        cronograma_id TEXT NOT NULL, id TEXT NOT NULL, cronograma_name TEXT NOT NULL,
        discipline_id TEXT NOT NULL, discipline_name TEXT NOT NULL, subtopic_id TEXT,
        subtopic_name TEXT, local_date TEXT NOT NULL, started_at REAL NOT NULL,
        ended_at REAL NOT NULL, focus_seconds INTEGER NOT NULL, status TEXT NOT NULL,
        session_id TEXT, block_index INTEGER, position INTEGER NOT NULL,
        PRIMARY KEY (cronograma_id, id)
      );
      CREATE TABLE active_session (
        id INTEGER PRIMARY KEY CHECK (id = 1), cronograma_id TEXT NOT NULL,
        cronograma_name TEXT NOT NULL, data_json TEXT NOT NULL
      );
      INSERT INTO cronogramas (id, name, created_at, updated_at, position)
      VALUES ('c1', 'Faculdade', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', 0);
      INSERT INTO disciplines VALUES ('c1', 'd1', 'Matemática', 0, '[]',
        '{"focusMinutes":25,"breakMinutes":5,"pauses":1}', 1, 1, 0);
    `);
    db.exec('PRAGMA user_version = 2;');
    const bytes = sqlite3.capi.sqlite3_js_db_export(db.pointer!);
    db.close();
    const encoded = bytesToBase64(bytes);
    window.localStorage.setItem(SQLITE_FALLBACK_KEY, encoded);

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.state.cronogramas).toHaveLength(1);
    expect(result.state.cronogramas[0].favorite).toBe(false);
    expect(result.state.cronogramas[0].disciplines[0].name).toBe('Matemática');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBeNull();
    // A coluna foi persistida pelo ALTER TABLE, então uma nova leitura não falha.
    expect(loadState().state.cronogramas[0].favorite).toBe(false);
  });

  it('persiste alternância de favorite no round-trip', () => {
    const state = sampleState();
    const updated: AppState = {
      ...state,
      cronogramas: state.cronogramas.map((item) =>
        item.id === 'c2' ? { ...item, favorite: true } : item,
      ),
    };
    expect(saveState(updated)).toBe(true);
    expect(loadState().state.cronogramas.map((item) => item.favorite)).toEqual([true, true]);
  });

  it('normaliza preferência ausente em banco v2 para manual sem alterar dados nem schema', async () => {
    const original = sampleState();
    expect(saveState(original)).toBe(true);
    await rewriteStoredBlockTransitionMode(null);

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(result.state.blockTransitionMode).toBe('manual');
    expect(result.state.cronogramas).toEqual(original.cronogramas);
    expect(result.state.activeSession).toEqual(original.activeSession);
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBeNull();
  });

  it('normaliza preferência inválida em banco v2 para manual mantendo os dados', async () => {
    const original = sampleState();
    expect(saveState(original)).toBe(true);
    await rewriteStoredBlockTransitionMode('manual-invalido');

    const first = loadState();
    expect(first.warning).toBeNull();
    expect(first.state.blockTransitionMode).toBe('manual');
    expect(first.state.cronogramas).toEqual(original.cronogramas);
    expect(first.state.activeSession).toEqual(original.activeSession);

    expect(saveState({ ...original, blockTransitionMode: 'manual' })).toBe(true);
    const reloaded = loadState();
    expect(reloaded.state.blockTransitionMode).toBe('manual');
    expect(reloaded.state.cronogramas).toEqual(original.cronogramas);
  });

  it('inicia vazio e sem aviso quando não há dados salvos', () => {
    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.notice).toBeNull();
    expect(result.state).toEqual(createInitialState());
  });

  it('preserva banco corrompido em backup e inicia vazio com aviso em pt-BR', () => {
    const corrupted = btoa('isto não é um banco sqlite válido');
    window.localStorage.setItem(SQLITE_FALLBACK_KEY, corrupted);
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.notice).toBeNull();
    expect(result.warning).toBe(
      'Não foi possível ler os dados salvos neste navegador. Um backup foi preservado e o app foi iniciado vazio.',
    );
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBeTruthy();
  });

  it('preserva banco de versão desconhecida em backup e inicia vazio com aviso', async () => {
    const encoded = await storeSqliteWithUserVersion(99);
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toBe(
      'Os dados salvos usam uma versão de formato desconhecida. Um backup foi preservado e o app foi iniciado vazio.',
    );
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe(encoded);
  });

  it('retorna false quando não consegue salvar (ex.: cota excedida)', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      expect(saveState(createInitialState())).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('migração automática de dados legados v1 no carregamento', () => {
  it('migra v1 para "Meu cronograma", grava v3, preserva backup e notifica uma vez', () => {
    const raw = JSON.stringify(legacyV1State());
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.notice).toBe(MIGRATION_NOTICE);
    expect(result.state.schemaVersion).toBe(3);
    expect(result.state.blockTransitionMode).toBe('manual');
    expect(result.state.cronogramas).toHaveLength(1);

    const cronograma = result.state.cronogramas[0];
    expect(cronograma.name).toBe('Meu cronograma');
    expect(cronograma.disciplines).toHaveLength(1);
    expect(cronograma.disciplines[0].checklistCompleted).toBe(false);
    expect(cronograma.disciplines[0].subtopics[0].completed).toBe(false);
    expect(cronograma.scheduleEntries).toHaveLength(1);
    expect(cronograma.goals).toEqual([
      { id: 'g1', disciplineId: 'd1', targetMinutes: 600, deadline: '2026-12-31' },
    ]);
    expect(cronograma.sessions).toEqual([
      expect.objectContaining({
        id: 'r1',
        cronogramaId: cronograma.id,
        cronogramaName: 'Meu cronograma',
        subtopicName: 'Álgebra',
        focusSeconds: 900,
      }),
    ]);
    expect(result.state.activeSession).toMatchObject({
      id: 'legacy-session',
      cronogramaId: cronograma.id,
      cronogramaName: 'Meu cronograma',
      blocks: [
        expect.objectContaining({
          disciplineId: 'd1',
          subtopicId: 's1',
          focusSeconds: 1500,
        }),
        expect.objectContaining({
          disciplineId: 'd1',
          subtopicId: 's1',
          focusSeconds: 1500,
        }),
      ],
      heartbeatAt: NOW + 60_000,
    });

    expect(window.localStorage.getItem(LEGACY_V1_BACKUP_KEY)).toBe(raw);
    expect(window.localStorage.getItem(SQLITE_FALLBACK_KEY)).toBeTruthy();

    const reloaded = loadState();
    expect(reloaded.warning).toBeNull();
    expect(reloaded.notice).toBeNull();
    expect(reloaded.state).toEqual(result.state);
  });

  it('migra v1 sem sessão ativa', () => {
    const raw = JSON.stringify(legacyV1State({ activeSession: null }));
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);
    const result = loadState();
    expect(result.notice).toBe(MIGRATION_NOTICE);
    expect(result.state.activeSession).toBeNull();
    expect(result.state.cronogramas[0].name).toBe('Meu cronograma');
  });

  it('preserva JSON inválido v1 em backup e inicia vazio com aviso', () => {
    window.localStorage.setItem(STATE_STORAGE_KEY, '{json quebrado');
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toContain('Não foi possível ler os dados salvos');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe('{json quebrado');
    expect(window.localStorage.getItem(SQLITE_FALLBACK_KEY)).toBeNull();
  });

  it('preserva versão desconhecida v1 em backup e inicia vazio com aviso', () => {
    const raw = JSON.stringify({ ...legacyV1State(), schemaVersion: 99 });
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toContain('versão de formato desconhecida');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe(raw);
  });

  it('preserva estrutura inválida v1 em backup e inicia vazio com aviso', () => {
    const raw = JSON.stringify({ ...legacyV1State(), disciplines: 'inválido' });
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toContain('Não foi possível ler os dados salvos');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe(raw);
  });
});
