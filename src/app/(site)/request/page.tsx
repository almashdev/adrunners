import { cookies } from 'next/headers'
import { REF_COOKIE, isRefCode } from '@/features/partners/model'
import { RequestForm } from '@/features/request/RequestForm'
import { Page } from '@/features/site/Page'
import { SiteProvider } from '@/features/site/SiteContext'
import { dayClock } from '@/lib/clock'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { rpc } from '@/server/db'
import { siteDataFresh } from '@/server/site'
import { placeView } from '@/server/waitlist'

interface Again { area: string | null; slot_type: string; industry: string | null; quantity: number | null; landing_page: boolean; name: string | null; business: string | null; email: string | null; phone: string | null; run_id: string | null }
const has = (v: string | null | undefined) => v ?? ''

const PATH = '/request'
export const metadata = meta({ title: 'Request an Ad Slot on a Run', path: PATH,
  description: 'Pick your area and run date, tell us your industry and quantity, and ask for your slot on the next AdRunners door hanger or flyer run.' })

// Slots are read fresh here (not from the shared copy), so the dates and the slots left are current.
export default async function RequestPage({ searchParams }: { searchParams: Promise<{ area?: string; run?: string; promo?: string; ref?: string; hold?: string; again?: string }> }) {
  const [q, site, jar] = await Promise.all([searchParams, siteDataFresh(), cookies()])
  // a referral partner's code: from their link (/r/CODE sets the cookie and passes it on) or typed by the visitor
  const ref = [q.ref, jar.get(REF_COOKIE)?.value].map((c) => (c ?? '').toUpperCase()).find(isRefCode) ?? ''
  // a held place from the waitlist email, or the details of an earlier request ("Book the next run")
  const token = (v?: string) => (/^[0-9a-f]{64}$/.test(v ?? '') ? v! : '')
  const [place, again] = await Promise.all([token(q.hold) ? placeView(q.hold!).catch(() => null) : null, token(q.again) ? rpc<Again | null>('request_again', { p_token: q.again }).catch(() => null) : null])
  const held = place?.status === 'offered' ? place : null, who = held ?? again
  const initial = { ...(again ? { slot: again.slot_type, quantity: String(again.quantity ?? 2500), landing: again.landing_page } : {}), ...(who ? { industry: has(who.industry), name: has(who.name), business: has(who.business), email: has(who.email), phone: has(who.phone) } : {}) }
  return (
    <Page tag="Slot request" title="Request your slot on a run" trail={[['Home', '/'], ['Request a slot']]} path={PATH}
      lead={`One business per industry on each run. Sending a request is free and books nothing. ${setting(site, 'reply_promise')}`}>
      <SiteProvider site={site}>
        {held && <p role="status" className="mb-6 rounded-xl bg-brand-light p-4 text-base font-semibold text-black" data-testid="held">This place is held for you until {dayClock(held.hold_until!)}.</p>}
        <RequestForm initial={initial} hold={held ? { run_id: held.run_id, industry: held.industry, token: q.hold! } : null} initialArea={q.area ?? held?.area ?? again?.area ?? ''} initialRun={q.run ?? held?.run_id ?? again?.run_id ?? ''} initialPromo={/^[A-Za-z0-9-]{3,24}$/.test(q.promo ?? '') ? q.promo : ''} initialReferral={ref} />
      </SiteProvider>
    </Page>
  )
}
