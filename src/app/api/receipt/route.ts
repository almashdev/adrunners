import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { ACCOUNT_COOKIE, accountFrom } from '@/server/account';
import { rpc } from '@/server/db';
import { invoiceFile } from '@/server/invoice';
import { receiptPdf } from '@/server/pdf';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
const none = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });

// A receipt (paid) or an invoice (money still owed) as PDF, for the signed-in advertiser (?n=AR-10001) or by the long link of the request (?t=...).
// ?i=... is an invoice to anyone (0198), by the long link of its page.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const i = url.searchParams.get('i');
  if (i !== null) return (await invoiceFile(i)) ?? none();
  const n = url.searchParams.get('n') ?? '', t = url.searchParams.get('t') ?? '';
  const authId = await accountFrom(cookie(req, ACCOUNT_COOKIE));
  const okToken = /^[0-9a-f]{40,80}$/.test(t);
  if (!(okToken || (authId && /^AR-[0-9]{3,8}$/.test(n)))) return none();
  const r = await rpc<Parameters<typeof receiptPdf>[0] | null>('receipt_for', okToken ? { p_auth: null as unknown as string, p_token: t } : { p_auth: authId!, p_token: null as unknown as string, p_number: n }).catch(() => null);
  if (!r) return none();
  const pdf = await receiptPdf(r);
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="adrunners-${r.status === 'paid' ? 'receipt' : 'invoice'}-${r.number}.pdf"`,
    'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
