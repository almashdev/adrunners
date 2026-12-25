import { deliveryPhoto, deliveryReport } from '@/server/routes'

export const dynamic = 'force-dynamic'
// A photo staff picked for the advertiser, or the delivery report (id "report"). The request's own link is the key.
export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params
  return id === 'report' ? deliveryReport(token) : deliveryPhoto(token, id, new URL(req.url).searchParams.has('s'))
}
