import { verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIp, crossSite, json, readJson } from '@/server/request';
import { joinWaitlist, leaveWaitlist } from '@/server/waitlist';

export const dynamic = 'force-dynamic';
// Join the line for a run, or give a held place back ({leave: token}). Same guards as the other public forms.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  const b = await readJson(req, 4000);
  if (!b) return json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, 400);
  if (typeof b.leave === 'string') { const r = /^[0-9a-f]{64}$/.test(b.leave) ? await leaveWaitlist(b.leave) : { ok: false, message: 'That link is not valid any more.' }; return json(r, r.ok ? 200 : 422); }
  if (typeof b.website === 'string' && b.website.trim()) return json({ ok: true, message: 'You are on the list.' });
  const ip = clientIp(req);
  if (!(await verifyTurnstile({ secret: env.turnstileSecret, token: typeof b.turnstile === 'string' ? b.turnstile.slice(0, 2048) : undefined, ip: ip === 'unknown' ? null : ip, allowMissingSecret: !env.isProduction }))) {
    return json({ ok: false, message: 'We could not confirm you are a person. Tick the check again and send once more.' }, 400);
  }
  const r = await joinWaitlist(req, b);
  return json({ ok: r.ok, message: r.message }, r.status ?? 200);
}
