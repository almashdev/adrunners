import { REF_COOKIE, isRefCode } from '@/features/partners/model';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';

// A referral partner's link (0054): adrunners.ca/r/<CODE>, also the QR code on their flyer. The code is kept in the
// visitor's browser for the days in Settings and goes with their slot request; the database ties it only to an active
// partner. The visitor lands on the slot request form with the code filled in.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const to = new URL('/request', req.url);
  if (!isRefCode(code)) return Response.redirect(to, 307);
  const days = await rpc<number>('setting_int', { p_key: 'referral_cookie_days', p_default: 60 }).catch(() => 60);
  const age = Math.max(1, Math.min(Number(days) || 60, 365)) * 86400;
  return new Response(null, { status: 307, headers: { location: to.pathname + `?ref=${code}`, 'set-cookie': `${REF_COOKIE}=${code}; Path=/; Max-Age=${age}; SameSite=Lax; Secure; HttpOnly`, 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });
}
