import { cookies } from 'next/headers'
import { REF_COOKIE, isRefCode } from '@/features/partners/model'
import { RequestForm } from '@/features/request/RequestForm'
import { Page } from '@/features/site/Page'
import { SiteProvider } from '@/features/site/SiteContext'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteDataFresh } from '@/server/site'

const PATH = '/request'
export const metadata = meta({ title: 'Request an Ad Slot on a Run', path: PATH,
  description: 'Pick your area and run date, tell us your industry and quantity, and ask for your slot on the next AdRunners door hanger or flyer run.' })

// Slots are read fresh here (not from the shared copy), so the dates and the slots left are current.
export default async function RequestPage({ searchParams }: { searchParams: Promise<{ area?: string; run?: string; promo?: string; ref?: string; industry?: string; qty?: string; slot?: string }> }) {
  const [q, site, jar] = await Promise.all([searchParams, siteDataFresh(), cookies()])
  // a referral partner's code: from their link (/r/CODE sets the cookie and passes it on) or typed by the visitor
  const ref = [q.ref, jar.get(REF_COOKIE)?.value].map((c) => (c ?? '').toUpperCase()).find(isRefCode) ?? ''
  return (
    <Page tag="Slot request" title="Request your slot on a run" trail={[['Home', '/'], ['Request a slot']]} path={PATH}
      lead={`One business per industry on each run. Sending a request is free and books nothing. ${setting(site, 'reply_promise')}`}>
      <SiteProvider site={site}>
        <RequestForm initialArea={q.area ?? ''} initialRun={q.run ?? ''} initialPromo={/^[A-Za-z0-9-]{3,24}$/.test(q.promo ?? '') ? q.promo : ''} initialReferral={ref} initialIndustry={q.industry ?? ''} initialQty={Number(q.qty) || 0} initialSlot={q.slot ?? ''} />
      </SiteProvider>
    </Page>
  )
}
