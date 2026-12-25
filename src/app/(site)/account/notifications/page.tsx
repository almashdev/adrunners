import { BrowserAlerts } from '@/features/alerts/BrowserAlerts'
import { AccountTop } from '@/features/choices/AccountSections'
import { NotifyChoices, type NotifyView } from '@/features/choices/NotifyChoices'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { webPushKeys } from '@/integrations/push'
import { requireAccount } from '@/server/account'
import { rpc } from '@/server/db'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Email Choices', description: 'Choose what AdRunners sends you by email, text and phone alert, how often, and your quiet hours.', path: '/account/notifications', noindex: true })

export default async function AccountNotifications() {
  const a = await requireAccount('/account/notifications')
  const view = await rpc<NotifyView & { token?: string }>('advertiser_notify', { p_auth: a.authId })
  const publicKey = webPushKeys()?.publicKey
  return (
    <Page tag="Your account" title="What we send you" trail={[['Home', '/'], ['Your account', '/account'], ['Email choices']]} path="/account/notifications">
      <AccountTop />
      <p className="mb-6 max-w-2xl text-black">Choose what reaches you by email, text and phone alert. Every update also shows in your account.</p>
      <NotifyChoices view={view} as="account" />
      {publicKey && <BrowserAlerts as="advertiser" publicKey={publicKey} />}
    </Page>
  )
}
