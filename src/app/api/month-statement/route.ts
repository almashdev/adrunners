import { statementFile } from '@/server/statement';
import { currentStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
// One monthly statement as PDF (0207): ?t= is the distributor's private link and m= the month; ?id= is for Finance and Admins (the database decides).
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, t = q.get('t'), id = q.get('id'), staff = id ? await currentStaff() : null;
  const r = t ? await statementFile({ token: t, month: q.get('m') ?? '' }) : id && staff ? await statementFile({ staff: staff.id, id }) : null;
  return r ?? new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
