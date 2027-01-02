import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { staffDocumentFile } from '@/server/distributor-documents';
import { readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
// A distributor's document for Operations and Admins (the database decides and logs the opening).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = (req.headers.get('cookie') ?? '').split(/;\s*/).find((x) => x.startsWith(`${cookieName(SLUG)}=`));
  const { staff } = await readSession(c?.slice(cookieName(SLUG).length + 1));
  if (!staff) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return staffDocumentFile(staff, (await params).id);
}
