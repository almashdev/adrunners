import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

// The pictures from the Simulator are taken from an app that is changed first (scripts/saved-site.mjs). A screen that no longer
// has the words it looks for stopped that build after hours of waiting for a Mac (Dec 26), so it is tried here on a copy.
test('the app can be prepared for its Simulator pictures', () => {
  const at = mkdtempSync(join(tmpdir(), 'sim-'));
  try {
    for (const f of ['scripts', 'src', 'index.ts', 'brand.json', 'package.json', 'assets/icon.png']) cpSync(f, join(at, f), { recursive: true });
    for (const s of ['saved-site.mjs', 'saved-portals.mjs']) { execFileSync(process.execPath, [join(at, 'scripts', s), 'prepare'], { stdio: 'pipe' }); for (const f of ['index.ts', 'src', 'brand.json']) cpSync(f, join(at, f), { recursive: true, force: true }); }
  } finally { rmSync(at, { recursive: true, force: true }); }
});
