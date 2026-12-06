import { Legal } from '@/features/site/Legal'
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
      <Legal updated="December 5, 2026" sections={[
        { title: 'How to cancel', body: <p>Cancel a paid slot from your request page, or write to <a className="underline" href={`mailto:${email}`}>{email}</a>. A request that is not paid yet is cancelled at once and nothing is charged.</p> },
        { title: 'What you get back', body: <><p>Before you approve your proof, we refund the full amount. After you approve the proof, printing has started, so we refund the distribution part only. Once the run is out for delivery, the slot cannot be refunded.</p></> },
        { title: 'When we cancel or move a run', body: <p>If we cancel or move a run and you cannot take the new date, we refund you in full.</p> },
        { title: 'How a refund is paid', body: <p>Refunds go back to the card you paid with and show on your statement within 5 to 10 business days. If you paid another way, we send the refund the same way you paid.</p> },
        { title: 'The full terms', body: <p>This page repeats one section of our <a className="underline" href="/terms#cancellations">terms of service</a>. If the two ever differ, the terms apply.</p> },
      ]} />
    </Page>
  )
}
