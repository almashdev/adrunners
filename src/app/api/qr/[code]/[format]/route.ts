import { ADDRESS_SOON } from '@/lib/site-types';
import { SCAN_CODE } from '@/features/results/model';
import { qrFile } from '@/server/qr-file';

export const dynamic = 'force-dynamic';
// The counted QR code of a slot booking as a file for print. The code itself is printed on thousands of pieces, so it is no secret.
export async function GET(_req: Request, { params }: { params: Promise<{ code: string; format: string }> }) {
  const { code, format } = await params;
  if (!SCAN_CODE.test(code) || !['svg', 'png', 'pdf'].includes(format)) return new Response('Not found', { status: 404 });
  const f = await qrFile(code, format as 'svg' | 'png' | 'pdf');
  if (!f) return new Response(ADDRESS_SOON, { status: 409, headers: { 'cache-control': 'no-store' } });
  return new Response(f.body as BodyInit, { headers: { 'content-type': f.type, 'content-disposition': `attachment; filename="adrunners-qr-${code}.${format}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600', 'x-robots-tag': 'noindex' } });
}
