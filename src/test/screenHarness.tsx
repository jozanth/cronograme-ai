import { useEffect, useRef, type ReactNode } from 'react';
import { useAppStore, type AppView } from '../state/store';

interface ScreenBootProps {
  cronogramaId?: string;
  view?: AppView;
  children: ReactNode;
}

/**
 * Seleciona o cronograma e a seção no store antes de exibir a tela nos testes
 * de tela isolados, reproduzindo o fluxo real de seleção no Painel.
 */
export function ScreenBoot({ cronogramaId, view, children }: ScreenBootProps) {
  const { selectCronograma, navigate, navigation } = useAppStore();
  const selectBooted = useRef(false);
  const viewBooted = useRef(false);

  useEffect(() => {
    if (selectBooted.current) return;
    selectBooted.current = true;
    if (cronogramaId) selectCronograma(cronogramaId);
  }, [cronogramaId, selectCronograma]);

  useEffect(() => {
    if (viewBooted.current) return;
    if (!cronogramaId || !view || view === 'planejamento') return;
    if (navigation.selectedCronogramaId !== cronogramaId) return;
    viewBooted.current = true;
    if (navigation.view !== view) navigate(view);
  }, [cronogramaId, view, navigation.selectedCronogramaId, navigation.view, navigate]);

  return (
    <>
      {children}
      <output data-testid="test-view" hidden>
        {navigation.view}
      </output>
    </>
  );
}
