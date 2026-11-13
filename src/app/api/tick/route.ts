import { env } from '@/lib/env';
import { constantTimeEqual, json } from '@/server/request';
import { runJob, runTick } from '@/server/tick';

export const dynamic = 'force-dynamic';
// The minute tick. Called every minute by the server's scheduler (infra/tick.timer) with the shared secret.
export async function POST(req: Request) {
  const given = req.headers.get('x-tick-secret') ?? '';
  if (!env.tickSecret || !constantTimeEqual(given, env.tickSecret)) return json({ ok: false }, 404);
  // ?job=<name> runs that one job now, whatever its cadence (runbook: "run a job by hand")
  const one = new URL(req.url).searchParams.get('job');
  if (one) { const r = await runJob(one); return r ? json({ ok: r.ok, jobs: [{ name: r.name, ok: r.ok, ms: r.ms }] }) : json({ ok: false }, 404); }
  const results = await runTick();
  return json({ ok: results.every((r) => r.ok), jobs: results.map((r) => ({ name: r.name, ok: r.ok, ms: r.ms })) });
}
