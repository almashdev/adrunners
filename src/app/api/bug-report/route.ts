import { cookieName } from '@almash/kit/sso'
import { SLUG } from '@/lib/env'
import { bugPicture } from '@/server/bug-picture'
import { saveBugReport } from '@/server/bug-report'
import { crossSite } from '@/server/request'
import { readSession } from '@/server/staff'

// Report a bug (0069, kit bug-report): POST takes what a BugReportButton sends: a picture ahead of its report, or the report. GET ?id=<report>&n=<i>: one picture, for its reporter or an Admin
// (the database decides who may read the report). Never cached.
export const dynamic = 'force-dynamic'
const H = { 'cache-control': 'private, no-store' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const cookie = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(SLUG)}=`))?.slice(cookieName(SLUG).length + 1)

export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, { status: 403, headers: H })
  const { staff } = await readSession(cookie(req))
  if (!staff) return Response.json({ ok: false, message: 'Sign in again.' }, { status: 401, headers: H })
  return saveBugReport(req, staff.id)
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const id = q.get('id') ?? '', n = Number(q.get('n') ?? 0)
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n > 5) return new Response('Unknown picture.', { status: 400, headers: H })
  const { staff } = await readSession(cookie(req))
  if (!staff) return new Response('Sign in again.', { status: 401, headers: H })
  return bugPicture(staff.id, id, n)
}
