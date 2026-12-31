import { describe, expect, it } from 'vitest';
import {
  MIGRATION_NOTICE,
  migrateV1Snapshot,
  migrateV1State,
} from './migration';
import type { AppState } from './types';

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);

function legacyV1(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    disciplines: [
      {
        id: 'd1',
        name: 'Matemática',
        subtopicsEnabled: true,
        subtopics: [{ id: 's1', name: 'Álgebra' }],
        timerPreset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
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
    goals: [
      { id: 'g1', disciplineId: 'd1', targetMinutes: 600, deadline: '2026-12-31' },
      { id: 'g2', disciplineId: 'd1', targetMinutes: 120 },
    ],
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
      {
        id: 'r2',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: '2026-12-21',
        startedAt: 500,
        endedAt: 800,
        focusSeconds: 300,
        status: 'interrompida',
      },
    ],
    activeSession: null,
    ...overrides,
  };
}

describe('migração v1 → v2', () => {
  it('organiza dados v1 no cronograma "Meu cronograma" com registro e notificação', () => {
    const result = migrateV1State(legacyV1(), {
      cronogramaId: 'cron-new',
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.notice).toBe(MIGRATION_NOTICE);
    expect(result.notice).toContain('Meu cronograma');

    const timestamp = new Date(NOW).toISOString();
    const expected: AppState = {
      schemaVersion: 3,
      cronogramas: [
        {
          id: 'cron-new',
          name: 'Meu cronograma',
          favorite: false,
          createdAt: timestamp,
          updatedAt: timestamp,
          disciplines: [
            {
              id: 'd1',
              name: 'Matemática',
              subtopicsEnabled: true,
              subtopics: [{ id: 's1', name: 'Álgebra', completed: false }],
              checklistCompleted: false,
              timerPreset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
              createdAt: 1000,
              updatedAt: 2000,
            },
          ],
          scheduleEntries: legacyV1().schedule as never,
          goals: [
            { id: 'g1', disciplineId: 'd1', targetMinutes: 600, deadline: '2026-12-31' },
            { id: 'g2', disciplineId: 'd1', targetMinutes: 120 },
          ],
          sessions: [
            {
              id: 'r1',
              cronogramaId: 'cron-new',
              cronogramaName: 'Meu cronograma',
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
            {
              id: 'r2',
              cronogramaId: 'cron-new',
              cronogramaName: 'Meu cronograma',
              disciplineId: 'd1',
              disciplineName: 'Matemática',
              localDate: '2026-12-21',
              startedAt: 500,
              endedAt: 800,
              focusSeconds: 300,
              status: 'interrompida',
            },
          ],
        },
      ],
      activeSession: null,
      blockTransitionMode: 'manual',
    };
    expect(result.state).toEqual(expected);
  });

  it('converte snapshot ativo v1 em sessão interrompida v2 com blocos', () => {
    const v1Snapshot = {
      id: 'session-1',
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      localDate: '2026-12-22',
      startedAt: 1000,
      preset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
      phases: ['foco', 'intervalo', 'foco', 'intervalo', 'foco'],
      phaseIndex: 2,
      phaseSeconds: 1800,
      phaseStartedAt: 7000,
      focusSeconds: 1800,
      frozenAt: null,
      heartbeatAt: 9000,
    };
    const result = migrateV1State(legacyV1({ activeSession: v1Snapshot }), {
      cronogramaId: 'cron-new',
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.state.activeSession).toMatchObject({
      id: 'session-1',
      cronogramaId: 'cron-new',
      cronogramaName: 'Meu cronograma',
      localDate: '2026-12-22',
      startedAt: 1000,
      preset: { focusMinutes: 30, breakMinutes: 5, pauses: 2 },
      breakSeconds: 300,
      phase: 'foco',
      blockIndex: 1,
      phaseStartedAt: 7000,
      focusSeconds: 1800,
      frozenAt: null,
      heartbeatAt: 9000,
      finished: false,
    });
    expect(result.state.activeSession?.blocks).toHaveLength(3);
    expect(result.state.activeSession?.blocks[0]).toEqual({
      disciplineId: 'd1',
      disciplineName: 'Matemática',
      subtopicId: 's1',
      subtopicName: 'Álgebra',
      focusSeconds: 1800,
    });
  });

  it('migra snapshot v1 durante intervalo e já finalizado', () => {
    const duringBreak = migrateV1Snapshot(
      {
        id: 's',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: '2026-12-22',
        startedAt: 1,
        preset: { focusMinutes: 1, breakMinutes: 2, pauses: 1 },
        phases: ['foco', 'intervalo', 'foco'],
        phaseIndex: 1,
        phaseSeconds: 60,
        phaseStartedAt: 60000,
        focusSeconds: 60,
        frozenAt: 5000,
        heartbeatAt: 70000,
      },
      'c1',
      'Faculdade',
    );
    expect(duringBreak.blocks).toHaveLength(2);
    expect(duringBreak.phase).toBe('intervalo');
    expect(duringBreak.blockIndex).toBe(0);
    expect(duringBreak.breakSeconds).toBe(120);
    expect(duringBreak.frozenAt).toBe(5000);
    expect(duringBreak.finished).toBe(false);

    const finished = migrateV1Snapshot(
      {
        id: 's2',
        disciplineId: 'd1',
        disciplineName: 'Matemática',
        localDate: '2026-12-22',
        startedAt: 1,
        preset: { focusMinutes: 1, breakMinutes: 1, pauses: 0 },
        phases: ['foco'],
        phaseIndex: 1,
        phaseSeconds: 60,
        phaseStartedAt: 60000,
        focusSeconds: 60,
        frozenAt: null,
        heartbeatAt: 60000,
      },
      'c1',
      'Faculdade',
    );
    expect(finished.finished).toBe(true);
    expect(finished.blockIndex).toBe(0);
    expect(finished.blocks).toHaveLength(1);
  });

  it('rejeita versão diferente de 1 e estruturas inválidas', () => {
    expect(migrateV1State({ ...legacyV1(), schemaVersion: 2 })).toEqual({
      ok: false,
      error: 'corrupted',
    });
    expect(migrateV1State({ ...legacyV1(), disciplines: 'x' })).toEqual({
      ok: false,
      error: 'corrupted',
    });
    expect(
      migrateV1State({
        ...legacyV1(),
        goals: [{ id: 'g', disciplineId: 'd1', targetMinutes: 'muito' }],
      }),
    ).toEqual({ ok: false, error: 'corrupted' });
    expect(
      migrateV1State({
        ...legacyV1(),
        records: [{ ...(legacyV1().records as Array<Record<string, unknown>>)[0], status: 'x' }],
      }),
    ).toEqual({ ok: false, error: 'corrupted' });
    expect(
      migrateV1State({
        ...legacyV1(),
        activeSession: { id: 'incompleto' },
      }),
    ).toEqual({ ok: false, error: 'corrupted' });
    expect(migrateV1State(null)).toEqual({ ok: false, error: 'corrupted' });
  });

  it('gera ID novo quando não informado', () => {
    const result = migrateV1State(legacyV1(), { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.cronogramas[0].id).toMatch(/^cron_/);
    expect(result.state.cronogramas[0].favorite).toBe(false);
  });

  it('inicia cronograma migrado como não favorito mesmo com campo legado inesperado', () => {
    const result = migrateV1State(
      legacyV1({ favorite: true, cronogramas: [{ favorite: true }] }),
      { cronogramaId: 'cron-new', now: NOW },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.cronogramas).toHaveLength(1);
    expect(result.state.cronogramas[0].favorite).toBe(false);
  });
});
