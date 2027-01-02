import { VoiceEnhancer } from '@almash/kit/dictation/enhancer'
import { stop } from '@almash/kit/time';
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { REF_COOKIE, isRefCode } from '@/features/partners/model'
import { KindTiles } from '@almash/kit/by-category/KindTiles'
import { KINDS_LEAD, KINDS_TITLE, KINDS_WORDS, pickKind, requestKinds } from '@/features/request/pick'
import { RequestForm } from '@/features/request/RequestForm'
import { Page } from '@/features/site/Page'
import { SiteProvider } from '@/features/site/SiteContext'
import { dayClock } from '@/lib/clock'
import { meta } from '@/lib/page-meta'
import { rateCard } from '@/lib/pricing'
import { setting } from '@/lib/site-types'
import { siteDataFresh } from '@/server/site'
import { requestStart } from '@/server/waitlist'


const PATH = '/request'
const base = meta({ title: 'Request an Ad Slot on a Run', path: PATH,
  description: 'Pick your area and run date, tell us your industry and quantity, and ask for your slot on the next AdRunners door hanger or flyer run.' })
type Query = Promise<{ hold?: string; again?: string }>
/** A private link (a held place, an earlier request) stays out of search. */
export async function generateMetadata({ searchParams }: { searchParams: Query }): Promise<Metadata> {
  const { hold, again } = await searchParams
  return hold || again ? { ...base, alternates: undefined, robots: { index: false, follow: false } } : base
}

// Slots are read fresh here (not from the shared copy), so the dates and the slots left are current.
export default async function RequestPage({ searchParams }: { searchParams: Promise<{ area?: string; run?: string; promo?: string; ref?: string; industry?: string; qty?: string; slot?: string; need?: string; pick?: string; hold?: string; again?: string }> }) {
  const [q, site, jar] = await Promise.all([searchParams, siteDataFresh(), cookies()])
  // a referral partner's code: from their link (/r/CODE sets the cookie and passes it on) or typed by the visitor
  const ref = [q.ref, jar.get(REF_COOKIE)?.value].map((c) => (c ?? '').toUpperCase()).find(isRefCode) ?? ''
  // a held place from the waitlist email, or the details of an earlier request ("Book the next run")
  const start = await requestStart(q.hold, q.again)
  // a kind was chosen: we pick the run. With nothing chosen yet, the kinds stand above the form.
  const pick = q.pick && !start.hold ? pickKind(site, q.pick, q.industry) : null, kinds = !pick && !q.area && !q.run && !q.hold && !q.again
  return (
    <Page tag="Slot request" title="Request your slot on a run" trail={[['Home', '/'], ['Request a slot']]} path={PATH}
      lead={`One business per industry on each run. Sending a request is free and books nothing. ${setting(site, 'reply_promise')}`}>
      <SiteProvider site={site}>
        {start.hold && <p role="status" className="mb-6 rounded-xl bg-brand-light p-4 text-base font-semibold text-black" data-testid="held">This place is held for you until {stop(dayClock(start.hold.until))}</p>}
        {kinds && <div className="mb-8"><KindTiles kinds={requestKinds(site)} title={KINDS_TITLE} lead={KINDS_LEAD} words={KINDS_WORDS} /></div>}
        <RequestForm key={pick ? q.pick : ''} picked={pick ? q.pick : ''} initial={start.initial} hold={start.hold} initialArea={pick?.area.slug ?? q.area ?? start.area} initialRun={pick?.run.id ?? q.run ?? start.run} initialPromo={/^[A-Za-z0-9-]{3,24}$/.test(q.promo ?? '') ? q.promo : ''} initialReferral={ref} initialIndustry={q.industry ?? ''} initialQty={pick ? rateCard(site).qty_min : Number(q.qty) || 0} initialSlot={pick?.slot ?? q.slot ?? ''} initialNeed={pick?.need ?? (q.need === 'delivery' ? 'delivery' : 'both')} />
      <VoiceEnhancer buttonClass="min-h-[44px] rounded-lg border border-border bg-white px-3 text-sm font-semibold text-black" />
      </SiteProvider>
    </Page>
  )
}
