import { notFound } from 'next/navigation'
import { isLinkToken } from '@almash/kit/payments'

// A link that cannot be a pay link answers a real 404 here, before the page's loading shape streams (a soft 404 otherwise).
export default async function PayLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  if (!isLinkToken((await params).token)) notFound()
  return children
}
