import { currentAccount } from '@/server/account';
import { searchAccount } from '@/server/account-search';
import { rpc } from '@/server/db';

// The signed-in advertiser's own records for the search box (kit search, `mineUrl`). Never cached; nothing without a sign-in.
export const dynamic = 'force-dynamic';
const answer = (b: object) => Response.json(b, { headers: { 'cache-control': 'private, no-store' } });
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 60), a = await currentAccount().catch(() => null);
  if (!a) return answer({ q, groups: [], signedIn: false });
  if ((await rpc<boolean>('rate_check', { p_key: `account-search:${a.authId}`, p_max: 240, p_window: '1 hour' }).catch(() => false)) !== true) return answer({ q, groups: [], signedIn: true, message: 'That is a lot of searches. Wait a little and try again.' });
  try { return answer({ q, groups: await searchAccount(a.authId, q), signedIn: true }); }
  catch { return answer({ q, groups: [], signedIn: true, message: 'Your own records did not load. Try again in a moment.' }); }
}
