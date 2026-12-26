import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALARM_SOUND_SRC,
  isAlarmUnlocked,
  playAlarm,
  resetAlarm,
  stopAlarm,
  unlockAlarm,
} from './alarm';

interface MockAudioInstance {
  src: string;
  preload: string;
  muted: boolean;
  currentTime: number;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
}

function installAudioMock(
  options: {
    throwOnConstruct?: boolean;
    throwOnPlay?: boolean;
    rejectPlay?: boolean;
  } = {},
) {
  const instances: MockAudioInstance[] = [];
  class MockAudio implements MockAudioInstance {
    src: string;
    preload = '';
    muted = false;
    currentTime = 0;
    play = vi.fn(() => {
      if (options.throwOnPlay) throw new Error('falha ao tocar');
      if (options.rejectPlay) return Promise.reject(new Error('bloqueado'));
      return Promise.resolve();
    });
    pause = vi.fn();

    constructor(src?: string) {
      if (options.throwOnConstruct) throw new Error('sem áudio');
      this.src = src ?? '';
      instances.push(this);
    }
  }
  vi.stubGlobal('Audio', MockAudio);
  return { instances };
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

afterEach(() => {
  resetAlarm();
  vi.unstubAllGlobals();
});

describe('alarme com alarm_sound.mp3', () => {
  it('retorna false quando o elemento de áudio não está disponível', () => {
    vi.stubGlobal('Audio', undefined);
    expect(unlockAlarm()).toBe(false);
    expect(playAlarm()).toBe(false);
    expect(isAlarmUnlocked()).toBe(false);
  });

  it('desbloqueia o áudio no gesto iniciando uma reprodução silenciosa e pausando em seguida', async () => {
    const { instances } = installAudioMock();

    expect(unlockAlarm()).toBe(true);
    expect(isAlarmUnlocked()).toBe(true);
    expect(instances).toHaveLength(1);
    const audio = instances[0];
    expect(audio.src).toBe(ALARM_SOUND_SRC);
    expect(audio.preload).toBe('auto');
    expect(audio.muted).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(audio.play).toHaveBeenCalledTimes(1);

    await flushPromises();
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(0);
    expect(audio.muted).toBe(false);
  });

  it('toca o arquivo estático do início a cada término de bloco reutilizando o mesmo elemento', async () => {
    const { instances } = installAudioMock();

    expect(unlockAlarm()).toBe(true);
    await flushPromises();
    const audio = instances[0];
    audio.currentTime = 12;

    expect(playAlarm()).toBe(true);
    expect(instances).toHaveLength(1);
    expect(audio.src).toBe(ALARM_SOUND_SRC);
    expect(audio.muted).toBe(false);
    expect(audio.currentTime).toBe(0);
    expect(audio.play).toHaveBeenCalledTimes(2);

    audio.currentTime = 5;
    expect(playAlarm()).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(audio.play).toHaveBeenCalledTimes(3);
    expect(audio.pause).toHaveBeenCalled();
  });

  it('retorna false quando o construtor de áudio lança erro', () => {
    installAudioMock({ throwOnConstruct: true });
    expect(unlockAlarm()).toBe(false);
    expect(playAlarm()).toBe(false);
    expect(isAlarmUnlocked()).toBe(false);
  });

  it('retorna false quando play lança erro de forma síncrona', () => {
    installAudioMock({ throwOnPlay: true });
    expect(playAlarm()).toBe(false);
  });

  it('para o alarme pausando e rebobinando sem perder o elemento desbloqueado', async () => {
    vi.stubGlobal('Audio', undefined);
    expect(() => stopAlarm()).not.toThrow();

    const { instances } = installAudioMock();
    expect(unlockAlarm()).toBe(true);
    await flushPromises();
    const audio = instances[0];
    audio.pause.mockClear();

    expect(playAlarm()).toBe(true);
    audio.currentTime = 12;
    audio.pause.mockClear();
    stopAlarm();

    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(0);
    expect(isAlarmUnlocked()).toBe(true);
    expect(instances).toHaveLength(1);

    expect(playAlarm()).toBe(true);
    expect(instances).toHaveLength(1);
    expect(audio.play).toHaveBeenCalledTimes(3);
  });

  it('ignora erro pendente da reprodução depois de parar o alarme', async () => {
    let rejectPlay!: (error: Error) => void;
    class PendingAudio {
      src = '';
      preload = '';
      muted = false;
      currentTime = 0;
      pause = vi.fn();
      play = vi.fn(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectPlay = reject;
          }),
      );
    }
    vi.stubGlobal('Audio', PendingAudio);
    const onPlaybackError = vi.fn();

    expect(playAlarm(onPlaybackError)).toBe(true);
    stopAlarm();
    rejectPlay(new Error('interrompido'));
    await flushPromises();

    expect(onPlaybackError).not.toHaveBeenCalled();
  });

  it('aciona o fallback quando a reprodução é rejeitada pelo navegador', async () => {
    installAudioMock({ rejectPlay: true });
    const onPlaybackError = vi.fn();

    expect(playAlarm(onPlaybackError)).toBe(true);
    expect(onPlaybackError).not.toHaveBeenCalled();
    await flushPromises();
    expect(onPlaybackError).toHaveBeenCalledTimes(1);
  });

  it('não aciona o fallback quando a reprodução é aceita', async () => {
    installAudioMock();
    const onPlaybackError = vi.fn();

    expect(playAlarm(onPlaybackError)).toBe(true);
    await flushPromises();
    expect(onPlaybackError).not.toHaveBeenCalled();
  });

  it('limpa o singleton e pausa o áudio atual ao resetar', async () => {
    const { instances } = installAudioMock();
    expect(unlockAlarm()).toBe(true);
    await flushPromises();
    const first = instances[0];

    resetAlarm();
    expect(isAlarmUnlocked()).toBe(false);
    expect(first.pause).toHaveBeenCalled();

    expect(playAlarm()).toBe(true);
    expect(instances).toHaveLength(2);
    expect(instances[1].src).toBe(ALARM_SOUND_SRC);
  });
});
