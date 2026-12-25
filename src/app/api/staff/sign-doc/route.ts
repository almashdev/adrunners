import { MAX_MB } from '@/features/documents/model';
import { crossSite, json, readForm } from '@/server/request';
import { uploadDoc } from '@/server/sign-doc';
import { staffOf } from '@/server/staff-request';

export const dynamic = 'force-dynamic';
// A PDF to send for signing. Order: same-site check, who is asking, the size while it arrives, then the bytes and the database.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const staff = await staffOf(req);
  if (!staff) return json({ ok: false, message: 'Your session ended. Sign in again.' }, 401);
  if (Number(req.headers.get('content-length') ?? '0') > MAX_MB * 1024 * 1024 + 64 * 1024) return json({ ok: false, message: `The file is larger than ${MAX_MB} MB.` }, 413);
  const form = await readForm(req, MAX_MB * 1024 * 1024 + 64 * 1024);
  if (!form) return json({ ok: false, message: 'The file could not be read. Try again.' }, 400);
  const r = await uploadDoc(staff, form);
  return r.ok ? json(r) : json({ ok: false, message: r.message }, r.status);
}
