import { describe, expect, it, vi } from 'vitest';
import { csvCell } from '@/lib/csv';
import { readForm, readJson, readText } from '@/server/request';

// Security audit, December 2026 (docs/security/audit-2026-12.md). Database side: db/tests/98_roles_and_exports.sql.
vi.mock('server-only', () => ({}));

const post = (body: BodyInit, headers: Record<string, string> = {}) => new Request('http://x/', { method: 'POST', body, headers });
/** A body with no length on it that never ends: only a reader that stops can answer. */
const endless = () => {
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({ pull(c) { sent += 1000; c.enqueue(new Uint8Array(1000).fill(97)); } });
  return { req: new Request('http://x/', { method: 'POST', body, duplex: 'half' } as RequestInit), sent: () => sent };
};

describe('a body is read no further than its limit', () => {
  it('stops an endless body', async () => {
    const e = endless();
    expect(await readText(e.req, 5000)).toBeNull();
    expect(e.sent()).toBeLessThan(20_000);
    expect(await readJson(endless().req, 5000)).toBeNull();
    expect(await readForm(endless().req, 5000)).toBeNull();
  });
  it('reads what fits, accents and all', async () => {
    expect(await readJson(post(JSON.stringify({ a: 'Zoë Łuk 🎈' })))).toEqual({ a: 'Zoë Łuk 🎈' });
    expect(await readText(post('12345'), 5)).toBe('12345');
    expect(await readText(post('123456'), 5)).toBeNull();
    expect(await readJson(post('[1]'))).toBeNull();
    expect(await readJson(post(''))).toBeNull();
  });
  it('reads a form with a file', async () => {
    const f = new FormData(); f.set('note', 'hé'); f.set('file', new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' }));
    const got = await readForm(post(f), 10_000);
    expect(got?.get('note')).toBe('hé');
    expect(new Uint8Array(await (got!.get('file') as File).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(await readForm(post('not a form'), 10_000)).toBeNull();
  });
});

describe('a CSV cell never runs as a formula', () => {
  it.each([['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`], ['+1 905 555 0100', "'+1 905 555 0100"], ['@SUM(A1)', "'@SUM(A1)"], ['\t=1', "'\t=1"], ['-5', '-5'], [-12.5, '-12.5'], ['-x', "'-x"], ["O'Neil, Bo", `"O'Neil, Bo"`], [null, '']])('%s', (v, out) => {
    expect(csvCell(v)).toBe(out);
  });
});
