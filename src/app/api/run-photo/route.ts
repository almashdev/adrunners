import { uploadKey } from '@almash/kit/uploads/server';
import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { crossSite, json } from '@/server/request';
import { addRunPhoto, dropRunPhoto, RUN_PHOTO_MAX } from '@/server/routes';
import { readSession } from '@/server/staff';
import { once } from '@/server/uploads';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

// A delivery photo of a run: add one (a file), or take one off (remove=1). Operations and Admins: the door says no to anyone
// else. Order: same-site check, who is asking, the declared size before any byte is read, a rate limit, then the checks.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const { staff } = await readSession(cookie(req, cookieName(SLUG)));
  if (!staff) return json({ ok: false, message: 'Your session ended. Sign in again.' }, 401);
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > RUN_PHOTO_MAX + 64 * 1024) return json({ ok: false, message: 'The photo is larger than 15 MB.' }, 413);
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return json({ ok: false, message: 'The photo could not be read. Try again.' }, 400);
  if ((await rpc<boolean>('rate_check', { p_key: `run-photo:${staff.id}`, p_max: 240, p_window: '1 hour' }).catch(() => false)) === false) return json({ ok: false, message: 'That is a lot of photos in a short time. Wait a little and try again.' }, 429);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, message: 'The photo could not be read. Try again.' }, 400); }
  if (form.get('remove') === '1') {
    const out = await dropRunPhoto(staff, String(form.get('id') ?? ''));
    return out.ok ? json({ ok: true }) : json({ ok: false, message: out.message }, out.status);
  }
  const file = form.get('file');
  if (!(file instanceof File)) return json({ ok: false, message: 'Pick a photo to add.' }, 400);
  const out = await once(`staff:${staff.id}`, 'run-photo', uploadKey(req.headers), () => addRunPhoto(staff, String(form.get('run_id') ?? ''), file));
  return out.ok ? json({ ok: true, id: out.id }) : json({ ok: false, message: out.message }, out.status);
}
