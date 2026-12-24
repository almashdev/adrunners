import { signInPost } from '@almash/kit/investor';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { investorDeps } from '@/server/investor';
import { clientIp, readForm } from '@/server/request';

// The investor sign-in form: emails a one-time link (kit investor; the same answer for any address). Limited by address
// as well as by email (the database), and a form longer than an email address needs is not read.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const key = await addressKey(clientIp(req), env.visitorSalt);
  const ok = (await rpc<boolean>('rate_check', { p_key: `investor-in:${key ?? 'x'}`, p_max: 20, p_window: '1 hour' }).catch(() => false)) === true;
  const form = (ok ? await readForm(req, 10_000) : null) ?? new FormData();
  return signInPost(investorDeps(), new Request(req.url, { method: 'POST', body: form }));
}
