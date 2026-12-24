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

function sampleState(): AppState {
  const c1 = {
    id: 'c1',
    name: 'Faculdade',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    disciplines: [
      {
        id: 'disc-1',
        name: 'Matemática',
        subtopicsEnabled: true,
        subtopics: [{ id: 'sub-1', name: 'Álgebra' }],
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
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    disciplines: [
      {
        id: 'disc-1',
        name: 'Matemática',
        subtopicsEnabled: false,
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

describe('armazenamento local SQLite v2', () => {
  it('faz round-trip completo com cronogramas, metas, registros e sessão ativa', () => {
    const state = sampleState();
    expect(saveState(state)).toBe(true);
    expect(window.localStorage.getItem(SQLITE_FALLBACK_KEY)).toBeTruthy();
    expect(window.localStorage.getItem(STATE_STORAGE_KEY)).toBeNull();

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.notice).toBeNull();
    expect(result.state).toEqual(state);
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
  it('migra v1 para "Meu cronograma", grava v2, preserva backup e notifica uma vez', () => {
    const raw = JSON.stringify(legacyV1State());
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.notice).toBe(MIGRATION_NOTICE);
    expect(result.state.schemaVersion).toBe(2);
    expect(result.state.cronogramas).toHaveLength(1);

    const cronograma = result.state.cronogramas[0];
    expect(cronograma.name).toBe('Meu cronograma');
    expect(cronograma.disciplines).toHaveLength(1);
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
