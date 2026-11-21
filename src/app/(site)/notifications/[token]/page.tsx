import { NotifyChoices, type NotifyView } from '@/features/choices/NotifyChoices'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Email Choices', description: 'Choose what AdRunners sends you by email, text and phone alert, how often, and your quiet hours.', path: '/notifications', noindex: true })

// Opened from the link at the foot of any email: the choices of the person the email was for, without signing in. The
// link holds no address; it opens these choices only (never a request, a payment or the account).
export default async function NotificationsByLink({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token
  const view = /^[0-9a-f]{64}$/.test(token) ? await rpc<NotifyView | null>('notify_by_token', { p_token: token }).catch(() => null) : null
  return (
    <Page tag="Your choices" title="What we send you" trail={[['Home', '/'], ['Email choices']]} path="/notifications">
      {view ? <><p className="mb-6 max-w-2xl text-black">Choose what reaches you by email, text and phone alert. Every update also shows in your account.</p><NotifyChoices view={view} as="token" token={token} /></>
        : <p role="alert" className="text-black">This link is not valid any more. Open the link in a newer email from us, or sign in and open Email choices in your account.</p>}
    </Page>
  )
}
