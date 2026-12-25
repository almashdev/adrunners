// REQ-030: the notification registry doc, the email catalogue and the code agree. A new email code with no registry row,
// a registry row with no template, or a template nothing queues all fail the build.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOGUE } from '@/emails/catalogue';

const root = new URL('../../', import.meta.url).pathname;
const registry = readFileSync(join(root, 'docs/notifications/registry.md'), 'utf8');
const rows = [...registry.matchAll(/^\| `([a-z_0-9]+)` \|.*\| ((?:yes|no: )[^|]*) \|$/gm)].map((m) => m[1]!);
const KIT = new Set(['investor_sign_in', 'investor_invite', 'investor_document_updated']);
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
const source = walk(join(root, 'src')).filter((f) => !f.endsWith('emails/catalogue.ts')).map((f) => readFileSync(f, 'utf8')).join('\n')
  + readdirSync(join(root, 'db/migrations')).map((f) => readFileSync(join(root, 'db/migrations', f), 'utf8')).join('\n');

describe('notification registry', () => {
  const codes = Object.keys(CATALOGUE);
  it('lists every catalogue email', () => { expect(codes.filter((c) => !rows.includes(c))).toEqual([]); });
  it('lists no email without a template', () => { expect(rows.filter((c) => !KIT.has(c) && !codes.includes(c))).toEqual([]); });
  it('has every email queued from code or a migration', () => { expect(codes.filter((c) => !source.includes(c))).toEqual([]); });
});
