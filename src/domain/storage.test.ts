import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  loadState,
  saveState,
  STATE_BACKUP_KEY,
  STATE_STORAGE_KEY,
} from './storage';
import { createInitialState, SCHEMA_VERSION, type AppState } from './types';

function sampleState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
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
    schedule: [
      {
        id: 'sched-1',
        dayOfWeek: 1,
        startMinutes: 8 * 60,
        endMinutes: 9 * 60,
        disciplineId: 'disc-1',
        subtopicId: 'sub-1',
      },
    ],
    goals: [{ id: 'goal-1', disciplineId: 'disc-1', targetMinutes: 600, deadline: '2026-12-31' }],
    records: [
      {
        id: 'rec-1',
        disciplineId: 'disc-1',
        disciplineName: 'Matemática',
        subtopicId: 'sub-1',
        subtopicName: 'Álgebra',
        localDate: '2026-12-22',
        startedAt: 1000,
        endedAt: 2000,
        focusSeconds: 1500,
        status: 'concluida',
      },
    ],
    activeSession: null,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('armazenamento local versionado', () => {
  it('faz round-trip completo do estado', () => {
    const state = sampleState();
    expect(saveState(state)).toBe(true);
    expect(window.localStorage.getItem(STATE_STORAGE_KEY)).toBe(JSON.stringify(state));

    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.state).toEqual(state);
  });

  it('inicia vazio e sem aviso quando não há dados salvos', () => {
    const result = loadState();
    expect(result.warning).toBeNull();
    expect(result.state).toEqual(createInitialState());
  });

  it('preserva JSON inválido em backup e inicia vazio com aviso em pt-BR', () => {
    window.localStorage.setItem(STATE_STORAGE_KEY, '{json quebrado');
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toContain('Não foi possível ler os dados salvos');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe('{json quebrado');
  });

  it('preserva versão desconhecida em backup e inicia vazio com aviso', () => {
    const raw = JSON.stringify({ ...createInitialState(), schemaVersion: 99 });
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toContain('versão de formato desconhecida');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe(raw);
  });

  it('preserva estrutura inválida em backup e inicia vazio com aviso', () => {
    const raw = JSON.stringify({ ...createInitialState(), disciplines: 'inválido' });
    window.localStorage.setItem(STATE_STORAGE_KEY, raw);
    const result = loadState();

    expect(result.state).toEqual(createInitialState());
    expect(result.warning).toContain('Não foi possível ler os dados salvos');
    expect(window.localStorage.getItem(STATE_BACKUP_KEY)).toBe(raw);
  });

  it('retorna false quando não consegue salvar (ex.: cota excedida)', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(saveState(createInitialState())).toBe(false);
    spy.mockRestore();
  });
});
