import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { attachDesign, DESIGN_BODY_MAX } from '@/server/design';
import { clientIp, crossSite, json, readJson } from '@/server/request';

export const dynamic = 'force-dynamic';
// "Use this on my request": the design becomes the artwork file of the request behind the private link.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  if (Number(req.headers.get('content-length') ?? '0') > DESIGN_BODY_MAX) return json({ ok: false, message: 'Your pictures are too large. Pick smaller ones.' }, 413);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (!key || (await rpc<boolean>('rate_check', { p_key: `designattach:${key}`, p_max: 15, p_window: '1 hour' }).catch(() => false)) === false) return json({ ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' }, 429);
  const b = await readJson(req, DESIGN_BODY_MAX);
  const maxMb = Math.min(Number(await rpc<number>('setting_int', { p_key: 'artwork_max_mb', p_default: 25 })) || 25, 25);
  const r = await attachDesign(req, String(b?.token ?? ''), b, maxMb).catch(() => ({ ok: false as const, status: 503, message: 'That did not go through. Try again in a moment.' }));
  return json(r, r.ok ? 200 : ('status' in r ? r.status : undefined) ?? 422);
}
