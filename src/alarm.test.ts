import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAlarmUnlocked, playAlarm, resetAlarm, unlockAlarm } from './alarm';

interface MockOscillator {
  type: string;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

function installAudioMock(options: { throwOnConstruct?: boolean; throwOnPlay?: boolean } = {}) {
  const oscillators: MockOscillator[] = [];
  const gains: Array<{ connect: ReturnType<typeof vi.fn> }> = [];
  const context = {
    state: 'suspended',
    currentTime: 1,
    destination: { name: 'destination' },
    resume: vi.fn(),
    createOscillator: vi.fn(() => {
      if (options.throwOnPlay) throw new Error('sem áudio');
      const oscillator: MockOscillator = {
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(oscillator);
      return oscillator;
    }),
    createGain: vi.fn(() => {
      const gain = {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }),
  };
  const AudioContextMock = vi.fn(function MockAudioContext() {
    if (options.throwOnConstruct) throw new Error('sem áudio');
    return context;
  });
  vi.stubGlobal('AudioContext', AudioContextMock);
  return { context, oscillators, gains, AudioContextMock };
}

afterEach(() => {
  resetAlarm();
  vi.unstubAllGlobals();
});

describe('alarme com Web Audio API', () => {
  it('retorna false quando a Web Audio API não está disponível', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(unlockAlarm()).toBe(false);
    expect(playAlarm()).toBe(false);
    expect(isAlarmUnlocked()).toBe(false);
  });

  it('desbloqueia o contexto no gesto e toca um bipe duplo nas transições', () => {
    const mock = installAudioMock();

    expect(unlockAlarm()).toBe(true);
    expect(isAlarmUnlocked()).toBe(true);
    expect(mock.AudioContextMock).toHaveBeenCalledTimes(1);
    expect(mock.context.resume).toHaveBeenCalled();

    expect(playAlarm()).toBe(true);
    expect(mock.oscillators).toHaveLength(2);
    for (const oscillator of mock.oscillators) {
      expect(oscillator.start).toHaveBeenCalledTimes(1);
      expect(oscillator.stop).toHaveBeenCalledTimes(1);
    }
    expect(mock.gains).toHaveLength(2);
  });

  it('retorna false quando o áudio lança erro ao tocar', () => {
    installAudioMock({ throwOnPlay: true });
    expect(playAlarm()).toBe(false);
  });

  it('retorna false quando o contexto não pode ser criado', () => {
    installAudioMock({ throwOnConstruct: true });
    expect(unlockAlarm()).toBe(false);
    expect(playAlarm()).toBe(false);
  });
});
