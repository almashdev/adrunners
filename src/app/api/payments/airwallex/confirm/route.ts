import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { airwallexConfirm } from '@almash/kit/payments';
import { clientIp } from '@/lib/identity';
import { env } from '@/lib/env';
import { airwallexOnly } from '@/integrations/payments';
import { rpc } from '@/server/db';
import { readText } from '@/server/request';

// What the Airwallex card form reported in the browser (features/pay/AirwallexCard.tsx). Nothing from the browser is
// trusted: the kit reads the payment again from Airwallex before the slot is held or paid; the card form then settles
// the pay link. Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly();
  if (!a) return Response.json({ ok: false, error: 'Airwallex is not the card processor' }, { status: 409 });
  const key = await addressKey(clientIp(await headers()), env.visitorSalt);
  if (key && (await rpc<boolean>('rate_check', { p_key: `airwallex-confirm:${key}`, p_max: 60, p_window: '1 hour' }).catch(() => true)) === false) return Response.json({ ok: false, error: 'Too many tries. Wait a while.' }, { status: 429 });
  const r = await airwallexConfirm(a, (await readText(req, 20_000)) ?? '');
  return Response.json(r.body, { status: r.status });
}
