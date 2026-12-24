import 'server-only';
import { customerLoginRoutes } from '@almash/kit/customer-login';
import { auth, type AuthSession } from '@/integrations/auth';
import { env, SLUG } from '@/lib/env';
import { foldIdentity } from '@/lib/identity';
import { ORIGIN } from '@/lib/seo';
import { startAccountSession } from './account';
import { Refusal, rpc } from './db';

// One Almash login for advertisers (REQ-114, kit customer-login). The hub proves the email address; this file opens the
// AdRunners session for it, the same way the one-time email link does: the auth service makes the person when there is none,
// and takes the password off an account nobody had confirmed (integrations/auth, `firstProof`).

type Proven = { ok: true; session: AuthSession } | { ok: false; reason: 'switched_off' | 'unavailable' };
/** An auth service session for an address the hub has proven. The one-time token is made and used here; no email goes out. */
export async function provenSession(address: string): Promise<Proven> {
  const a = await auth();
  if (!a) return { ok: false, reason: 'switched_off' };
  const link = await a.magicLink(foldIdentity(address));
  const s = link.ok ? await a.verify(link.value.tokenHash, link.value.kind) : link;
  return s.ok ? { ok: true, session: s.value } : { ok: false, reason: 'unavailable' };
}

const SIGN_IN = '/sign-in';
let routes: ReturnType<typeof customerLoginRoutes> | null = null;
/** Made on the first request: the settings are read from the running server's environment, never at build time. */
const almash = () => (routes ??= customerLoginRoutes({
  slug: SLUG,
  env: { hubPublicUrl: env.hubPublicUrl, hubInternalUrl: env.hubInternalUrl, hubIssuer: env.hubIssuer, keyId: env.bizKey.id, keySecret: env.bizKey.secret },
  jti: { remember: (jti, exp) => rpc<boolean>('sso_jti_remember', { p_jti: jti, p_expires: exp.toISOString() }) },
  hosts: [new URL(ORIGIN).host],
  signInPath: SIGN_IN,
  openCustomerSession: async ({ email }) => {
    // our own auth service did not answer: back to the sign-in page with the words for it (the kit has no such reason for a brand)
    const down = { ok: true as const, setCookies: [], next: `${SIGN_IN}?almash=unavailable` };
    try {
      const p = await provenSession(email);
      if (!p.ok) return p.reason === 'unavailable' ? down : { ok: false, reason: p.reason };
      await startAccountSession(p.session);
      return { ok: true, setCookies: [] };   // startAccountSession set the cookie through next/headers
    } catch (e) { return e instanceof Refusal ? { ok: false, reason: 'closed' } : down; }
  }
}));

export const almashStart = (req: Request) => almash().start(req);
export const almashCallback = (req: Request) => almash().callback(req);
export const almashApp = (b: { code: string; verifier: string }) => almash().finishApp(b);
