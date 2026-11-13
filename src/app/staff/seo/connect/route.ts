import { randomBytes } from 'node:crypto';
import { cookieName } from '@almash/kit/sso';
import { gscConsentUrl } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { SLUG } from '@/lib/env';
import { ORIGIN } from '@/lib/seo';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
const STATE = `${SLUG}_gsc_state`;
// An Admin starts Google's consent screen. The state value is kept in a short-lived cookie and checked on the way back.
export async function POST(req: Request) {
  const value = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1);
  const { staff } = await readSession(value);
  const state = randomBytes(24).toString('base64url');
  const url = staff?.role === 'admin' ? gscConsentUrl(gscConfig(ORIGIN), state) : null;
  if (!url) return new Response(null, { status: 303, headers: { location: '/staff/seo?gsc=failed', 'cache-control': 'no-store' } });
  return new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store', 'set-cookie': `${STATE}=${state}; Path=/staff/seo; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
