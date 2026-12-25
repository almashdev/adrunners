import Link from 'next/link'
import { notFound } from 'next/navigation'
import { runDate } from '@/features/request/OpenRuns'
import { btn, card, Page } from '@/features/site/Page'
import { GiveBack } from '@/features/waitlist/GiveBack'
import { dayClock } from '@/lib/clock'
import { meta } from '@/lib/page-meta'
import { placeView } from '@/server/waitlist'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your place on the waitlist', description: 'A place opened on an AdRunners run. Take it before the time runs out, or give it to the next business in line.', path: '/waitlist', noindex: true })

// Opened from the waitlist email. The link holds the place until the time shown; the request form uses the same link.
export default async function WaitlistPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, w = await placeView(token)
  if (!w) notFound()
  const open = w.status === 'offered', where = `${w.area_name}, ${runDate(w.run_date)}`
  const title = open ? 'A place opened for you' : w.status === 'claimed' ? 'You took this place' : w.status === 'left' ? 'You gave this place back' : w.status === 'waiting' ? 'You are in line' : 'This place is gone'
  return (
    <Page tag="Waitlist" title={title} trail={[['Home', '/'], ['Waitlist']]} path="/waitlist">
      <div className={`${card} max-w-xl`} data-testid="waitlist-place">
        <p className="font-display text-xl font-bold text-black">{where}</p><p className="mt-1 text-base text-mid">{w.industry_name}</p>
        {open ? <><p className="mt-4 text-base text-black">We hold it until <strong>{dayClock(w.hold_until!)}</strong> for you. Sending the request is free and books nothing.</p>
          <Link href={`/request?hold=${token}`} prefetch={false} className={`${btn} mt-5`}>Take this place</Link><GiveBack token={token} /></>
          : w.status === 'claimed' ? <p className="mt-4 text-base text-black">Your request is in. The link to it is in your email.</p>
          : w.status === 'waiting' ? <p className="mt-4 text-base text-black">We email you if a place opens.</p>
          : <><p className="mt-4 text-base text-black">{w.status === 'left' ? 'It went to the next business in line.' : 'The time ran out, so it went to the next business in line.'} Other dates and areas are open.</p><Link href={`/request?area=${w.area}`} className={`${btn} mt-5`}>See open dates</Link></>}
      </div>
    </Page>
  )
}
