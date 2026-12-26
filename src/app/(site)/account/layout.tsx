import { AccountBar } from '@/features/account/AccountBar'
import { headers } from 'next/headers'
import { FileTray } from '@/features/uploads/Trays'
import { requireAccount } from '@/server/account'

// The sign-in gate runs here, before the page's loading shape streams, so a visitor without a valid account cookie gets a
// real redirect (307) to the sign-in page instead of a page that redirects itself after it started (a 200).
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const account = await requireAccount((await headers()).get('x-path') ?? '/account')
  return <>{children}<AccountBar /><FileTray as="account" user={account.id} /></>
}
