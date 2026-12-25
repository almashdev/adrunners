import { rpc } from '@/server/db';
import { readUnsubscribe } from '@/server/links';
import { json } from '@/server/request';

export const dynamic = 'force-dynamic';
// One-click unsubscribe (List-Unsubscribe-Post). The link is signed; it ends marketing email from AdRunners only.
export async function POST(req: Request) {
  const u = new URL(req.url);
  const email = readUnsubscribe(u.searchParams.get('e'), u.searchParams.get('s'));
  if (!email) return json({ ok: false }, 400);
  await rpc('unsubscribe', { p_email: email });
  return json({ ok: true });
}
// A mail app that opens the header's link instead of posting to it lands on the page that does the same.
export function GET(req: Request) {
  return new Response(null, { status: 307, headers: { location: `/unsubscribe${new URL(req.url).search}` } });
}
