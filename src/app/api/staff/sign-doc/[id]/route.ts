import { setting } from '@/lib/site-types';
import { crossSite, json, readJson } from '@/server/request';
import { docLink, saveDoc, sendDoc, staffDocFile } from '@/server/sign-doc';
import { siteData } from '@/server/site';
import { staffOf } from '@/server/staff-request';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
/** The PDF of a document to sign, for staff who may see it (the database decides). */
export async function GET(req: Request, ctx: Ctx) { return staffDocFile(await staffOf(req), (await ctx.params).id); }
/** `what`: save (details, places), send, or link. */
export async function POST(req: Request, ctx: Ctx) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const staff = await staffOf(req);
  if (!staff) return json({ ok: false, message: 'Your session ended. Sign in again.' }, 401);
  const b = await readJson(req, 200_000), { id } = await ctx.params;
  const r = !b ? { ok: false as const, status: 400, message: 'That could not be read. Try again.' } : b.what === 'send' ? await sendDoc(staff, id, b.updated_at)
    : b.what === 'link' ? await docLink(staff, id, setting(await siteData(), 'site_origin')) : await saveDoc(staff, id, b);
  return r.ok ? json(r) : json({ ok: false, message: r.message }, r.status);
}
