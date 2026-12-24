import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { expect, it } from 'vitest';

// A server file that imports a plain value (a class string, a list) from a 'use client' file gets a stand-in function, not
// the value: the account page's fields had no border because of it. Components are fine; values live in a file of their own.
const root = join(__dirname, '../../src');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
const files = new Map(walk(root).map((f) => [f, readFileSync(f, 'utf8')]));
const client = (s: string) => /^\s*(\/\/.*\n|\/\*[\s\S]*?\*\/\s*)*['"]use client['"]/.test(s);
const find = (from: string, spec: string) => { const base = spec.startsWith('@/') ? join(root, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : ''; return [`${base}.tsx`, `${base}.ts`, base].find((p) => files.has(p)); };

it('no server file takes a plain value from a client file', () => {
  const bad: string[] = [];
  for (const [f, s] of files) {
    if (client(s) || !f.endsWith('.tsx')) continue;
    // a file imported only by client files is client too; naming a value here is still best kept apart
    for (const m of s.matchAll(/import \{([^}]+)\} from '([^']+)'/g)) {
      const target = find(f, m[2]!); if (!target || !client(files.get(target)!)) continue;
      for (const n of m[1]!.split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('type '))) {
        const name = n.split(' as ')[0]!;
        if (new RegExp(`export const ${name}(:[^=]+)? = (['"\`\\[{]|\\d)`).test(files.get(target)!)) bad.push(`${f.slice(root.length + 1)}: ${name} from ${m[2]}`);
      }
    }
  }
  expect(bad).toEqual([]);
});
