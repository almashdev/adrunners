import { crossSite, json } from '@/server/request'
import { takeDocument } from '@/server/distributor-documents'

export const dynamic = 'force-dynamic'
// One document from the distributor's page (?kind=&ends_on=, checked before the body is read).
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (crossSite(req)) return json({ ok: false, message: 'This was sent from another website, so it was not accepted.' }, 403)
  const r = await takeDocument((await params).token, new URL(req.url).searchParams, req)
  return r.ok ? json({ ok: true }) : json({ ok: false, message: r.message }, r.status)
}
