#!/usr/bin/env node
// REQ-094: each area owns apps/adrunners-native/parity/<area>.json ({ "/site/route": "ScreenFile" | "none: reason" }).
// This merges them into parity.json (what the kit's native-parity-check and src/routes.ts read), then runs the check.
// Run from apps/adrunners-native: npm run parity   (add --no-check to only merge)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const dir = new URL('../parity/', import.meta.url).pathname;
const out = {};
for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
  for (const [route, v] of Object.entries(JSON.parse(readFileSync(join(dir, f), 'utf8')))) {
    if (route in out && out[route] !== v) { console.error(`parity: ${route} is in ${f} and in another area with a different screen`); process.exit(1); }
    out[route] = v;
  }
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('../parity.json', import.meta.url), JSON.stringify(sorted, null, 2) + '\n');
if (process.argv.includes('--no-check')) process.exit(0);
// the kit check reads src/app and apps/<brand>-native from the repo root
process.chdir(new URL('../../../', import.meta.url).pathname);
try { execFileSync('node', ['apps/adrunners-native/node_modules/@almash/kit/bin/native-parity-check.mjs', 'adrunners'], { stdio: 'inherit' }); }
catch { process.exit(1); }
