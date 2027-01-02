import { programTermsLink } from '@/server/program-terms'

export const dynamic = 'force-dynamic'
// The button "Read and sign" on the distributor's page: their own copy of the program terms, on the same page as the link in the email.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, path = await programTermsLink(token)
  return new Response(null, { status: 303, headers: { location: path ?? `/my-routes/${encodeURIComponent(token)}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } })
}
