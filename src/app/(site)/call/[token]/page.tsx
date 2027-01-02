import { notFound } from 'next/navigation'
import { CallPicker } from '@/features/calls/CallPicker'
import { btn, card, Page } from '@/features/site/Page'
import { callTime } from '@/lib/clock'
import { meta } from '@/lib/page-meta'
import { callPage } from '@/server/calls'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Pick a time for a call', description: 'Choose when AdRunners calls you. Pick a day and a time that suit you, and change or cancel it on the same page.', path: '/call', noindex: true })

// Opened from a request page or from an email. The long link is the key: it shows the one call of that person and nothing else.
export default async function CallPageView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, p = await callPage(token)
  if (!p) notFound()
  return (
    <Page tag="Call" title={p.call ? 'Your call is booked' : 'Pick a time for a call'} trail={[['Home', '/'], ['Call']]} path="/call" lead={p.call ? undefined : p.kind === 'distributor' ? 'A person in Operations calls you about delivering for us.' : 'A person on our team calls you about your flyers, your area and the price.'}>
      <div className={`${card} max-w-2xl`} data-testid="call-page">
        {p.call && <><p className="font-display text-xl font-bold text-black">{callTime(p.call.starts_at)}</p>
          <p className="mt-1 text-base text-mid">Toronto time. We call the number that ends in {p.phone_end}{p.number ? ` about request ${p.number}` : ''}.</p></>}
        <CallPicker token={token} page={p} btn={btn} />
      </div>
    </Page>
  )
}
