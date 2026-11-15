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
export default async function RequestPage({ searchParams }: { searchParams: Promise<{ area?: string; run?: string; promo?: string }> }) {
  const [q, site] = await Promise.all([searchParams, siteDataFresh()])
  return (
    <Page tag="Slot request" title="Request your slot on a run" trail={[['Home', '/'], ['Request a slot']]} path={PATH}
      lead={`One business per industry on each run. Sending a request is free and books nothing. ${setting(site, 'reply_promise')}`}>
      <SiteProvider site={site} turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''}>
        <RequestForm initialArea={q.area ?? ''} initialRun={q.run ?? ''} initialPromo={/^[A-Za-z0-9-]{3,24}$/.test(q.promo ?? '') ? q.promo : ''} />
      </SiteProvider>
    </Page>
  )
}
