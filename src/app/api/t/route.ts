import { visitSeen, type VisitEvent } from '@almash/kit/live-map/beacon';
import { pageField } from '@almash/kit/track';
import { addressKey, isCrawler } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { isStaffBrowser, mapRpc } from '@/server/live-map';
import { clientIp, crossSite, readJson } from '@/server/request';

export const dynamic = 'force-dynamic';
// The first-party beacon. No cookie and no address stored: the visitor key is a salted hash that changes every day.
// The Live map (kit live-map) hears of the visit too: a page opened, still open (every 45 seconds) and closed.
const SKIP = /^\/(sign-up|reset-password|auth|pay|invoice|gift-cards\/[^/]+|r|my-request|my-partner|my-statement|my-routes|print-job|sign|review|waitlist|call|notifications|q|unsubscribe)(\/|$)/i;
const KINDS = new Set(['page', 'calculator', 'estimate_open', 'form_start', 'form_sent', 'call', 'email', 'area', 'run_pick']);
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  if (crossSite(req) || isCrawler(req.headers.get('user-agent'))) return done;
  const b = await readJson(req, 2000);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (!b || !key || typeof b.k !== 'string' || typeof b.p !== 'string') return done;
  const sign = b.k === 'beat' || b.k === 'end';
  if ((!sign && !KINDS.has(b.k)) || (await isStaffBrowser())) return done; // staff on the site are not visitors
  if ((await rpc<boolean>('rate_check', { p_key: `${sign ? 'tb' : 't'}:${key}`, p_max: sign ? 600 : 240, p_window: '1 hour' }).catch(() => false)) !== true) return done;
  const ref = pageField(b.r) ?? null;
  const utm = b.u && typeof b.u === 'object' ? Object.fromEntries(Object.entries(b.u as Record<string, unknown>).filter(([k, v]) => /^utm_[a-z]+$/.test(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 100)])) : {};
  const seen = (event: VisitEvent) => visitSeen(mapRpc, { headers: req.headers, event, path: pageField(b.p, 500), visitor: key, referrer: ref, utm: { source: utm.utm_source, medium: utm.utm_medium } }, { skip: SKIP, host: (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(':')[0], allowHeadless: env.appEnv !== 'production' });
  if (sign) { await seen(b.k as VisitEvent); return done; }
  const detail = b.d && typeof b.d === 'object' ? Object.fromEntries(Object.entries(b.d as Record<string, unknown>).slice(0, 6).map(([k, v]) => [k.slice(0, 30), String(v).slice(0, 100)])) : {};
  await rpc('track', { p_visitor: key, p_kind: b.k, p_path: pageField(b.p, 500), p_referrer: ref, p_utm: utm, p_detail: detail }).catch(() => undefined);
  if (b.k === 'page') await seen('page');
  return done;
}
