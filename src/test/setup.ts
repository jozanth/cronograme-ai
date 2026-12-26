import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = '';
});

// jsdom não implementa play()/pause() de HTMLMediaElement; os testes que
// verificam o alarme sobrescrevem o construtor Audio com um mock próprio.
class SilentAudio {
  src = '';
  preload = '';
  muted = false;
  currentTime = 0;

  constructor(src?: string) {
    if (src) this.src = src;
  }

  play(): Promise<void> {
    return Promise.resolve();
  }

  pause(): void {}
}

Object.defineProperty(globalThis, 'Audio', {
  configurable: true,
  writable: true,
  value: SilentAudio,
});

// jsdom não implementa matchMedia por padrão; os testes que precisam de um
// tema específico sobrescrevem esta implementação.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}
