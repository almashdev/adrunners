import { crossSite, json } from '@/server/request';
import { printJobAct } from '@/server/print-job';

export const dynamic = 'force-dynamic';
const MAX = 12 * 1024 * 1024 + 64 * 1024;
// The printer's answer from the private page. Order: same-site check, the size from the request before any byte is read,
// then the rules in src/server/print-job.ts (rate limit, link, file type).
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the page and try again.' }, 403);
  const size = Number(req.headers.get('content-length') ?? '0');
  if (!size || size > MAX) return json({ ok: false, message: 'The photo is larger than 12 MB.' }, 413);
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return json({ ok: false, message: 'That could not be read. Try again.' }, 400);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, message: 'That could not be read. Try again.' }, 400); }
  const photo = form.get('photo');
  const r = await printJobAct((await ctx.params).token, (k) => { const v = form.get(k); return typeof v === 'string' ? v : ''; }, photo instanceof File ? photo : null, req.headers);
  return r.ok ? json({ ok: true }) : json({ ok: false, message: r.message }, r.status);
}
