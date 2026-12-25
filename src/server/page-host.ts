import 'server-only';
import { rpc } from './db';

// The proxy's one question (0086): whose page does this host show, and how long does a visit count. An answer is kept for 30
// seconds, so a visit costs no database call and a page taken down stops on its own domain within that time.
export interface PageRoute { handle: string | null; ref_days: number }
const KEEP = 30_000, MOST = 500;
const seen = new Map<string, { at: number; v: PageRoute }>();

export async function pageRoute(host: string | null, now = Date.now()): Promise<PageRoute> {
  const key = host ?? '', hit = seen.get(key);
  if (hit && now - hit.at < KEEP) return hit.v;
  const v = await rpc<PageRoute>('page_route', { p_host: host });
  if (seen.size >= MOST) seen.clear();
  seen.set(key, { at: now, v });
  return v;
}
