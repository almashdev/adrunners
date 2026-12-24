import { verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIp, crossSite, json, readJson } from '@/server/request';
import { pageEnquiry, pageTap } from '@/server/results';

export const dynamic = 'force-dynamic';
// A campaign page's own calls: a counted view or tap ({k}), or the contact form. Same guards as the other public forms.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  const b = await readJson(req, 6000);
  if (!b) return json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, 400);
  if (typeof b.k === 'string') { await pageTap(req, slug, b.k).catch(() => undefined); return new Response(null, { status: 204 }); }
  if (typeof b.website === 'string' && b.website.trim()) return json({ ok: true, message: 'Sent.' });
  const ip = clientIp(req);
  if (!(await verifyTurnstile({ secret: env.turnstileSecret, token: typeof b.turnstile === 'string' ? b.turnstile.slice(0, 2048) : undefined, ip: ip === 'unknown' ? null : ip, allowMissingSecret: !env.isProduction }))) {
    return json({ ok: false, message: 'We could not confirm you are a person. Tick the check again and send once more.' }, 400);
  }
  const r = await pageEnquiry(req, slug, b);
  return json({ ok: r.ok, message: r.message }, r.status ?? 200);
}
