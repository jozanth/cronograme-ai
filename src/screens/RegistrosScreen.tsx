import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ConfirmDialog, SuccessDialog } from '../components/Dialog';
import { BookOpenIcon, DocumentListIcon, TrashIcon } from '../components/icons';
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
  selectedRecordsSummary,
  sortRecordsNewestFirst,
} from '../domain/records';
import { formatDuration, formatLocalDate, formatTime, localDate } from '../domain/time';
import type { SessionRecord, SessionStatus } from '../domain/types';
import { useAppStore } from '../state/store';

const SELECTION_CHECKBOX_CLASS =
  'size-5 shrink-0 rounded border-gray-300 accent-brand-500 dark:border-gray-600';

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

function recordSelectionLabel(record: SessionRecord): string {
  const block = blockLabel(record);
  const parts = [
    record.disciplineName,
    formatLocalDate(record.localDate),
    `${formatTime(record.startedAt)}–${formatTime(record.endedAt)}`,
  ];
  if (block) parts.push(block);
  return `Selecionar registro: ${parts.join(', ')}`;
}

function HistoryCard({
  record,
  selected,
  onToggle,
}: {
  record: SessionRecord;
  selected: boolean;
  onToggle: (checked: boolean) => void;
}) {
  const block = blockLabel(record);
  return (
    <li className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={(event) => onToggle(event.target.checked)}
          aria-label={recordSelectionLabel(record)}
          className={`mt-1 ${SELECTION_CHECKBOX_CLASS}`}
        />
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-gray-900 dark:text-gray-100">
              {record.disciplineName}
            </p>
            {record.subtopicName ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {record.subtopicName}
              </p>
            ) : null}
            {block ? (
              <p className="text-xs text-gray-500 dark:text-gray-400">{block}</p>
            ) : null}
          </div>
          <Badge tone={statusTone(record.status)}>{statusLabel(record.status)}</Badge>
        </div>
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

export function RegistrosScreen() {
  const { selectedCronograma, removeRecords } = useAppStore();
  const [selectedDate, setSelectedDate] = useState(() => localDate());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removedSummary, setRemovedSummary] = useState<{
    count: number;
    totalSeconds: number;
  } | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const cronogramaId = selectedCronograma?.id;
  const history = selectedCronograma
    ? sortRecordsNewestFirst(selectedCronograma.sessions)
    : [];

  // A seleção pertence ao cronograma atual: trocar de cronograma limpa tudo.
  useEffect(() => {
    setSelectedIds(new Set());
    setConfirmOpen(false);
    setRemovedSummary(null);
  }, [cronogramaId]);

  const activeSelectedIds = new Set(
    history.filter((record) => selectedIds.has(record.id)).map((record) => record.id),
  );
  const selectedCount = activeSelectedIds.size;
  const allSelected = history.length > 0 && selectedCount === history.length;
  const someSelected = selectedCount > 0 && selectedCount < history.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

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

  const selectedRecordIds = history
    .filter((record) => activeSelectedIds.has(record.id))
    .map((record) => record.id);
  const selectionSummary = selectedRecordsSummary(cronograma, selectedRecordIds);
  const confirmTitle =
    selectionSummary.count === 1 ? 'Excluir registro' : 'Excluir registros';

  const toggleRecord = (recordId: string, checked: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(
        history
          .filter((record) => previous.has(record.id))
          .map((record) => record.id),
      );
      if (checked) next.add(recordId);
      else next.delete(recordId);
      return next;
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(history.map((record) => record.id)) : new Set());
  };

  const handleConfirmRemove = () => {
    const ids = selectedRecordIds;
    const summary = selectionSummary;
    const result = removeRecords(cronograma.id, ids);
    setConfirmOpen(false);
    if (!result.ok) return;
    setSelectedIds(new Set());
    if (summary.count > 0) setRemovedSummary(summary);
  };

  const focusFallback = () => document.getElementById('records-date');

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
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50/60 px-4 py-3 dark:border-gray-800 dark:bg-white/[0.02]">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={(event: ChangeEvent<HTMLInputElement>) =>
                        toggleAll(event.target.checked)
                      }
                      className={SELECTION_CHECKBOX_CLASS}
                    />
                    <span>Selecionar todos</span>
                  </label>
                  <span
                    data-testid="selection-count"
                    aria-live="polite"
                    className="text-sm text-gray-600 dark:text-gray-300"
                  >
                    {selectedCount}{' '}
                    {selectedCount === 1 ? 'selecionado' : 'selecionados'}
                  </span>
                </div>
                <Button
                  variant="danger"
                  disabled={selectedCount === 0}
                  onClick={() => setConfirmOpen(true)}
                >
                  <TrashIcon className="size-4" />
                  Excluir selecionados
                </Button>
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <caption className="sr-only">
                    Blocos de foco registrados neste cronograma, do mais recente para o mais
                    antigo
                  </caption>
                  <thead>
                    <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                      <th scope="col" className="w-10 py-2 pr-4 font-medium">
                        <span className="sr-only">Selecionar</span>
                      </th>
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
                          <td className="py-3 pr-4">
                            <input
                              type="checkbox"
                              checked={activeSelectedIds.has(record.id)}
                              onChange={(event) =>
                                toggleRecord(record.id, event.target.checked)
                              }
                              aria-label={recordSelectionLabel(record)}
                              className={SELECTION_CHECKBOX_CLASS}
                            />
                          </td>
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

              <ul
                data-testid="history-mobile-list"
                className="space-y-3 md:hidden"
              >
                {history.map((record) => (
                  <HistoryCard
                    key={record.id}
                    record={record}
                    selected={activeSelectedIds.has(record.id)}
                    onToggle={(checked) => toggleRecord(record.id, checked)}
                  />
                ))}
              </ul>
            </>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={confirmTitle}
        confirmLabel="Excluir"
        onConfirm={handleConfirmRemove}
        onCancel={() => setConfirmOpen(false)}
        returnFocusTo={focusFallback}
      >
        <p>
          Tem certeza de que deseja excluir{' '}
          {selectionSummary.count === 1 ? 'este registro' : 'estes registros'}?
        </p>
        <p className="mt-2">
          Serão excluídos permanentemente{' '}
          {selectionSummary.count === 1
            ? '1 registro'
            : `${selectionSummary.count} registros`}
          , totalizando {formatDuration(selectionSummary.totalSeconds)} de tempo líquido. Os
          totais do dia, o total acumulado, os totais por disciplina, o progresso das metas
          e o total consolidado do painel serão recalculados. Esta ação não pode ser
          desfeita.
        </p>
      </ConfirmDialog>

      <SuccessDialog
        open={removedSummary !== null}
        title={
          removedSummary?.count === 1 ? 'Registro excluído' : 'Registros excluídos'
        }
        onClose={() => setRemovedSummary(null)}
        returnFocusTo={focusFallback}
      >
        {removedSummary ? (
          <>
            <p>
              {removedSummary.count === 1
                ? '1 registro foi excluído permanentemente.'
                : `${removedSummary.count} registros foram excluídos permanentemente.`}
            </p>
            <p className="mt-2">
              Tempo líquido removido: {formatDuration(removedSummary.totalSeconds)}. Os
              totais do dia, o total acumulado, os totais por disciplina, o progresso das
              metas e o total consolidado do painel já foram recalculados.
            </p>
          </>
        ) : null}
      </SuccessDialog>
    </div>
  );
}
