import type { DomainResult } from './planning';
import type { AppState, Cronograma, Goal, SessionRecord } from './types';

/** Total líquido acumulado de uma disciplina (inclui disciplinas removidas). */
export interface DisciplineTotal {
  disciplineId: string;
  name: string;
  totalSeconds: number;
  removed: boolean;
}

/**
 * Agrupa o foco líquido de todos os registros do cronograma por disciplina.
 * Disciplinas cadastradas aparecem mesmo sem sessões (zero); disciplinas
 * removidas usam o nome do snapshot mais recente e permanecem no histórico.
 */
export function computeDisciplineTotals(
  cronograma: Pick<Cronograma, 'disciplines' | 'sessions'>,
): DisciplineTotal[] {
  const totals = new Map<string, DisciplineTotal>();
  for (const discipline of cronograma.disciplines) {
    totals.set(discipline.id, {
      disciplineId: discipline.id,
      name: discipline.name,
      totalSeconds: 0,
      removed: false,
    });
  }

  const latestNameForRemoved = new Map<string, { startedAt: number; name: string }>();
  for (const record of cronograma.sessions) {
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

/** Segundos líquidos de uma disciplina específica no cronograma. */
export function totalSecondsForDiscipline(
  cronograma: Pick<Cronograma, 'sessions'>,
  disciplineId: string,
): number {
  return cronograma.sessions.reduce(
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
    if (b.startedAt !== a.startedAt) return b.startedAt - a.startedAt;
    const aBlock = a.blockIndex ?? -1;
    const bBlock = b.blockIndex ?? -1;
    if (bBlock !== aBlock) return bBlock - aBlock;
    return b.id.localeCompare(a.id);
  });
}

/**
 * Segundos líquidos acumulados dentro do escopo da meta:
 * - disciplina inteira (sem subtopicIds): todos os registros da disciplina;
 * - subtópicos: apenas registros cujo subtopicId está no escopo.
 */
export function goalScopeSeconds(
  goal: Goal,
  records: SessionRecord[],
): number {
  const scope = goal.subtopicIds && goal.subtopicIds.length > 0 ? new Set(goal.subtopicIds) : null;
  return records.reduce((sum, record) => {
    if (record.disciplineId !== goal.disciplineId) return sum;
    if (scope && (!record.subtopicId || !scope.has(record.subtopicId))) return sum;
    return sum + Math.max(0, record.focusSeconds);
  }, 0);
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

/** Resumo de um cronograma exibido no Painel. */
export interface CronogramaSummary {
  todaySeconds: number;
  totalSeconds: number;
  /** Quantidade de metas que possuem carga horária alvo. */
  goalsWithTarget: number;
  /** Quantidade das metas com carga horária já atingidas. */
  achievedGoals: number;
}

/** Calcula o resumo de um cronograma para o dia local informado. */
export function panelSummary(cronograma: Cronograma, todayLocalDate: string): CronogramaSummary {
  const todaySeconds = dayTotalSeconds(cronograma.sessions, todayLocalDate);
  const totalSeconds = cronograma.sessions.reduce(
    (sum, record) => sum + Math.max(0, record.focusSeconds),
    0,
  );
  const goalsWithTarget = cronograma.goals.filter(
    (goal) => typeof goal.targetMinutes === 'number',
  );
  const achievedGoals = goalsWithTarget.filter(
    (goal) =>
      getGoalProgress(goal, goalScopeSeconds(goal, cronograma.sessions), todayLocalDate)
        .achieved,
  ).length;
  return {
    todaySeconds,
    totalSeconds,
    goalsWithTarget: goalsWithTarget.length,
    achievedGoals,
  };
}

/** Soma consolidada das horas líquidas do dia local entre todos os cronogramas. */
export function combinedDayTotal(
  state: Pick<AppState, 'cronogramas'>,
  todayLocalDate: string,
): number {
  return state.cronogramas.reduce(
    (sum, cronograma) => sum + dayTotalSeconds(cronograma.sessions, todayLocalDate),
    0,
  );
}

export interface SelectedRecordsSummary {
  count: number;
  totalSeconds: number;
}

/**
 * Resumo dos registros selecionados (existentes no cronograma) para o texto de
 * confirmação da exclusão: quantidade e tempo líquido total em segundos.
 */
export function selectedRecordsSummary(
  cronograma: Pick<Cronograma, 'sessions'>,
  recordIds: string[],
): SelectedRecordsSummary {
  const ids = new Set(recordIds);
  let count = 0;
  let totalSeconds = 0;
  for (const record of cronograma.sessions) {
    if (!ids.has(record.id)) continue;
    count += 1;
    totalSeconds += Math.max(0, record.focusSeconds);
  }
  return { count, totalSeconds };
}

/**
 * Remove do cronograma apenas os registros cujos ids estão na lista,
 * preservando os demais blocos (inclusive da mesma sessão). IDs inexistentes
 * são ignorados; totais e metas são derivados de sessions e recalculados.
 */
export function removeSessionRecords(
  cronograma: Cronograma,
  recordIds: string[],
): DomainResult<Cronograma> {
  const ids = new Set(recordIds);
  return {
    ok: true,
    value: {
      ...cronograma,
      sessions: cronograma.sessions.filter((record) => !ids.has(record.id)),
    },
  };
}
