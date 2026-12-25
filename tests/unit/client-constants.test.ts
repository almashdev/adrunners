import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A server page that imports a plain string from a 'use client' file gets a reference, not the string: the class or label
// silently goes missing (the staff forms had no borders and the link buttons no shape for that reason).
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
const all = files('src/app/staff').concat(files('src/features/staff'));
const client = (p: string) => /^['"]use client['"]/.test(readFileSync(p, 'utf8'));

describe('staff pages', () => {
  it('no client file of the staff area exports a plain value', () => {
    const bad = all.filter(client).flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/^export const (\w+)[^=\n]*= *['"`[{0-9]/gm)].map((m) => `${p}: ${m[1]}`));
    expect(bad).toEqual([]);
  });
});
