import { addressKey } from '@almash/kit/security';
import { cookies } from 'next/headers';
import { env } from '@/lib/env';
import { ACCOUNT_COOKIE, accountFrom } from '@/server/account';
import { visitorStep } from '@/server/chat';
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
  // a session that cannot be read is not "signed out": the chat waits and asks again
  const auth = action === 'hello' ? null : await accountFrom((await cookies()).get(ACCOUNT_COOKIE)?.value).catch(() => undefined);
  if (auth === undefined) return json({ ok: false, error: 'server' }, 200, H);
  return json(await visitorStep(body, auth), 200, H);
}
