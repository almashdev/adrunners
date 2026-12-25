import { safeNext } from '@almash/kit/security';
import { auth } from '@/integrations/auth';
import { refusalText } from '@/lib/client-error/refusal';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { clientIp } from '@/server/request';
import { startAccountSession, takeStep } from '@/server/account';

export const dynamic = 'force-dynamic';
const OAUTH_ERRORS = new Set(['access_denied', 'invalid_request', 'unauthorized_client', 'unsupported_response_type', 'invalid_scope', 'server_error', 'temporarily_unavailable', 'interaction_required', 'login_required', 'consent_required', 'invalid_grant', 'bad_oauth_state', 'bad_code_verifier']);
// Google sign-in comes back here with a one-time code. It is traded on the server with the verifier kept in a
// short-lived cookie (PKCE), so a code that leaks is useless on its own.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const to = (path: string) => new Response(null, { status: 303, headers: { location: path, 'cache-control': 'no-store' } });
  const code = url.searchParams.get('code') ?? '';
  // REQ-165: a sign-in Google or the auth server refused is kept in site errors with its reason (no address, no token)
  // 10 an hour per address, so a crafted link cannot fill the To do list; from the address bar only a known error code is kept
  const refused = async (reason: string) => {
    const key = await addressKey(clientIp(req), env.visitorSalt);
    if (!(await rpc<boolean>('rate_check', { p_key: `cbref:${key ?? 'x'}`, p_max: 10, p_window: '1 hour' }).catch(() => false))) return;
    await rpc('site_error_log', { p: { kind: 'server', path: '/auth/callback', message: `Google sign-in refused: ${refusalText(reason) || 'no reason given'}` } }).catch(() => undefined);
  };
  const err = url.searchParams.get('error');
  if (err) await refused(OAUTH_ERRORS.has(err) ? err : 'unknown error code');
  const verifier = await takeStep('pkce');
  const a = await auth();
  if (!a || !verifier || !/^[A-Za-z0-9._-]{8,400}$/.test(code)) return to('/sign-in?why=google');
  const r = await a.exchange(code, verifier);
  if (!r.ok) { await refused(`exchange: ${r.reason} ${r.message}`); return to('/sign-in?why=google'); }
  try { await startAccountSession(r.value); } catch { return to('/sign-in?why=google'); }
  // twice: a path that turns into another site's address only once it is tidied ("/.//name") is caught the second time
  return to(safeNext(safeNext(url.searchParams.get('next') ?? '', '/account'), '/account'));
}
