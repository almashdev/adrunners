import { crossSite, json, readJson } from '@/server/request'
import { routeStep } from '@/server/routes'

export const dynamic = 'force-dynamic'
// One step on the distributor's page. JSON, not a form action, so the phone can hold it and send it again when it has signal.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (crossSite(req)) return json({ ok: false, message: 'This was sent from another website, so it was not accepted.' }, 403)
  const r = await routeStep((await params).token, await readJson(req))
  return r.ok ? json({ ok: true, page: r.page }) : json({ ok: false, message: r.message }, r.status)
}
