import { describe, expect, test } from 'vitest';
import { refusalText } from '@/lib/client-error/refusal';

describe('a refused Google sign-in in site errors (REQ-165)', () => {
  test('keeps the reason without an address or a long token', () => {
    const t = refusalText('access_denied  user sam@example.test code abcdefghijklmnopqrstuvwxyz0123 refused');
    expect(t).toBe('access_denied user [email] code [token] refused');
  });
  test('is one line of at most 400 characters', () => {
    expect(refusalText('a\nb'.repeat(500)).length).toBeLessThanOrEqual(400);
    expect(refusalText('a\nb')).not.toContain('\n');
  });
});
