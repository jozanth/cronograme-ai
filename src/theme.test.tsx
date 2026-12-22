import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './components/ThemeToggle';
import { THEME_STORAGE_KEY } from './theme';

/** Instala um `matchMedia` controlável para simular a preferência do sistema. */
function installMatchMedia(initialDark: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const media = {
    matches: initialDark,
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addListener: (cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
    removeListener: (cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
    addEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) =>
      listeners.add(cb),
    removeEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) =>
      listeners.delete(cb),
    dispatchEvent: () => false,
  };
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(media));
  return {
    /** Simula mudança da preferência do sistema. */
    setSystemDark(matches: boolean) {
      media.matches = matches;
      const event = { matches } as MediaQueryListEvent;
      listeners.forEach((listener) => listener(event));
    },
  };
}

/** Descriptor original de `window.localStorage`, restaurado após cada teste. */
const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(
  window,
  'localStorage',
);

/** Bloqueia o `localStorage` (leitura e escrita lançam exceção). */
function blockLocalStorage() {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('localStorage indisponível');
    },
  });
}

function unblockLocalStorage() {
  if (originalLocalStorageDescriptor) {
    Object.defineProperty(window, 'localStorage', originalLocalStorageDescriptor);
  }
}

afterEach(() => {
  cleanup();
  unblockLocalStorage();
  vi.unstubAllGlobals();
});

describe('tema claro/escuro', () => {
  it('alterna entre os temas e persiste a escolha em cronograma:tema', async () => {
    const user = userEvent.setup();
    installMatchMedia(false);
    render(<ThemeToggle />);

    // Sem preferência salva e sistema claro: começa claro.
    const ativarEscuro = screen.getByRole('button', { name: 'Ativar modo escuro' });
    await user.click(ativarEscuro);

    const html = document.documentElement;
    expect(html.classList.contains('dark')).toBe(true);
    expect(html.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('escuro');
    expect(
      screen.getByRole('button', { name: 'Ativar modo claro' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ativar modo claro' }));
    expect(html.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('claro');
  });

  it('aplica a preferência salva ao montar, como após recarregar a página', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'escuro');
    installMatchMedia(false);

    render(<ThemeToggle />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Ativar modo claro' }),
    ).toBeInTheDocument();
  });

  it('usa o tema do sistema quando não há preferência salva', () => {
    installMatchMedia(true);

    render(<ThemeToggle />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('acompanha o sistema enquanto não houver escolha manual', () => {
    const system = installMatchMedia(false);
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    system.setSystemDark(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('para de acompanhar o sistema depois de uma escolha manual', async () => {
    const user = userEvent.setup();
    const system = installMatchMedia(true);
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Escolha manual: muda para claro e salva a preferência.
    await user.click(screen.getByRole('button', { name: 'Ativar modo claro' }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('claro');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // O sistema muda de volta, mas a escolha explícita prevalece.
    system.setSystemDark(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('funciona em memória quando o localStorage está indisponível', async () => {
    const user = userEvent.setup();
    blockLocalStorage();
    installMatchMedia(false);

    render(<ThemeToggle />);

    // Sem localStorage, começa com o tema do sistema (claro).
    await user.click(screen.getByRole('button', { name: 'Ativar modo escuro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Ativar modo claro' }),
    ).toBeInTheDocument();
  });
});
