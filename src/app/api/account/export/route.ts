import { ACCOUNT_COOKIE, accountFrom } from '@/server/account';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

// Everything we hold that is the signed-in advertiser's, as one JSON file.
export async function GET(req: Request) {
  const authId = await accountFrom(cookie(req, ACCOUNT_COOKIE));
  const data = authId ? await rpc('advertiser_export', { p_auth: authId }).catch(() => null) : null;
  if (!data) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(JSON.stringify(data, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="adrunners-my-data.json"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
