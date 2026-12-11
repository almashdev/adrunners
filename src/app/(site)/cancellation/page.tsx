import { Legal } from '@/features/site/Legal'
import { cancellationDoc } from '@/features/site/legal-copy'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/cancellation'
export const metadata = meta({ title: 'Cancellation and refund policy', path: PATH,
  description: 'When you can cancel an AdRunners slot and what you get back: before and after proof approval, once the run is out, and when we cancel or move a run.' })

// The same words as the Cancellations and refunds section of the terms, on a page of their own so a card processor, a
// bank or a customer can link straight to the policy.
export default async function CancellationPage() {
  const site = await siteData()
  const email = setting(site, 'support_email')
  return (
    <Page tag="Legal" title="Cancellation and refund policy" trail={[['Home', '/'], ['Cancellation policy']]} path={PATH}>
      <Legal {...cancellationDoc(email)} />
    </Page>
  )
}
