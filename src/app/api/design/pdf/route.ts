import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { BUSY, Busy, designPdf, DESIGN_BODY_MAX, pdfName, readJob } from '@/server/design';
import { clientIp, crossSite, json, readJson } from '@/server/request';

export const dynamic = 'force-dynamic';
// The print file of a design. No account needed; nothing is stored.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  if (Number(req.headers.get('content-length') ?? '0') > DESIGN_BODY_MAX) return json({ ok: false, message: 'Your pictures are too large. Pick smaller ones.' }, 413);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (!key || (await rpc<boolean>('rate_check', { p_key: `design:${key}`, p_max: 40, p_window: '1 hour' }).catch(() => false)) === false) return json({ ok: false, message: 'That is a lot of files in a short time. Wait a little and try again.' }, 429);
  const r = readJob(await readJson(req, DESIGN_BODY_MAX));
  if (!r.ok) return json({ ok: false, message: r.message }, 400);
  try {
    return new Response((await designPdf(r.job)) as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${pdfName(r.job.design)}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof Busy) return json({ ok: false, message: BUSY }, 503);
    console.error(`design pdf failed: ${e instanceof Error ? e.name : 'error'}`); return json({ ok: false, message: 'The file could not be made. Try a different picture, or try again in a moment.' }, 422);
  }
}
