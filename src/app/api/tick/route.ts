import { env } from '@/lib/env';
import { constantTimeEqual, json } from '@/server/request';
import { runTick } from '@/server/tick';

export const dynamic = 'force-dynamic';
// The minute tick. Called every minute by the server's scheduler (infra/tick.timer) with the shared secret.
export async function POST(req: Request) {
  const given = req.headers.get('x-tick-secret') ?? '';
  if (!env.tickSecret || !constantTimeEqual(given, env.tickSecret)) return json({ ok: false }, 404);
  const results = await runTick();
  return json({ ok: results.every((r) => r.ok), jobs: results.map((r) => ({ name: r.name, ok: r.ok, ms: r.ms })) });
}
