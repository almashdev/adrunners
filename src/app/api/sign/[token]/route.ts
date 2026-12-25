import { after } from 'next/server';
import { setting } from '@/lib/site-types';
import { runDocumentJobs } from '@/server/documents';
import { crossSite, json, readJson } from '@/server/request';
import { signDocFile, signDocSign } from '@/server/sign-doc';
import { siteData } from '@/server/site';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ token: string }> };
/** The PDF to read, or the signed copy after signing. */
export async function GET(req: Request, ctx: Ctx) { return signDocFile((await ctx.params).token, req.headers); }
/** The signature. The signed copy is made right after the answer; the minute tick makes it when that fails. */
export async function POST(req: Request, ctx: Ctx) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the page and try again.' }, 403);
  const b = await readJson(req, 900_000);
  if (!b) return json({ ok: false, message: 'That could not be read. Try again.' }, 400);
  const r = await signDocSign((await ctx.params).token, b, req.headers);
  if (!r.ok) return json({ ok: false, message: r.message }, r.status);
  after(async () => { await runDocumentJobs(setting(await siteData(), 'site_origin')).catch(() => undefined); });
  return json({ ok: true });
}
