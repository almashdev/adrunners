import { Legal } from '@/features/site/Legal'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/terms'
export const metadata = meta({ title: 'Terms of Service', path: PATH,
  description: 'AdRunners terms: estimates and quotes, paying for a slot, industry exclusivity, artwork and proofs, cancellations and refunds, and using the site.' })

export default async function TermsPage() {
  const site = await siteData()
  const email = setting(site, 'support_email')
  return (
    <Page tag="Legal" title="Terms of service" trail={[['Home', '/'], ['Terms']]} path={PATH}>
      <Legal updated="November 15, 2026" sections={[
        { title: 'Estimates and requests', body: <p>{setting(site, 'estimate_note')} Sending a request does not book a slot and does not hold one. A slot is booked when we confirm it with you.</p> },
        { title: 'Runs and exclusivity', body: <p>Each shared run in an area takes one business per industry and a set number of advertisers. A run that is full, or that already has a business in your industry, cannot take your campaign. We will offer you another date.</p> },
        { id: 'advertising', title: 'Advertising terms: quotes and payment', body: <><p>When we have looked at your request we send one quote for your slot: the price, the HST and the date it can be paid by. The quote holds no slot. Your slot is booked when you pay the quote online, or when we confirm a payment made another way.</p><p>Card payments go straight to our payment provider; we never see or keep your card number. By paying you accept these terms as they stand on the day you pay; the version is recorded with your booking. A quote that passes its pay-by date expires, and we send a fresh one on request.</p></> },
        { title: 'Artwork', body: <p>You are responsible for what your artwork says and for having the right to use everything in it. We may decline artwork that is unlawful, misleading or offensive. Image files must be large enough to print sharply: the upload tells you the exact size needed. PDF files are welcome.</p> },
        { title: 'Proofs and printing', body: <p>Before anything is printed we send you a proof. Check every word, price and phone number: we print what you approve. Ask for changes on the same page and we send a new proof. Please send your artwork by the due date in your booking email so the proof can be ready before the run.</p> },
        { title: 'Cancellations and refunds', body: <><p>You can cancel a paid slot by writing to us. Before you approve your proof, we refund the full amount. After you approve the proof, printing has started, so we refund the distribution part only. Once the run is out for delivery, the slot cannot be refunded.</p><p>If we cancel or move a run and you cannot take the new date, we refund you in full. Refunds go back to the card you paid with and show on your statement within 5 to 10 business days.</p></> },
        { title: 'Using this site', body: <p>Do not misuse the site, send forms by automated means, or try to reach parts of it that are not public.</p> },
        { title: 'Contact', body: <p>Questions about these terms: <a className="underline" href={`mailto:${email}`}>{email}</a>.</p> },
      ]} />
    </Page>
  )
}
