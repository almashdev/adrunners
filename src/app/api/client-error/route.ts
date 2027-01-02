import { pageField } from '@almash/kit/track';
import { clientErrorKind, withPart } from '@almash/kit/client-error';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';
import { clientIp, crossSite, json, readJson } from '@/server/request';

export const dynamic = 'force-dynamic';
// Errors the browser caught on our pages (the error page sends them) and the phone app's own reports (kit startErrorReports). Words only, capped per visitor and per hour.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false }, 403);
  const body = await readJson(req, 12_000);   // the phone app sends up to 4,000 characters of stack
  if (!body || typeof body.message !== 'string') return json({ ok: false }, 400);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if ((await rpc<boolean>('rate_check', { p_key: `cerr:${key ?? 'x'}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) === false) return json({ ok: true });
  // an email address or a long number in the message is cut out before it is stored
  const clean = (v: unknown, n: number) => String(v ?? '').replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/\d{7,}/g, '[number]').slice(0, n);
  // the part of the site that failed stands behind the words (kit withPart)
  const origin = new URL(req.url).origin;
  const row = { message: withPart(clean(body.message, 500), typeof body.stack === 'string' ? body.stack : null, origin), path: clean(pageField(body.path), 300) || '/', digest: clean(body.digest, 80) };
  await rpc('client_error_add', { p: row }).catch(() => undefined);
  // a real crash of the site's own code (kit clientErrorKind) adds to the open To do of its error (0045)
  if (row.message && clientErrorKind({ message: row.message, stack: typeof body.stack === 'string' ? body.stack : null, origin }) === 'crash') await rpc('site_error_log', { p: { kind: 'crash', ...row, digest: row.digest || undefined } }).catch(() => undefined);
  return json({ ok: true });
}
