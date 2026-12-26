import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMER_PRESET,
  SCHEMA_VERSION,
  createInitialState,
} from './types';

describe('estado inicial do domínio', () => {
  it('inicia sem cronogramas, sem sessão ativa e com a versão 2 do esquema', () => {
    const state = createInitialState();

    expect(SCHEMA_VERSION).toBe(2);
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.cronogramas).toEqual([]);
    expect(state.activeSession).toBeNull();
    expect(state.blockTransitionMode).toBe('manual');
  });

  it('define valores padrão coerentes para o preset de timer', () => {
    expect(DEFAULT_TIMER_PRESET.focusMinutes).toBeGreaterThan(0);
    expect(DEFAULT_TIMER_PRESET.breakMinutes).toBeGreaterThan(0);
    expect(DEFAULT_TIMER_PRESET.pauses).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(DEFAULT_TIMER_PRESET.focusMinutes)).toBe(true);
    expect(Number.isInteger(DEFAULT_TIMER_PRESET.breakMinutes)).toBe(true);
    expect(Number.isInteger(DEFAULT_TIMER_PRESET.pauses)).toBe(true);
  });
});
