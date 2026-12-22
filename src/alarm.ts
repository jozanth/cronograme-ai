/**
 * Alarme sonoro via Web Audio API, sem arquivo de áudio externo.
 * O contexto é criado/desbloqueado no gesto de iniciar; se o áudio não estiver
 * disponível, as funções retornam false para a interface exibir aviso visual.
 */

interface AudioContextLike {
  state?: string;
  currentTime?: number;
  destination?: unknown;
  resume?: () => Promise<void> | void;
  createOscillator: () => {
    type?: string;
    frequency: { setValueAtTime: (value: number, when: number) => void };
    connect: (destination: unknown) => void;
    start: (when?: number) => void;
    stop: (when?: number) => void;
  };
  createGain: () => {
    gain: {
      setValueAtTime: (value: number, when: number) => void;
      exponentialRampToValueAtTime: (value: number, when: number) => void;
    };
    connect: (destination: unknown) => void;
  };
}

type AudioContextConstructor = new () => AudioContextLike;

let audioContext: AudioContextLike | null = null;

function getAudioContextConstructor(): AudioContextConstructor | null {
  const globalScope = globalThis as typeof globalThis & {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  const ctor = globalScope.AudioContext ?? globalScope.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

/**
 * Cria e desbloqueia o contexto de áudio no gesto do usuário. Retorna false
 * quando a Web Audio API não está disponível ou lança erro.
 */
export function unlockAlarm(): boolean {
  try {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return false;
    if (!audioContext) {
      audioContext = new Ctor();
    }
    if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
      void audioContext.resume();
    }
    return true;
  } catch {
    audioContext = null;
    return false;
  }
}

/** Toca um bipe duplo curto; retorna false se o áudio não estiver disponível. */
export function playAlarm(): boolean {
  try {
    if (!audioContext && !unlockAlarm()) return false;
    const context = audioContext;
    if (!context) return false;
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      void context.resume();
    }
    const start = typeof context.currentTime === 'number' ? context.currentTime : 0;
    for (const offset of [0, 0.22]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, start + offset);
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.2, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.2);
    }
    return true;
  } catch {
    return false;
  }
}

/** Verdadeiro se o contexto já foi criado/desbloqueado. */
export function isAlarmUnlocked(): boolean {
  return audioContext !== null;
}

/** Limpa o singleton (usado entre testes para isolar o estado do áudio). */
export function resetAlarm(): void {
  audioContext = null;
}
