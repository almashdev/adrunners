import { visitorAction } from '@almash/kit/chat';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { currentAccount } from '@/server/account';
import { fromAdvertiser, visitorDeps } from '@/server/chat';
import { rpc } from '@/server/db';
import { clientIp, crossSite, json, readJson } from '@/server/request';

// Live chat, the visitor's side (0052; kit chat). One JSON request a call. Rate limited by a salted address hash; the
// conversation's secret is the token the browser holds. Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store' };
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, error: 'origin' }, 403, H);
  const body = await readJson(req, 8000);
  if (!body) return json({ ok: false, error: 'body' }, 400, H);
  const action = String(body.action ?? '');
  const key = await addressKey(clientIp(req), env.visitorSalt);
  const [limit, window] = action === 'send' ? [20, '10 minutes'] : action === 'open' ? [20, '1 hour'] : [240, '10 minutes'];
  if (!(await rpc<boolean>('rate_check', { p_key: `chat:${action}:${key ?? 'x'}`, p_max: limit, p_window: window }).catch(() => false))) return json({ ok: false, error: 'rate' }, 429, H);
  // the name and email of a signed-in advertiser come from the session, so a team member sees who it is
  const me = action === 'open' ? await currentAccount().catch(() => null) : null;
  return json(await visitorAction(await visitorDeps(), fromAdvertiser(body, me)), 200, H);
}
