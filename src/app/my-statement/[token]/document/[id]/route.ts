import { myDocumentFile } from '@/server/distributor-documents'

export const dynamic = 'force-dynamic'
// A distributor's own document (the link is checked in the database, and every opening is logged).
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params
  return myDocumentFile(token, id)
}
