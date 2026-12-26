import { describe, expect, it } from 'vitest';
import { createId, formatCountdown, formatDuration, formatLocalDate, formatMinutesAsTime, formatTime, isValidLocalDate, localDate, parseTimeToMinutes } from './time';

describe('utilitários de data e hora locais', () => {
  it('usa o dia calendário local e não UTC', () => {
    const date = new Date(2026, 11, 22, 23, 50, 0);
    expect(localDate(date)).toBe('2026-12-22');
    expect(localDate(date.getTime())).toBe('2026-12-22');

    const afterMidnight = new Date(2026, 11, 23, 0, 10, 0);
    expect(localDate(afterMidnight)).toBe('2026-12-23');
    expect(localDate(afterMidnight.getTime())).not.toBe(localDate(date));
  });

  it('valida datas calendário locais reais', () => {
    expect(isValidLocalDate('2026-12-22')).toBe(true);
    expect(isValidLocalDate('2024-02-29')).toBe(true);
    expect(isValidLocalDate('2026-02-30')).toBe(false);
    expect(isValidLocalDate('22/12/2026')).toBe(false);
    expect(isValidLocalDate('')).toBe(false);
  });

  it('formata data local para exibição', () => {
    expect(formatLocalDate('2026-12-22')).toBe('22/12/2026');
  });

  it('converte horários HH:mm de e para minutos', () => {
    expect(parseTimeToMinutes('08:30')).toBe(510);
    expect(parseTimeToMinutes('23:59')).toBe(1439);
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('08:60')).toBeNull();
    expect(parseTimeToMinutes('abc')).toBeNull();

    expect(formatMinutesAsTime(510)).toBe('08:30');
    expect(formatMinutesAsTime(0)).toBe('00:00');
    expect(formatMinutesAsTime(1439)).toBe('23:59');
  });

  it('formata horário local de um instante', () => {
    const timestamp = new Date(2026, 11, 22, 8, 5, 59).getTime();
    expect(formatTime(timestamp)).toBe('08:05');
  });

  it('formata duração como Xh YYmin sem exibir segundos', () => {
    expect(formatDuration(0)).toBe('0h 00min');
    expect(formatDuration(59)).toBe('0h 00min');
    expect(formatDuration(60)).toBe('0h 01min');
    expect(formatDuration(9000)).toBe('2h 30min');
    expect(formatDuration(36000)).toBe('10h 00min');
    expect(formatDuration(-10)).toBe('0h 00min');
  });

  it('formata contagem regressiva HH:MM:SS', () => {
    expect(formatCountdown(0)).toBe('00:00:00');
    expect(formatCountdown(65)).toBe('00:01:05');
    expect(formatCountdown(1500)).toBe('00:25:00');
    expect(formatCountdown(3600)).toBe('01:00:00');
    expect(formatCountdown(3661)).toBe('01:01:01');
    expect(formatCountdown(-10)).toBe('00:00:00');
  });

  it('gera IDs únicos com prefixo', () => {
    const ids = new Set(Array.from({ length: 50 }, () => createId('disc')));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id.startsWith('disc_')).toBe(true);
  });
});
