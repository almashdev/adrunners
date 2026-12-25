import { crossSite, json } from '@/server/request'
import { takeRoutePhoto } from '@/server/routes'

export const dynamic = 'force-dynamic'
// One photo from the distributor's page. The ids are in the address so the link and the route are checked before the body is read.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (crossSite(req)) return json({ ok: false, message: 'This was sent from another website, so it was not accepted.' }, 403)
  const q = new URL(req.url).searchParams
  const r = await takeRoutePhoto((await params).token, q.get('route') ?? '', q.get('id') ?? '', req)
  return r.ok ? json({ ok: true }) : json({ ok: false, message: r.message }, r.status)
}
