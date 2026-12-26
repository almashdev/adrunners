import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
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

// Letters the map asks for and no file has ended the pages, and 100 pictures said "You are offline" (Dec 26).
test('the saved pages stay up when the map asks for a file nobody has', async () => {
  const pages = spawn(process.execPath, ['scripts/saved-portals.mjs', 'serve'], { stdio: 'ignore' });
  const ask = async (path: string): Promise<number> => { for (let i = 0; ; i++) try { return (await fetch(`http://localhost:4602${path}`)).status; } catch (e) { if (i > 50) throw e; await new Promise((r) => setTimeout(r, 100)); } };
  try {
    assert.equal(await ask('/live-map/world.geojson'), 200);
    assert.equal(await ask('/live-map/fonts/noto-medium/8192-8447.pbf'), 404);
    assert.equal(await ask('/api/m/v1/meta'), 200);
  } finally { pages.kill(); }
});
