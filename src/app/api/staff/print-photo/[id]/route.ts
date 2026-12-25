import { cookieName } from '@almash/kit/sso';
import { SLUG } from '@/lib/env';
import { storedDownload } from '@/server/print-job';
import { door, readSession } from '@/server/staff';

export const dynamic = 'force-dynamic';
// The printer's photo of a delivery, for staff who may see print orders (the database decides).
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const value = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1);
  const { staff } = await readSession(value);
  const f = staff && /^[0-9a-f-]{36}$/.test(id) ? await door<{ storage_key: string; number: string } | null>(staff, 'staff_read', 'print_photo', { id }).catch(() => null) : null;
  return storedDownload(f, `${f?.number ?? 'order'}-delivery`);
}
