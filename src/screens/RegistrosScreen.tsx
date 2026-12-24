import { useState } from 'react';
import { BookOpenIcon, DocumentListIcon } from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  TextInput,
} from '../components/ui';
import {
  computeDisciplineTotals,
  dayTotalSeconds,
  sortRecordsNewestFirst,
} from '../domain/records';
import { formatDuration, formatLocalDate, formatTime, localDate } from '../domain/time';
import type { SessionRecord, SessionStatus } from '../domain/types';
import { useAppStore } from '../state/store';

function statusLabel(status: SessionStatus): string {
  return status === 'concluida' ? 'Concluída' : 'Interrompida';
}

function statusTone(status: SessionStatus): 'success' | 'warning' {
  return status === 'concluida' ? 'success' : 'warning';
}

function blockLabel(record: SessionRecord): string | null {
  return typeof record.blockIndex === 'number'
    ? `Bloco ${record.blockIndex + 1}`
    : null;
}

export function RegistrosScreen() {
  const { selectedCronograma } = useAppStore();
  const [selectedDate, setSelectedDate] = useState(() => localDate());

  if (!selectedCronograma) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<DocumentListIcon className="size-6" />}
          title="Nenhum cronograma selecionado"
          description="Selecione ou crie um cronograma no Painel para consultar os registros de estudo."
        />
      </Card>
    );
  }

  const cronograma = selectedCronograma;
  const today = localDate();
  const daySeconds = dayTotalSeconds(cronograma.sessions, selectedDate);
  const dayRecords = cronograma.sessions.filter(
    (record) => record.localDate === selectedDate,
  );
  const totalAccumulated = cronograma.sessions.reduce(
    (sum, record) => sum + Math.max(0, record.focusSeconds),
    0,
  );
  const disciplineTotals = computeDisciplineTotals(cronograma);
  const hasRemovedDisciplines = disciplineTotals.some((item) => item.removed);
  const history = sortRecordsNewestFirst(cronograma.sessions);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Resumo de horas líquidas"
          actions={<Badge tone="info">{cronograma.name}</Badge>}
        />
        <div className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,240px)_minmax(0,1fr)_minmax(0,1fr)] xl:items-end">
            <TextInput
              label="Data"
              id="records-date"
              type="date"
              value={selectedDate}
              onChange={(event) => {
                if (event.target.value) setSelectedDate(event.target.value);
              }}
            />
            <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
              <p className="text-sm text-gray-500 dark:text-gray-400">Total do dia</p>
              <p
                data-testid="day-total"
                className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white"
              >
                {formatDuration(daySeconds)}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {formatLocalDate(selectedDate)}
                {selectedDate === today ? ' · hoje' : ''}
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
              <p className="text-sm text-gray-500 dark:text-gray-400">Total acumulado</p>
              <p
                data-testid="accumulated-total"
                className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white"
              >
                {formatDuration(totalAccumulated)}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Todas as sessões deste cronograma
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => setSelectedDate(today)}
              disabled={selectedDate === today}
            >
              Mostrar hoje
            </Button>
            {dayRecords.length === 0 ? (
              <Alert tone="info" className="flex-1">
                Nenhuma sessão registrada em {formatLocalDate(selectedDate)}.
              </Alert>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {dayRecords.length}{' '}
                {dayRecords.length === 1 ? 'registro' : 'registros'} neste dia.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Totais por disciplina" />
        <div className="p-5">
          {disciplineTotals.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Cadastre disciplinas no Planejamento deste cronograma para acompanhar as horas
              líquidas acumuladas de cada uma.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {disciplineTotals.map((item) => (
                <li
                  key={item.disciplineId}
                  data-testid={`discipline-total-${item.disciplineId}`}
                  className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/60 px-4 py-3 dark:border-gray-800 dark:bg-white/[0.02]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                      {item.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {item.removed ? <Badge tone="neutral">Disciplina removida</Badge> : null}
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        Horas líquidas acumuladas
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 text-base font-semibold tabular-nums text-gray-900 dark:text-white">
                    {formatDuration(item.totalSeconds)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {hasRemovedDisciplines ? (
            <Alert tone="info" className="mt-4">
              <BookOpenIcon className="mr-1.5 inline size-4" />
              Os registros históricos são preservados mesmo quando a disciplina é removida do
              planejamento.
            </Alert>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Histórico de blocos"
          actions={
            <Badge tone="neutral">
              {history.length} {history.length === 1 ? 'registro' : 'registros'}
            </Badge>
          }
        />
        <div className="p-5">
          {history.length === 0 ? (
            <EmptyState
              icon={<DocumentListIcon className="size-6" />}
              title="Nenhum bloco registrado"
              description="Finalize uma sessão na tela Estudar para ver aqui o histórico de blocos e as horas líquidas por disciplina e por dia."
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <caption className="sr-only">
                    Blocos de foco registrados neste cronograma, do mais recente para o mais
                    antigo
                  </caption>
                  <thead>
                    <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Disciplina
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Subtópico
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Bloco
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Data e hora
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Tempo líquido
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {history.map((record) => {
                      const block = blockLabel(record);
                      return (
                        <tr key={record.id}>
                          <td className="py-3 pr-4 font-medium text-gray-900 dark:text-gray-100">
                            {record.disciplineName}
                          </td>
                          <td className="py-3 pr-4 text-gray-500 dark:text-gray-400">
                            {record.subtopicName ?? '—'}
                          </td>
                          <td className="py-3 pr-4 text-xs text-gray-500 dark:text-gray-400">
                            {block ?? '—'}
                          </td>
                          <td className="py-3 pr-4 tabular-nums text-gray-600 dark:text-gray-300">
                            <span className="block">{formatLocalDate(record.localDate)}</span>
                            <span className="block text-xs text-gray-500 dark:text-gray-400">
                              {formatTime(record.startedAt)}–{formatTime(record.endedAt)}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-medium tabular-nums text-gray-900 dark:text-gray-100">
                            {formatDuration(record.focusSeconds)}
                          </td>
                          <td className="py-3">
                            <Badge tone={statusTone(record.status)}>
                              {statusLabel(record.status)}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-3 md:hidden">
                {history.map((record) => (
                  <HistoryCard key={record.id} record={record} />
                ))}
              </ul>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

function HistoryCard({ record }: { record: SessionRecord }) {
  const block = blockLabel(record);
  return (
    <li className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-gray-900 dark:text-gray-100">
            {record.disciplineName}
          </p>
          {record.subtopicName ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{record.subtopicName}</p>
          ) : null}
          {block ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">{block}</p>
          ) : null}
        </div>
        <Badge tone={statusTone(record.status)}>{statusLabel(record.status)}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="text-gray-500 dark:text-gray-400">Data</dt>
          <dd className="mt-0.5 tabular-nums text-gray-700 dark:text-gray-200">
            {formatLocalDate(record.localDate)}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500 dark:text-gray-400">Horário</dt>
          <dd className="mt-0.5 tabular-nums text-gray-700 dark:text-gray-200">
            {formatTime(record.startedAt)}–{formatTime(record.endedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500 dark:text-gray-400">Tempo líquido</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-gray-900 dark:text-white">
            {formatDuration(record.focusSeconds)}
          </dd>
        </div>
      </dl>
    </li>
  );
}
