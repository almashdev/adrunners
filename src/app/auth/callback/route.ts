import { safeNext } from '@almash/kit/security';
import { auth } from '@/integrations/auth';
import { refusalText } from '@/lib/client-error/refusal';
import { rpc } from '@/server/db';
import { startAccountSession, takeStep } from '@/server/account';

export const dynamic = 'force-dynamic';
// Google sign-in comes back here with a one-time code. It is traded on the server with the verifier kept in a
// short-lived cookie (PKCE), so a code that leaks is useless on its own.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const to = (path: string) => new Response(null, { status: 303, headers: { location: path, 'cache-control': 'no-store' } });
  const code = url.searchParams.get('code') ?? '';
  // REQ-165: a sign-in Google or the auth server refused is kept in site errors with its reason (no address, no token)
  const refused = (reason: string) => rpc('site_error_log', { p: { kind: 'server', path: '/auth/callback', message: `Google sign-in refused: ${refusalText(reason) || 'no reason given'}` } }).catch(() => undefined);
  const err = url.searchParams.get('error');
  if (err) await refused(`${err} ${url.searchParams.get('error_description') ?? ''}`);
  const verifier = await takeStep('pkce');
  const a = await auth();
  if (!a || !verifier || !/^[A-Za-z0-9._-]{8,400}$/.test(code)) return to('/sign-in?why=google');
  const r = await a.exchange(code, verifier);
  if (!r.ok) { await refused(`exchange: ${r.reason} ${r.message}`); return to('/sign-in?why=google'); }
  try { await startAccountSession(r.value); } catch { return to('/sign-in?why=google'); }
  return to(safeNext(url.searchParams.get('next') ?? '', '/account'));
}
