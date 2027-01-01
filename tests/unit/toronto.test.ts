import { describe, expect, it } from 'vitest';
import { torontoOffset } from '@/lib/toronto';
import { calendarDay } from '@/lib/clock';

describe('Toronto time, for quiet hours and the daily jobs', () => {
  it('follows the clock change', () => {
    expect(torontoOffset(new Date('2026-12-24T12:00:00Z'))).toBe(-300);
    expect(torontoOffset(new Date('2026-07-01T02:00:00Z'))).toBe(-240);
    expect(torontoOffset(new Date('2027-03-14T06:59:00Z'))).toBe(-300); // 1:59 in the morning, then 3:00
    expect(torontoOffset(new Date('2027-03-14T07:00:00Z'))).toBe(-240);
    expect(torontoOffset(new Date('2026-11-01T06:00:00Z'))).toBe(-300);
  });
});

describe('a day in words', () => {
  it('reads a time as its day in Toronto, and a date as it is', () => {
    expect(calendarDay('2026-12-27T02:00:00+00:00')).toBe('Dec 26, 2026'); // 9 p.m. in Toronto
    expect(calendarDay('2026-07-01T03:30:00Z', true)).toBe('June 30, 2026');
    expect(calendarDay('2026-12-27')).toBe('Dec 27, 2026');
    expect(calendarDay('not a date at all')).toBe('');
  });
});
