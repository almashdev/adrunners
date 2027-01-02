import { rpc } from '@/server/db';
import { RECEIPT_MAX, saveReceipt } from '@/server/expenses';
import { crossSite, json } from '@/server/request';
import { currentStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The receipt of an expense (0211). Order: same-site check, who is asking, the declared size before any byte is read, a rate limit, then the checks.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const staff = await currentStaff();
  if (!staff) return json({ ok: false, message: 'Your session ended. Sign in again.' }, 401);
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (!declared || declared > RECEIPT_MAX + 64 * 1024) return json({ ok: false, message: 'The file is larger than 15 MB.' }, 413);
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return json({ ok: false, message: 'The file could not be read. Try again.' }, 400);
  if ((await rpc<boolean>('rate_check', { p_key: `receipt:${staff.id}`, p_max: 120, p_window: '1 hour' }).catch(() => false)) !== true) return json({ ok: false, message: 'That is a lot of uploads in a short time. Wait a little and try again.' }, 429);
  const form = await req.formData().catch(() => null), file = form?.get('file');
  if (!(file instanceof File)) return json({ ok: false, message: 'Pick a file to upload.' }, 400);
  const out = await saveReceipt(staff, String(form?.get('id') ?? ''), file);
  return out.ok ? json({ ok: true }) : json({ ok: false, message: out.message }, out.status);
}
