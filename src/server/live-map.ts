import 'server-only';
import { cookies } from 'next/headers';
import { createLiveMapRoute, type Viewer } from '@almash/kit/live-map/server';
import { cookieName, open } from '@almash/kit/sso';
import type { FnName } from '@/lib/db/types';
import { env, SLUG } from '@/lib/env';
import { rpc } from './db';
import { currentStaff } from './staff';

// The Live map's read (REQ-112): the Visitors page's first paint, the staff route and the hub's signed route share one answer for
// 20 seconds. Sales and Admin open it; app.live_map checks the person again.
export const mapRpc = <T>(fn: string, args: Record<string, unknown>): Promise<T> => rpc<T>(fn as FnName, args);
const fromApp = new WeakMap<Request, Viewer>();
export const liveMap = createLiveMapRoute({
  rpc: mapRpc, roles: ['sales'],
  staff: async (req) => { const app = fromApp.get(req); if (app) return app; const s = await currentStaff(); return s ? { id: s.id, aal: s.session.aal, role: s.role } : null; }
});
/** The same answer for the phone app, whose person comes from the token and not from a cookie. */
export const liveMapForApp = (req: Request, who: Viewer): Promise<Response> => { fromApp.set(req, who); return liveMap.GET(req); };
/** A signed-in member of staff on the public site is not a visitor. The cookie's own seal is enough here: nothing is shown. */
export async function isStaffBrowser(): Promise<boolean> {
  const raw = (await cookies()).get(cookieName(SLUG))?.value;
  return !!raw && !!env.sessionSecret && !!(await open(raw, env.sessionSecret).catch(() => null));
}
