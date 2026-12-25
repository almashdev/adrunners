import 'server-only';
import { verifyTurnstile } from '@almash/kit/security';
import { clientIp } from '@/lib/identity';
import { env } from '@/lib/env';

/** Sent by a page of this site: a browser names the page's own address on every form it sends. */
export function ownPage(h: Headers): boolean {
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').toLowerCase();
  try { return !!host && new URL(h.get('origin') ?? '').host === host; } catch { return false; }
}
/** The bot check of every public form. With a Turnstile secret the answer is checked with Cloudflare and nothing else counts. On the
 *  live site without one, only a form sent from our own page passes (on top of the hidden field and the limits per address). */
export async function isPerson(h: Headers, token: string | undefined): Promise<boolean> {
  if (!env.turnstileSecret) return !env.isProduction || ownPage(h);
  const ip = clientIp(h);
  return verifyTurnstile({ secret: env.turnstileSecret, token: token || undefined, ip: ip === 'unknown' ? null : ip });
}
