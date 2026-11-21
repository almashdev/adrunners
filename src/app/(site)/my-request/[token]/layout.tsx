import { notFound } from 'next/navigation'

// A link that cannot be a request link answers a real 404 here, before any read. There is no loading.tsx on this page:
// an unknown link must answer a real 404 too, never a streamed 200 (docs/almash-port/design-rules-reels.md, HTTP status).
export default async function MyRequestLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  if (!/^[0-9a-f]{64}$/.test((await params).token)) notFound()
  return children
}
