import Link from 'next/link'
import { btn, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'
import { readUnsubscribe } from '@/server/links'

export const metadata = meta({ title: 'Unsubscribe from Emails', description: 'Stop AdRunners tips and offers by email with one click. Emails about a campaign you booked still reach you.', path: '/unsubscribe', noindex: true })

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ e?: string; s?: string }> }) {
  const q = await searchParams
  const email = readUnsubscribe(q.e ?? null, q.s ?? null)
  if (email) await rpc('unsubscribe', { p_email: email })
  return (
    <Page tag="Email" title={email ? 'You are unsubscribed' : 'This link did not work'} trail={[['Home', '/'], ['Unsubscribe']]} path="/unsubscribe">
      <p className="max-w-xl text-mid">{email ? 'We will not send you AdRunners tips and offers again. Emails about a campaign you booked still reach you.' : 'The unsubscribe link is incomplete. Open it again from the email, or write to us and we will take you off the list.'}</p>
      <Link href="/" className={`${btn} mt-6`}>Go to the AdRunners home page</Link>
    </Page>
  )
}
