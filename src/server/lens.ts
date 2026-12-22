import 'server-only';
import { investorCookie } from '@almash/kit/investor';
import { createLensIngest, createLensStaff } from '@almash/kit/lens/server';
import { addressKey } from '@almash/kit/security';
import { cookieName } from '@almash/kit/sso';
import type { FnName } from '@/lib/db/types';
import { env, SLUG } from '@/lib/env';
import { LENS_SKIP } from '@/lib/lens-skip';
import { ACCOUNT_COOKIE } from './account';
import { rpc } from './db';
import { investorDeps } from './investor';
import { clientIp } from './request';
import { currentStaff } from './staff';

// Lens (REQ-112, kit 0.46.0): the recorder's route and the staff route. A signed-in person keeps clicks only: no page copy, never
// watched live. Admin and Sales only (the database checks the role and the second step again).
const signedIn = (req: Request) => {
  const names = [cookieName(SLUG), ACCOUNT_COOKIE, investorCookie(investorDeps())];
  return (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => names.some((n) => c.startsWith(`${n}=`)));
};
const call = <T,>(fn: string, a: Record<string, unknown>) => rpc<T>(fn as FnName, a);
export const lensIngest = createLensIngest({
  rpc: call, signedIn, skip: LENS_SKIP, allowHeadless: env.appEnv !== 'production',
  visitor: async (req) => (await addressKey(clientIp(req), env.visitorSalt)) ?? null
});
export const lensStaff = createLensStaff({
  rpc: call,
  staff: async () => { const s = await currentStaff(); return s && (s.role === 'admin' || s.role === 'sales') ? { id: s.id, aal: s.session.aal } : null; },
  stale: lensIngest.stale
});
