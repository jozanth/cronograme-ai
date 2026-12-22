/**
 * Tema claro/escuro: preferência em chave própria (`cronograma:tema`), isolada
 * do `AppState`. A aplicação antes da primeira pintura é feita pelo script
 * inline no `index.html`; este módulo centraliza a mesma regra para o controle
 * do React e para os testes.
 */

export const THEME_STORAGE_KEY = 'cronograma:tema';

export type ThemePreference = 'claro' | 'escuro';

/** Lê a preferência salva; retorna null quando ausente, inválida ou em falha. */
export function readStoredTheme(): ThemePreference | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'escuro' || value === 'claro' ? value : null;
  } catch {
    return null;
  }
}

/** Salva a preferência; falha silenciosa mantém o tema funcionando em memória. */
export function saveStoredTheme(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // localStorage indisponível ou cheio: segue apenas em memória.
  }
}

/** Remove a preferência salva (o tema volta a seguir o sistema). */
export function clearStoredTheme(): void {
  try {
    window.localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // localStorage indisponível: nada a limpar.
  }
}

/** Preferência do sistema operacional (usada quando não há escolha explícita). */
export function systemPrefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** Aplica o tema ao documento (classe `dark` + `color-scheme` para controles nativos). */
export function applyThemeToDocument(dark: boolean): void {
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

/** Tema inicial: preferência salva; sem ela, a do sistema. */
export function resolveInitialDark(): boolean {
  const stored = readStoredTheme();
  if (stored) return stored === 'escuro';
  return systemPrefersDark();
}
