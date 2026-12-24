import { useEffect, type ReactNode } from 'react';
import { BarsIcon, CalendarDaysIcon, XMarkIcon } from './icons';
import { cn } from './ui';

export interface ShellSection {
  id: string;
  /** Rótulo do item na barra lateral. */
  label: string;
  /** Título da seção exibido no cabeçalho e no conteúdo. */
  title: string;
  icon: (props: { className?: string }) => ReactNode;
}

interface AppShellProps {
  sections: ShellSection[];
  current: string;
  onNavigate: (sectionId: string) => void;
  /** Nome do cronograma selecionado exibido no cabeçalho quando em contexto. */
  contextLabel?: string;
  /** Controles extras do cabeçalho (ex.: alternância de tema). */
  headerActions?: ReactNode;
  /** Indica se a gaveta do celular está aberta. */
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/** Shell responsivo no estilo TailAdmin: barra lateral, cabeçalho fixo e conteúdo. */
export function AppShell({
  sections,
  current,
  onNavigate,
  contextLabel,
  headerActions,
  drawerOpen,
  onDrawerOpenChange,
  children,
}: AppShellProps) {
  const currentSection =
    sections.find((s) => s.id === current) ?? sections[0];

  // Fecha a gaveta com Esc.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDrawerOpenChange(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, onDrawerOpenChange]);

  const navigate = (sectionId: string) => {
    onNavigate(sectionId);
    onDrawerOpenChange(false);
  };

  return (
    <div className="min-h-screen">
      <a
        href="#conteudo"
        className="sr-only z-60 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      {/* Fundo escurecido atrás da gaveta no celular */}
      {drawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => onDrawerOpenChange(false)}
          className="fixed inset-0 z-40 bg-gray-900/50 lg:hidden"
        />
      ) : null}

      {/* Barra lateral: gaveta off-canvas no celular, fixa a partir de lg */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-transform duration-200 lg:w-[272px] lg:translate-x-0',
          'dark:border-gray-800 dark:bg-gray-900',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-gray-200 px-6 dark:border-gray-800">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-500 text-white">
            <CalendarDaysIcon className="size-6" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-lg font-semibold text-gray-900 dark:text-white">
              Cronograma
            </span>
            <span className="text-xs font-medium text-gray-400 dark:text-gray-500">
              Estudos
            </span>
          </span>
          {drawerOpen ? (
            <button
              type="button"
              onClick={() => onDrawerOpenChange(false)}
              aria-label="Fechar menu"
              className="ml-auto inline-flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 lg:hidden dark:text-gray-400 dark:hover:bg-white/5"
            >
              <XMarkIcon className="size-6" />
            </button>
          ) : null}
        </div>

        <nav aria-label="Seções" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {sections.map((section) => {
              const active = section.id === current;
              return (
                <li key={section.id}>
                  <button
                    type="button"
                    onClick={() => navigate(section.id)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex w-full min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      active
                        ? 'bg-brand-500 text-white'
                        : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white',
                    )}
                  >
                    <section.icon className="size-5 shrink-0" />
                    {section.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <p className="border-t border-gray-200 px-6 py-4 text-xs text-gray-400 dark:border-gray-800 dark:text-gray-500">
          Seus dados ficam salvos apenas neste navegador.
        </p>
      </aside>

      {/* Área de conteúdo deslocada pela barra fixa em telas grandes */}
      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-gray-200 bg-white/80 px-4 backdrop-blur sm:px-6 lg:px-8 dark:border-gray-800 dark:bg-gray-900/80">
          <button
            type="button"
            onClick={() => onDrawerOpenChange(true)}
            aria-label="Abrir menu"
            aria-expanded={drawerOpen}
            className="inline-flex size-11 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 lg:hidden dark:text-gray-300 dark:hover:bg-white/5"
          >
            <BarsIcon className="size-6" />
          </button>
          <p className="truncate text-base font-semibold text-gray-900 dark:text-white">
            {currentSection.title}
            {contextLabel ? (
              <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
                · {contextLabel}
              </span>
            ) : null}
          </p>
          <div className="ml-auto flex items-center gap-2">{headerActions}</div>
        </header>

        <main id="conteudo" className="flex-1">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
