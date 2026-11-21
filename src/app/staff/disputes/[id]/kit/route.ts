import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { disputeKitPdf, type Kit } from '@/server/pdf';
import { door, readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

// The dispute kit as a PDF, for Finance and Admin only (the database decides; anyone else gets the same 404).
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { staff } = await readSession(cookie(req, cookieName(SLUG)));
  const none = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!staff || !/^[A-Za-z0-9_]{3,100}$/.test(id)) return none;
  const kit = await door<Kit>(staff, 'staff_read', 'dispute_kit', { id }).catch(() => null);
  if (!kit) return none;
  const pdf = await disputeKitPdf(kit);
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="dispute-kit-${id}.pdf"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
