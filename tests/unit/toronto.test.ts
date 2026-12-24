import { describe, expect, it } from 'vitest';
import { torontoOffset } from '@/lib/toronto';

describe('Toronto time, for quiet hours and the daily jobs', () => {
  it('follows the clock change', () => {
    expect(torontoOffset(new Date('2026-12-24T12:00:00Z'))).toBe(-300);
    expect(torontoOffset(new Date('2026-07-01T02:00:00Z'))).toBe(-240);
    expect(torontoOffset(new Date('2027-03-14T06:59:00Z'))).toBe(-300); // 1:59 in the morning, then 3:00
    expect(torontoOffset(new Date('2027-03-14T07:00:00Z'))).toBe(-240);
    expect(torontoOffset(new Date('2026-11-01T06:00:00Z'))).toBe(-300);
  });
});
