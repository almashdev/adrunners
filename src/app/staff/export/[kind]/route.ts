import { cookieName } from '@almash/kit/sso';
import { csvCell } from '@/lib/csv';
import { SLUG } from '@/lib/env';
import { door, readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
const cookie = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
// A CSV of leads, advertisers, slot requests, fees or payments for the staff roles the database allows.
export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  const { staff } = await readSession(cookie(req, cookieName(SLUG)));
  if (!staff || !['leads', 'advertisers', 'bookings', 'fees', 'payments'].includes(kind)) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const d = await door<{ columns: string[]; rows: unknown[][] }>(staff, 'staff_read', 'export', { kind }).catch(() => null);
  if (!d) return new Response('This export is not available to your role.', { status: 403, headers: { 'cache-control': 'no-store' } });
  const csv = [d.columns, ...d.rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="adrunners-${kind}.csv"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
