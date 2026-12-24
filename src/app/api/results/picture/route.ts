import { crossSite, json } from '@/server/request';
import { readResults, savePicture } from '@/server/results';
import { ownerOf } from '@/server/results-owner';

export const dynamic = 'force-dynamic';
// The logo or the photo of a campaign page: a file adds it, no file takes it off.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  const size = Number(req.headers.get('content-length') ?? '0');
  if (!size || size > 6 * 1024 * 1024 + 64 * 1024) return json({ ok: false, message: 'The picture is larger than 6 MB.' }, 413);
  const form = await req.formData().catch(() => null), who = form ? await ownerOf(req, form.get('token'), form.get('booking')) : null;
  if (!form || !who) return json({ ok: false, message: 'That request was not found.' }, 404);
  const file = form.get('file');
  const r = await savePicture(req, who, String(form.get('which')), file instanceof File && file.size ? file : null);
  return r.ok ? json({ ok: true, message: r.message, data: await readResults(who).catch(() => null) }) : json({ ok: false, message: r.message }, r.status ?? 422);
}
