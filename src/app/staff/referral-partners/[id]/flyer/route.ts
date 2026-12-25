import { flyerPdf } from '@/features/partners/flyer'
import { Refusal } from '@/server/db'
import { ADDRESS_SOON } from '@/lib/site-types'
import { currentStaff, door } from '@/server/staff'

// The partner's QR flyer as a PDF (0055). The database checks the role through the same read as the partner page.
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await currentStaff()
  if (!s) return new Response('Sign in to continue.', { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found.', { status: 404 })
  try {
    const v = await door<{ partner: { business_name: string; code: string; status: string; link: string | null } }>(s, 'staff_read', 'referral_partner', { id })
    if (v.partner.status !== 'active') return new Response('The flyer is ready once the partner is active.', { status: 422 })
    if (!v.partner.link) return new Response(ADDRESS_SOON, { status: 409 })
    const body = await flyerPdf({ business: v.partner.business_name, code: v.partner.code, link: v.partner.link })
    const name = `adrunners-flyer-${v.partner.code.toLowerCase()}.pdf`
    return new Response(Buffer.from(body), { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}"` } })
  } catch (e) { return new Response(e instanceof Refusal ? e.message : 'The flyer could not be made.', { status: 422 }) }
}
