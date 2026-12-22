import { useEffect, useState } from 'react';
import { MoonIcon, SunIcon } from './icons';
import {
  applyThemeToDocument,
  readStoredTheme,
  resolveInitialDark,
  saveStoredTheme,
} from '../theme';

/**
 * Alternância de tema no cabeçalho. O tema aplicado vem do script inline no
 * `index.html` (sem flash); este controle apenas sincroniza, alterna e
 * persiste a escolha em `cronograma:tema`.
 */
export function ThemeToggle() {
  // Estado inicial espelha o documento (o script inline já aplicou o tema).
  const [dark, setDark] = useState(() =>
    document.documentElement.classList.contains('dark'),
  );

  // Sincroniza com a preferência salva/sistema no carregamento (idempotente ao
  // script inline) e cobre o caso do script não ter rodado (ex.: testes).
  useEffect(() => {
    const initial = resolveInitialDark();
    applyThemeToDocument(initial);
    setDark(initial);
  }, []);

  // Sem preferência explícita, acompanha mudanças do sistema; a escolha manual
  // salva a preferência e remove este acompanhamento.
  useEffect(() => {
    if (readStoredTheme()) return;
    let media: MediaQueryList;
    try {
      media = window.matchMedia('(prefers-color-scheme: dark)');
    } catch {
      return;
    }
    const onChange = (event: MediaQueryListEvent) => {
      applyThemeToDocument(event.matches);
      setDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [dark]);

  const toggle = () => {
    const next = !dark;
    applyThemeToDocument(next);
    saveStoredTheme(next ? 'escuro' : 'claro');
    setDark(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      title={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      className="inline-flex size-11 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
    >
      {dark ? (
        <SunIcon className="size-5" />
      ) : (
        <MoonIcon className="size-5" />
      )}
    </button>
  );
}
