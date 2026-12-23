import 'server-only'
import { rpc } from '@/server/db'
import { storage } from '@/integrations/storage'

type Shot = { path: string; mime: string }
const H = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" }

/** One picture of a bug report, for the website and the app. The database decides who may read the report. */
export async function bugPicture(staffId: string, id: string, n: number): Promise<Response> {
  const b = await rpc<{ screenshots?: Shot[] } | null>('bug_reports_read', { p_by: staffId, p: { id } }).catch(() => null)
  const shot = b?.screenshots?.[n]
  const got = shot && /^bug-reports\//.test(shot.path) ? await (await storage())?.get(shot.path) : null
  if (!shot || !got) return new Response('No such picture.', { status: 404, headers: H })
  return new Response(Buffer.from(got.body), { headers: { 'content-type': ['image/png', 'image/jpeg', 'image/webp'].includes(shot.mime) ? shot.mime : 'application/octet-stream', ...H } })
}
