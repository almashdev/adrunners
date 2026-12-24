import { crossSite, json, readJson } from '@/server/request';
import { readResults, resultsDo } from '@/server/results';
import { ownerOf } from '@/server/results-owner';

export const dynamic = 'force-dynamic';
// The results section and the page editor ({token} for the advertiser, {booking} for staff): do = read or one change.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  const b = await readJson(req, 8000), who = b ? await ownerOf(req, b.token, b.booking) : null;
  if (!b || !who) return json({ ok: false, message: 'That request was not found.' }, 404);
  try {
    if (b.do !== 'read') { const r = await resultsDo(req, who, String(b.do), (b.p ?? {}) as Record<string, unknown>); if (!r.ok) return json({ ok: false, message: r.message }, r.status ?? 422); return json({ ok: true, message: r.message, data: await readResults(who) }); }
    const data = await readResults(who);
    return data ? json({ ok: true, data }) : json({ ok: false, message: 'That request was not found.' }, 404);
  } catch { return json({ ok: false, message: 'That did not load. Try again in a moment.' }, 503); }
}
