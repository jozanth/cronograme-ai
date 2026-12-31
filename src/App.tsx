import { useState } from 'react';
import { AppShell, type ShellSection } from './components/AppShell';
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentListIcon,
  Squares2x2Icon,
} from './components/icons';
import { ThemeToggle } from './components/ThemeToggle';
import { Alert } from './components/ui';
import { ChecklistScreen } from './screens/ChecklistScreen';
import { EstudarScreen } from './screens/EstudarScreen';
import { PainelScreen } from './screens/PainelScreen';
import { PlanejamentoScreen } from './screens/PlanejamentoScreen';
import { RegistrosScreen } from './screens/RegistrosScreen';
import { AppStoreProvider, useAppStore } from './state/store';

const SECTIONS: ShellSection[] = [
  {
    id: 'painel',
    label: 'Painel',
    title: 'Painel',
    icon: Squares2x2Icon,
  },
  {
    id: 'planejamento',
    label: 'Planejamento',
    title: 'Planejamento',
    icon: CalendarDaysIcon,
  },
  {
    id: 'checklists',
    label: 'Checklists',
    title: 'Checklists',
    icon: CheckCircleIcon,
  },
  {
    id: 'estudar',
    label: 'Estudar',
    title: 'Estudar',
    icon: ClockIcon,
  },
  {
    id: 'registros',
    label: 'Registros',
    title: 'Registros',
    icon: DocumentListIcon,
  },
];

const SECTION_DESCRIPTIONS: Record<string, string> = {
  painel:
    'Visão geral dos seus cronogramas, total estudado hoje e acesso rápido a cada planejamento.',
  planejamento:
    'Organize suas disciplinas, monte a grade semanal e defina metas de estudo.',
  checklists:
    'Marque os assuntos estudados por disciplina e acompanhe o percentual de conclusão.',
  estudar:
    'Escolha disciplinas do cronograma, configure o timer e registre suas sessões de estudo.',
  registros:
    'Acompanhe as horas líquidas por disciplina, o total do dia e o histórico de blocos.',
};

function AppContent() {
  const {
    warning,
    dismissWarning,
    notice,
    dismissNotice,
    navigation,
    navigate,
    selectedCronograma,
  } = useAppStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const current = SECTIONS.find((item) => item.id === navigation.view) ?? SECTIONS[0];
  const inContext = navigation.view !== 'painel' && selectedCronograma !== null;

  return (
    <AppShell
      sections={SECTIONS}
      current={current.id}
      onNavigate={navigate}
      contextLabel={
        inContext && selectedCronograma ? selectedCronograma.name : undefined
      }
      drawerOpen={drawerOpen}
      onDrawerOpenChange={setDrawerOpen}
      headerActions={<ThemeToggle />}
    >
      {warning ? (
        <Alert tone="warning" className="mb-6" onDismiss={dismissWarning}>
          {warning}
        </Alert>
      ) : null}

      {notice ? (
        <Alert tone="info" className="mb-6" onDismiss={dismissNotice}>
          {notice}
        </Alert>
      ) : null}

      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
          {current.title}
        </h1>
        {inContext && selectedCronograma ? (
          <p
            data-testid="cronograma-contexto"
            className="mt-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
          >
            Cronograma: {selectedCronograma.name}
          </p>
        ) : null}
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {SECTION_DESCRIPTIONS[current.id]}
        </p>
      </div>

      {current.id === 'painel' ? (
        <PainelScreen />
      ) : current.id === 'planejamento' ? (
        <PlanejamentoScreen />
      ) : current.id === 'checklists' ? (
        <ChecklistScreen />
      ) : current.id === 'estudar' ? (
        <EstudarScreen />
      ) : (
        <RegistrosScreen />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppStoreProvider>
      <AppContent />
    </AppStoreProvider>
  );
}
