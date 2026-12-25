import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script: it also runs on the Mac without a build
import { people, serve, signIn } from '../../apps/adrunners-native/scripts/sim-site.mjs';

type Person = { who: string; home: string; live: string | null };
const post = async (port: number, path: string) => { const r = await fetch(`http://127.0.0.1:${port}/api/m/v1${path}`, { method: 'POST', body: '{}' }); return { status: r.status, body: await r.json() as { data: { view: { board: unknown; live: Array<{ title: string }> } } } }; };

describe('the saved site of the widget check (REQ-120)', () => {
  it('answers the words the check looks for, and a refusal for a page it does not have', async () => {
    const site = await serve(0) as { port: number; show: (w: string) => void; close: () => Promise<void> };
    try {
      for (const p of people as Person[]) {
        site.show(p.who);
        const { board, live } = (await post(site.port, '/partner/glance')).body.data.view;
        expect(live[0]?.title ?? null, p.who).toBe(p.live);
        // with nothing on, the app itself writes "All clear"
        if (p.who === 'nothing') expect(board).toBeNull(); else for (const w of p.home.split('|')) expect(JSON.stringify(board), p.who).toContain(w);
      }
      expect((await post(site.port, '/partner/routes')).status).toBe(200);
      expect((await post(site.port, '/nowhere')).status).toBe(404);
      expect(signIn).toMatch(/^my-routes\/[0-9a-f]{64}$/);
    } finally { await site.close(); }
  });
});
