import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
// The IndexNow key file. Search engines read it to check that the pages we send them are ours. 404 while the key is blank.
export async function GET() {
  const key = await rpc<string | null>('setting_text', { p_key: 'indexnow_key' }).catch(() => null);
  if (!key || !/^[a-z0-9-]{8,128}$/i.test(key)) return new Response('Not found', { status: 404 });
  return new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
