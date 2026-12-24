import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { rpc } from '@/server/db';
import { crossSite, json } from '@/server/request';
import { MAP_MAX, saveRouteMap } from '@/server/routes';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A route's map: upload or replace (a file), or take it off (remove=1). Operations and Admins: the door says no to anyone
// else. Order: same-site check, who is asking, the declared size before any byte is read, a rate limit, then the checks.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const c = (req.headers.get('cookie') ?? '').split(/;\s*/).find((x) => x.startsWith(`${cookieName(SLUG)}=`));
  const { staff } = await readSession(c?.slice(cookieName(SLUG).length + 1));
  if (!staff) return json({ ok: false, message: 'Your session ended. Sign in again.' }, 401);
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > MAP_MAX + 64 * 1024) return json({ ok: false, message: 'The file is larger than 15 MB.' }, 413);
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return json({ ok: false, message: 'The file could not be read. Try again.' }, 400);
  if ((await rpc<boolean>('rate_check', { p_key: `routemap:${staff.id}`, p_max: 60, p_window: '1 hour' }).catch(() => false)) !== true) return json({ ok: false, message: 'That is a lot of uploads in a short time. Wait a little and try again.' }, 429);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, message: 'The file could not be read. Try again.' }, 400); }
  const file = form.get('file'), remove = form.get('remove') === '1';
  if (!remove && !(file instanceof File)) return json({ ok: false, message: 'Pick a file to upload.' }, 400);
  const out = await saveRouteMap(staff, String(form.get('id') ?? ''), remove ? null : (file as File));
  return out.ok ? json({ ok: true }) : json({ ok: false, message: out.message }, out.status);
}
