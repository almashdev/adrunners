import { pageField } from '@almash/kit/track';
import { addressKey, isCrawler } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { clientIp, crossSite, readJson } from '@/server/request';

export const dynamic = 'force-dynamic';
// The first-party beacon. No cookie and no address stored: the visitor key is a salted hash that changes every day.
const KINDS = new Set(['page', 'calculator', 'estimate_open', 'form_start', 'form_sent', 'call', 'email', 'area', 'run_pick']);
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  if (crossSite(req) || isCrawler(req.headers.get('user-agent'))) return done;
  const b = await readJson(req, 2000);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (!b || !key || typeof b.k !== 'string' || !KINDS.has(b.k) || typeof b.p !== 'string') return done;
  if ((await rpc<boolean>('rate_check', { p_key: `t:${key}`, p_max: 240, p_window: '1 hour' }).catch(() => false)) !== true) return done;
  const ref = pageField(b.r) ?? null;
  const utm = b.u && typeof b.u === 'object' ? Object.fromEntries(Object.entries(b.u as Record<string, unknown>).filter(([k, v]) => /^utm_[a-z]+$/.test(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 100)])) : {};
  const detail = b.d && typeof b.d === 'object' ? Object.fromEntries(Object.entries(b.d as Record<string, unknown>).slice(0, 6).map(([k, v]) => [k.slice(0, 30), String(v).slice(0, 100)])) : {};
  await rpc('track', { p_visitor: key, p_kind: b.k, p_path: pageField(b.p, 500), p_referrer: ref, p_utm: utm, p_detail: detail }).catch(() => undefined);
  return done;
}
