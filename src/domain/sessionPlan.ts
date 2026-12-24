import type { DomainResult } from './planning';
import { dayOfWeekLabel } from './time';
import type { Cronograma, DayOfWeek, SessionBlockPlan } from './types';

export type ManualOrganization = 'alternar' | 'uma-por-vez';

export interface ManualSelection {
  disciplineId: string;
  subtopicId?: string;
}

export interface ManualPlanInput {
  selections: ManualSelection[];
  organization: ManualOrganization;
  pauses: number;
  focusMinutes: number;
}

function isInteger(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value);
}

/**
 * Monta os blocos de foco de uma sessão manual conforme a ordem das
 * disciplinas escolhidas, o subtópico opcional e a organização dos blocos.
 */
export function buildManualBlocks(
  cronograma: Cronograma,
  input: ManualPlanInput,
): DomainResult<SessionBlockPlan[]> {
  const { selections } = input;
  if (selections.length === 0) {
    return { ok: false, error: 'Selecione ao menos uma disciplina para estudar.' };
  }
  if (!isInteger(input.pauses) || input.pauses < 0) {
    return { ok: false, error: 'Informe uma quantidade de pausas inteira maior ou igual a zero.' };
  }
  if (!isInteger(input.focusMinutes) || input.focusMinutes < 1) {
    return { ok: false, error: 'Informe uma duração de foco inteira de pelo menos 1 minuto.' };
  }

  const totalBlocks = input.pauses + 1;
  const disciplineCount = selections.length;
  if (totalBlocks < disciplineCount) {
    return {
      ok: false,
      error: `Há ${disciplineCount} disciplinas selecionadas, mas apenas ${totalBlocks} ${
        totalBlocks === 1 ? 'bloco de foco' : 'blocos de foco'
      }. Aumente a quantidade de pausas ou remova disciplinas.`,
    };
  }

  const seen = new Set<string>();
  const resolved = new Map<string, SessionBlockPlan>();
  for (const selection of selections) {
    if (!selection.disciplineId || seen.has(selection.disciplineId)) {
      return { ok: false, error: 'Cada disciplina deve ser selecionada uma única vez.' };
    }
    seen.add(selection.disciplineId);
    const discipline = cronograma.disciplines.find(
      (item) => item.id === selection.disciplineId,
    );
    if (!discipline) {
      return { ok: false, error: 'Selecione apenas disciplinas do cronograma selecionado.' };
    }
    const plan: SessionBlockPlan = {
      disciplineId: discipline.id,
      disciplineName: discipline.name,
      focusSeconds: input.focusMinutes * 60,
    };
    if (selection.subtopicId) {
      const subtopic = discipline.subtopics.find((item) => item.id === selection.subtopicId);
      if (!subtopic) {
        return {
          ok: false,
          error: 'Selecione um subtópico válido da disciplina escolhida.',
        };
      }
      plan.subtopicId = subtopic.id;
      plan.subtopicName = subtopic.name;
    }
    resolved.set(discipline.id, plan);
  }

  const order: ManualSelection[] = [];
  if (input.organization === 'alternar') {
    for (let index = 0; index < totalBlocks; index += 1) {
      order.push(selections[index % disciplineCount]);
    }
  } else {
    const base = Math.floor(totalBlocks / disciplineCount);
    const remainder = totalBlocks % disciplineCount;
    for (let disciplineIndex = 0; disciplineIndex < disciplineCount; disciplineIndex += 1) {
      const count = base + (disciplineIndex < remainder ? 1 : 0);
      for (let repetition = 0; repetition < count; repetition += 1) {
        order.push(selections[disciplineIndex]);
      }
    }
  }

  return {
    ok: true,
    value: order.map((selection) => ({
      ...resolved.get(selection.disciplineId)!,
    })),
  };
}

/** Ordena entradas do dia pelo início e converte cada uma em bloco de foco. */
export function buildGradeDayBlocks(
  cronograma: Cronograma,
  dayOfWeek: number,
): DomainResult<SessionBlockPlan[]> {
  if (!isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    return { ok: false, error: 'Selecione um dia da semana válido.' };
  }
  const entries = cronograma.scheduleEntries
    .filter((entry) => entry.dayOfWeek === (dayOfWeek as DayOfWeek))
    .sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
      if (a.endMinutes !== b.endMinutes) return a.endMinutes - b.endMinutes;
      return a.id.localeCompare(b.id);
    });

  if (entries.length === 0) {
    return {
      ok: false,
      error: `Nenhum horário na grade para ${dayOfWeekLabel(dayOfWeek)}. Cadastre horários no Planejamento.`,
    };
  }

  const blocks: SessionBlockPlan[] = [];
  for (const entry of entries) {
    const discipline = cronograma.disciplines.find(
      (item) => item.id === entry.disciplineId,
    );
    if (!discipline) {
      return { ok: false, error: 'A grade contém uma disciplina que não existe no cronograma.' };
    }
    const durationSeconds = (entry.endMinutes - entry.startMinutes) * 60;
    if (durationSeconds <= 0) {
      return { ok: false, error: 'A grade contém um horário inválido.' };
    }
    const block: SessionBlockPlan = {
      disciplineId: discipline.id,
      disciplineName: discipline.name,
      focusSeconds: durationSeconds,
    };
    if (entry.subtopicId) {
      const subtopic = discipline.subtopics.find((item) => item.id === entry.subtopicId);
      if (subtopic) {
        block.subtopicId = subtopic.id;
        block.subtopicName = subtopic.name;
      }
    }
    blocks.push(block);
  }
  return { ok: true, value: blocks };
}

export interface BreakValidation {
  valid: boolean;
  error: string | null;
  breakMinutes: number | null;
}

/** Valida o campo de intervalo (minutos inteiros >= 1) do modo Dia da grade. */
export function validateGradeBreakMinutes(value: number | string): BreakValidation {
  let parsed: number | null = null;
  if (typeof value === 'number') {
    parsed = Number.isFinite(value) && Number.isInteger(value) ? value : null;
  } else if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    const numberValue = Number(value.trim());
    parsed = Number.isInteger(numberValue) ? numberValue : null;
  }
  if (parsed === null || parsed < 1) {
    return {
      valid: false,
      error: 'Informe uma duração de intervalo inteira de pelo menos 1 minuto.',
      breakMinutes: null,
    };
  }
  return { valid: true, error: null, breakMinutes: parsed };
}

/** Quantidade automática de pausas do modo Dia da grade: blocos - 1. */
export function gradeDayPauses(blockCount: number): number {
  return Math.max(0, blockCount - 1);
}
