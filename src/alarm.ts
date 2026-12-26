/**
 * Alarme sonoro com o arquivo estático `public/alarm_sound.mp3` (servido em
 * `/alarm_sound.mp3`, sem CDN ou serviço externo).
 *
 * O elemento de áudio é criado/desbloqueado no gesto de iniciar a sessão; em
 * cada término de bloco o som é reproduzido do início. Se o áudio não estiver
 * disponível ou falhar, as funções retornam false / acionam o callback para a
 * interface exibir o fallback visual em pt-BR.
 */

export const ALARM_SOUND_SRC = '/alarm_sound.mp3';

interface AlarmAudioLike {
  src?: string;
  currentTime?: number;
  muted?: boolean;
  preload?: string;
  pause?: () => void;
  play: () => Promise<void> | void;
}

type AudioConstructor = new (src?: string) => AlarmAudioLike;

let alarmAudio: AlarmAudioLike | null = null;
/** Cancela a limpeza assíncrona do desbloqueio se outra reprodução começar. */
let primeToken = 0;
/** Identifica a reprodução vigente; parar invalida callbacks de erro pendentes. */
let playbackToken = 0;

function getAudioConstructor(): AudioConstructor | null {
  const globalScope = globalThis as typeof globalThis & { Audio?: AudioConstructor };
  const ctor = globalScope.Audio;
  return typeof ctor === 'function' ? ctor : null;
}

function ensureAlarmAudio(): AlarmAudioLike | null {
  if (alarmAudio) return alarmAudio;
  const Ctor = getAudioConstructor();
  if (!Ctor) return null;
  const audio = new Ctor(ALARM_SOUND_SRC);
  if (typeof audio.play !== 'function') return null;
  audio.preload = 'auto';
  alarmAudio = audio;
  return audio;
}

function safePauseAndRewind(audio: AlarmAudioLike): void {
  try {
    audio.pause?.();
  } catch {
    // Ignora falha ao pausar um áudio ainda não iniciado.
  }
  try {
    audio.currentTime = 0;
  } catch {
    // Ignora ambientes sem suporte a currentTime.
  }
}

function isPromiseLike(value: unknown): value is Promise<void> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * Cria e desbloqueia o elemento de áudio no gesto do usuário, iniciando uma
 * reprodução silenciosa que é pausada em seguida. Retorna false quando o áudio
 * não está disponível ou não pode ser iniciado.
 */
export function unlockAlarm(): boolean {
  try {
    const audio = ensureAlarmAudio();
    if (!audio) return false;
    const token = ++primeToken;
    audio.muted = true;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignora ambientes sem suporte a currentTime.
    }
    const result = audio.play();
    const finish = () => {
      if (token !== primeToken) return;
      safePauseAndRewind(audio);
      audio.muted = false;
    };
    if (isPromiseLike(result)) {
      void Promise.resolve(result).then(finish, () => {
        if (token !== primeToken) return;
        audio.muted = false;
      });
    } else {
      finish();
    }
    return true;
  } catch {
    alarmAudio = null;
    primeToken += 1;
    return false;
  }
}

/**
 * Reproduz `alarm_sound.mp3` do início (recomeçando do zero a cada termo de
 * bloco). Retorna false em falha síncrona; se a reprodução for rejeitada pelo
 * navegador (ex.: bloqueio de autoplay), aciona `onPlaybackError` para a
 * interface exibir o aviso visual em pt-BR.
 */
export function playAlarm(onPlaybackError?: () => void): boolean {
  try {
    const audio = ensureAlarmAudio();
    if (!audio) return false;
    primeToken += 1;
    const token = ++playbackToken;
    safePauseAndRewind(audio);
    audio.muted = false;
    const result = audio.play();
    if (isPromiseLike(result)) {
      void Promise.resolve(result).catch(() => {
        if (token === playbackToken) onPlaybackError?.();
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Para o alarme imediatamente, pausando e rebobinando o elemento atual sem
 * descartar o desbloqueio. No-op quando ainda não há áudio criado.
 */
export function stopAlarm(): void {
  playbackToken += 1;
  if (!alarmAudio) return;
  safePauseAndRewind(alarmAudio);
}

/** Verdadeiro se o elemento de áudio já foi criado/desbloqueado. */
export function isAlarmUnlocked(): boolean {
  return alarmAudio !== null;
}

/** Limpa o singleton (usado entre testes para isolar o estado do áudio). */
export function resetAlarm(): void {
  if (alarmAudio) {
    try {
      alarmAudio.pause?.();
    } catch {
      // Ignora falha ao pausar ao limpar o estado.
    }
  }
  alarmAudio = null;
  primeToken += 1;
  playbackToken += 1;
}
