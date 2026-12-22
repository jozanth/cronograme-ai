import { useState } from 'react';
import { AppShell, type ShellSection } from './components/AppShell';
import { ClockIcon, CalendarDaysIcon, DocumentListIcon } from './components/icons';
import { ThemeToggle } from './components/ThemeToggle';
import { Alert } from './components/ui';
import { EstudarScreen } from './screens/EstudarScreen';
import { PlanejamentoScreen } from './screens/PlanejamentoScreen';
import { RegistrosScreen } from './screens/RegistrosScreen';
import { AppStoreProvider, useAppStore } from './state/store';

const SECTIONS: ShellSection[] = [
  {
    id: 'planejamento',
    label: 'Planejamento',
    title: 'Planejamento',
    icon: CalendarDaysIcon,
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
  planejamento:
    'Organize suas disciplinas, monte a grade semanal e defina metas de estudo.',
  estudar:
    'Escolha uma disciplina, configure o timer e registre suas sessões de estudo.',
  registros:
    'Acompanhe as horas líquidas por disciplina, o total do dia e o histórico de sessões.',
};

function AppContent() {
  const [section, setSection] = useState('planejamento');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { warning, dismissWarning } = useAppStore();

  const current = SECTIONS.find((item) => item.id === section) ?? SECTIONS[0];

  return (
    <AppShell
      sections={SECTIONS}
      current={current.id}
      onNavigate={setSection}
      drawerOpen={drawerOpen}
      onDrawerOpenChange={setDrawerOpen}
      headerActions={<ThemeToggle />}
    >
      {warning ? (
        <Alert tone="warning" className="mb-6" onDismiss={dismissWarning}>
          {warning}
        </Alert>
      ) : null}

      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
          {current.title}
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {SECTION_DESCRIPTIONS[current.id]}
        </p>
      </div>

      {current.id === 'planejamento' ? (
        <PlanejamentoScreen />
      ) : current.id === 'estudar' ? (
        <EstudarScreen onNavigate={setSection} />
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
