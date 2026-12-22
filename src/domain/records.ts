import type { AppState, Goal, SessionRecord } from './types';

/** Total líquido acumulado de uma disciplina (inclui disciplinas removidas). */
export interface DisciplineTotal {
  disciplineId: string;
  name: string;
  totalSeconds: number;
  removed: boolean;
}

/**
 * Agrupa o foco líquido de todos os registros por disciplina. Disciplinas
 * cadastradas aparecem mesmo sem sessões (zero); disciplinas removidas usam o
 * nome do snapshot mais recente e permanecem no histórico.
 */
export function computeDisciplineTotals(
  state: Pick<AppState, 'disciplines' | 'records'>,
): DisciplineTotal[] {
  const totals = new Map<string, DisciplineTotal>();
  for (const discipline of state.disciplines) {
    totals.set(discipline.id, {
      disciplineId: discipline.id,
      name: discipline.name,
      totalSeconds: 0,
      removed: false,
    });
  }

  const latestNameForRemoved = new Map<string, { startedAt: number; name: string }>();
  for (const record of state.records) {
    const seconds = Math.max(0, record.focusSeconds);
    let entry = totals.get(record.disciplineId);
    if (!entry) {
      entry = {
        disciplineId: record.disciplineId,
        name: record.disciplineName,
        totalSeconds: 0,
        removed: true,
      };
      totals.set(record.disciplineId, entry);
    }
    entry.totalSeconds += seconds;

    if (entry.removed) {
      const previous = latestNameForRemoved.get(record.disciplineId);
      if (!previous || record.startedAt >= previous.startedAt) {
        latestNameForRemoved.set(record.disciplineId, {
          startedAt: record.startedAt,
          name: record.disciplineName,
        });
      }
    }
  }

  const result = Array.from(totals.values()).map((entry) => {
    if (!entry.removed) return entry;
    const latest = latestNameForRemoved.get(entry.disciplineId);
    return latest ? { ...entry, name: latest.name } : entry;
  });

  return result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Segundos líquidos de uma disciplina específica (histórico completo). */
export function totalSecondsForDiscipline(
  state: Pick<AppState, 'records'>,
  disciplineId: string,
): number {
  return state.records.reduce(
    (sum, record) =>
      record.disciplineId === disciplineId ? sum + Math.max(0, record.focusSeconds) : sum,
    0,
  );
}

/** Total líquido geral de um dia calendário local (`YYYY-MM-DD`). */
export function dayTotalSeconds(
  records: SessionRecord[],
  localDateValue: string,
): number {
  return records.reduce(
    (sum, record) =>
      record.localDate === localDateValue ? sum + Math.max(0, record.focusSeconds) : sum,
    0,
  );
}

/** Histórico ordenado do mais recente para o mais antigo. */
export function sortRecordsNewestFirst(records: SessionRecord[]): SessionRecord[] {
  return [...records].sort((a, b) => {
    if (b.endedAt !== a.endedAt) return b.endedAt - a.endedAt;
    return b.startedAt - a.startedAt;
  });
}

export type GoalStatus = 'atingida' | 'vencida' | 'em-andamento' | 'no-prazo';

export interface GoalProgress {
  status: GoalStatus;
  achieved: boolean;
  overdue: boolean;
  targetSeconds: number | null;
  totalSeconds: number;
  /** Percentual 0..100 quando há carga horária alvo; 0 sem carga alvo. */
  percent: number;
  deadline: string | null;
}

/**
 * Estado de uma meta: atingida (quando há carga alvo e o total a alcança),
 * vencida (prazo anterior à data local atual e carga não atingida),
 * em andamento (com carga e prazo em dia) ou no prazo (somente prazo).
 */
export function getGoalProgress(
  goal: Goal,
  totalSeconds: number,
  todayLocalDate: string,
): GoalProgress {
  const safeTotal = Math.max(0, totalSeconds);
  const targetSeconds =
    typeof goal.targetMinutes === 'number' ? goal.targetMinutes * 60 : null;
  const deadline = goal.deadline ?? null;
  const achieved = targetSeconds !== null && safeTotal >= targetSeconds;
  const overdue =
    deadline !== null && todayLocalDate > deadline && !achieved;

  let status: GoalStatus;
  if (achieved) {
    status = 'atingida';
  } else if (overdue) {
    status = 'vencida';
  } else if (targetSeconds !== null) {
    status = 'em-andamento';
  } else {
    status = 'no-prazo';
  }

  const percent =
    targetSeconds !== null && targetSeconds > 0
      ? Math.min(100, (safeTotal / targetSeconds) * 100)
      : 0;

  return {
    status,
    achieved,
    overdue,
    targetSeconds,
    totalSeconds: safeTotal,
    percent,
    deadline,
  };
}

/** Rótulo em pt-BR do estado da meta. */
export function goalStatusLabel(status: GoalStatus): string {
  switch (status) {
    case 'atingida':
      return 'Atingida';
    case 'vencida':
      return 'Prazo vencido';
    case 'em-andamento':
      return 'Em andamento';
    case 'no-prazo':
      return 'No prazo';
  }
}
