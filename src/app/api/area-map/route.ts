import { uploadKey } from '@almash/kit/uploads/server';
import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { clearAreaMap, saveAreaMap } from '@/server/area-map';
import { Refusal } from '@/server/db';
import { crossSite, json } from '@/server/request';
import { readSession } from '@/server/staff';
import { once } from '@/server/uploads';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

// An area's coverage map: upload or replace (a file), or take it off (remove=1). Admin only: the door says no to
// anyone else. Order: same-site check, who is asking, the declared size before any byte is read, then the checks.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const { staff } = await readSession(cookie(req, cookieName(SLUG)));
  if (!staff) return json({ ok: false, message: 'Your session ended. Sign in again.' }, 401);
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > 15 * 1024 * 1024 + 64 * 1024) return json({ ok: false, message: 'The file is larger than 15 MB.' }, 413);
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return json({ ok: false, message: 'The file could not be read. Try again.' }, 400);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, message: 'The file could not be read. Try again.' }, 400); }
  const areaId = String(form.get('area_id') ?? '');
  if (form.get('remove') === '1') {
    try { await clearAreaMap(staff, areaId); return json({ ok: true }); }
    catch (e) { return json({ ok: false, message: e instanceof Refusal ? e.message : 'We could not do that just now. Try again in a moment.' }, 409); }
  }
  const file = form.get('file');
  if (!(file instanceof File)) return json({ ok: false, message: 'Pick a file to upload.' }, 400);
  const out = await once(`staff:${staff.id}`, 'area-map', uploadKey(req.headers), () => saveAreaMap(staff, areaId, file, String(form.get('label') ?? '')));
  return out.ok ? json({ ok: true }) : json({ ok: false, message: out.message }, out.status);
}
