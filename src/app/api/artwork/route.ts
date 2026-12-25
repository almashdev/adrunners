import { addressKey } from '@almash/kit/security';
import { cookieName } from '@almash/kit/sso';
import { env, SLUG } from '@/lib/env';
import { ACCOUNT_COOKIE, accountFrom } from '@/server/account';
import { saveArtwork, sentLabel, type Who } from '@/server/artwork';
import { uploadKey } from '@almash/kit/uploads/server';
import { rpc } from '@/server/db';
import { clientIp, crossSite, json } from '@/server/request';
import { readSession } from '@/server/staff';
import { once } from '@/server/uploads';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

// Artwork upload: a signed-in advertiser (for their own slot booking) or a staff member. Order: same-site check,
// who is asking, the size from the request before any byte is read, a rate limit, then the checks in saveArtwork.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const { staff } = await readSession(cookie(req, cookieName(SLUG)));
  const authId = staff ? null : await accountFrom(cookie(req, ACCOUNT_COOKIE));
  const who: Who | null = staff ? { staffId: staff.id } : authId ? { authId } : null;
  if (!who) return json({ ok: false, message: 'Sign in to upload artwork.' }, 401);
  const maxMb = Math.min(Number(await rpc<number>('setting_int', { p_key: 'artwork_max_mb', p_default: 25 })) || 25, 25);
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > maxMb * 1024 * 1024 + 64 * 1024) return json({ ok: false, message: `The file is larger than ${maxMb} MB.` }, 413);
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return json({ ok: false, message: 'The file could not be read. Try again.' }, 400);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if ((await rpc<boolean>('rate_check', { p_key: `artwork:${'staffId' in who ? who.staffId : who.authId}:${key ?? 'x'}`, p_max: 60, p_window: '1 hour' }).catch(() => false)) === false) {
    return json({ ok: false, message: 'That is a lot of uploads in a short time. Wait a little and try again.' }, 429);
  }
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, message: 'The file could not be read. Try again.' }, 400); }
  const file = form.get('file');
  if (!(file instanceof File)) return json({ ok: false, message: 'Pick a file to upload.' }, 400);
  const out = await once('staffId' in who ? `staff:${who.staffId}` : who.authId, 'artwork', uploadKey(req.headers), () => saveArtwork(who, String(form.get('booking_id') ?? ''), file, maxMb, sentLabel(form)));
  return out.ok ? json({ ok: true, id: out.id }) : json({ ok: false, message: out.message }, out.status);
}
