import { rpc } from '@/server/db';
import { slotPass, walletReady } from '@/server/wallet';

// A paid slot as an Apple Wallet pass, for the person who holds the request link. 404 until the Apple certificate is set up
// and for any request that is not paid and booked.
export const dynamic = 'force-dynamic';
const BOOKED = new Set(['booked', 'artwork_ok', 'printed', 'delivered']);
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  if (!walletReady() || !/^[0-9a-f]{64}$/.test(token)) return new Response('Not found', { status: 404 });
  const r = await rpc<{ number: string; status: string; area: string | null; run_date: string | null; slot_type: string } | null>('my_request', { p_token: token }).catch(() => null);
  if (!r || !BOOKED.has(r.status)) return new Response('Not found', { status: 404 });
  const pass = await slotPass(r, r.status === 'delivered' ? 'Delivered' : 'Booked', `${new URL(req.url).origin}/my-request/${token}`);
  return new Response(Buffer.from(pass), { headers: { 'content-type': 'application/vnd.apple.pkpass', 'content-disposition': `attachment; filename="${r.number}.pkpass"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
