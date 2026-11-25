import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { helcimConfirm } from '@almash/kit/payments';
import { clientIp } from '@/lib/identity';
import { env } from '@/lib/env';
import { helcimOnly } from '@/integrations/payments';
import { rpc } from '@/server/db';

// What the HelcimPay.js card window reported in the browser (features/pay/StripeCard.tsx), for the payment of its
// checkout session. The kit checks the answer's hash with the session's secret (kept on this server) and reads the
// transaction again from Helcim before the payment is held or paid; the card form then settles the pay link as with
// Stripe. Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly();
  if (!h) return Response.json({ ok: false, error: 'Helcim is not the card processor' }, { status: 409 });
  const key = await addressKey(clientIp(await headers()), env.visitorSalt);
  if (key && (await rpc<boolean>('rate_check', { p_key: `helcim-confirm:${key}`, p_max: 60, p_window: '1 hour' }).catch(() => true)) === false) return Response.json({ ok: false, error: 'Too many tries. Wait a while.' }, { status: 429 });
  const r = await helcimConfirm(h, await req.text());
  return Response.json(r.body, { status: r.status });
}
