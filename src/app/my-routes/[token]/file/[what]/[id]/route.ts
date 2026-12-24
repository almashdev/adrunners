import { myRouteFile } from '@/server/routes'

export const dynamic = 'force-dynamic'
// A photo or the map of a route, for the distributor who has it (the link is checked in the database).
export async function GET(req: Request, { params }: { params: Promise<{ token: string; what: string; id: string }> }) {
  const { token, what, id } = await params
  return myRouteFile(token, what, id, new URL(req.url).searchParams.has('s'))
}
