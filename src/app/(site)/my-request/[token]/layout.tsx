import { notFound } from 'next/navigation'

// A link that cannot be a request link answers a real 404 here, before the page's loading shape streams (a soft 404 otherwise).
export default async function MyRequestLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  if (!/^[0-9a-f]{64}$/.test((await params).token)) notFound()
  return children
}
