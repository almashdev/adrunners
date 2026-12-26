import { describe, expect, test, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { DbFailure, fail, Refusal } from '@/server/db';

const said = (e: Parameters<typeof fail>[0]) => { try { return fail(e, 'x'); } catch (x) { return x as Error; } };

describe('what the database says (REQ-135)', () => {
  test('words raised by our own functions reach the person, whatever their code', () => {
    for (const code of ['P0001', '22023', '23505', 'P0002', '40001', '54000']) {
      const e = said({ code, message: 'That email already belongs to an investor.', routine: 'exec_stmt_raise' });
      expect(e).toBeInstanceOf(Refusal); expect(e.message).toBe('That email already belongs to an investor.'); expect((e as Refusal).code).toBe(code);
    }
  });
  test('an error of Postgres itself never shows its own words', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(said({ code: '23505', message: 'duplicate key value violates unique constraint "x"', routine: '_bt_check_unique' }).message).toBe('That is already taken. Refresh the page and try again.');
    const e = said({ code: '22023', message: 'cannot extract elements from an object', routine: 'elements_worker_jsonb' });
    expect(e).toBeInstanceOf(DbFailure); expect(e.message).not.toContain('extract');
  });
});
