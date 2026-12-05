import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { flatWords } from '@/features/partners/model'
import { PartnerSignupForm } from '@/features/partners/SignupForm'
import { btn, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/partners'
export const metadata = meta({ title: 'Referral Partner Program for Local Businesses', path: PATH,
  description: 'Print shops, agencies and local businesses earn a fee for every advertiser they send to AdRunners whose door hanger slot runs and is paid in full.' })

// The referral program (0054, ported from carmacars /partners/body-shops): what it pays, how a slot is tied to a partner, when
// it is paid, and the sign-up. Nothing here promises an advertiser a price or a result.
export default async function PartnersPage() {
  const site = await siteData()
  const rate = flatWords(Number(setting(site, 'referral_flat_cents')) || 2500)
  const days = Number(setting(site, 'referral_cookie_days')) || 60
  const items = [
    { question: 'What does it cost to join?', answer: 'Nothing. We check and approve each business before it can earn.' },
    { question: 'How much do we earn?', answer: `${rate} for each slot that came through your link or code, once the slot has run and is paid in full. Some partners agree a share of the slot price instead; your rate is on your private page.` },
    { question: 'When are we paid?', answer: 'Once a slot has run and is paid in full, the fee waits for our approval. We then pay it by e-Transfer, cheque or bank transfer, as agreed when we approve you. A person sends every payment; nothing is paid automatically.' },
    { question: 'What earns nothing?', answer: 'A slot that is cancelled or refunded, and your own slots. If a fee is paid and the slot is later refunded, the fee comes off your next payment.' },
    { question: 'How is a slot tied to us?', answer: `Through your link or QR code (remembered for ${days} days in the advertiser's browser), or your code typed on the slot request form. A slot is tied to one partner only.` },
    { question: 'What can we see?', answer: 'A private page, with a link only you hold: each referral by the business\'s first word and the month, and what is waiting, approved and paid.' }
  ]
  return (
    <Page tag="Referral program" title="Earn by sending local businesses our way" trail={[['Home', '/'], ['Referral program']]} path={PATH} nodes={[faq(items)]}
      lead={`Print shops, marketing agencies, business associations and local businesses: send advertisers to AdRunners and earn ${rate} on every slot that runs and is paid in full.`}>
      <div className="space-y-14">
        <section aria-labelledby="pp-how">
          <h2 id="pp-how" className="font-display text-2xl font-extrabold text-black">How it works</h2>
          <ol className="mt-5 grid gap-4 md:grid-cols-2" data-testid="partner-steps">
            {[['Sign up below.', 'A person on our team checks your details and approves your business.'],
              ['Get your link, code and flyer.', 'A short link and QR code that are yours, and a one-page flyer to print for your counter.'],
              ['Share it.', 'Hand it to a business that wants more local customers. They send a slot request with your code, free and without commitment.'],
              [`Earn ${rate} a slot.`, 'Once the slot has run and is paid in full, we approve your fee and pay you by hand.']].map(([h, p], i) => (
              <li key={h} className="rounded-2xl border border-border bg-cream p-5"><span className="font-display text-sm font-bold text-brand-dark">Step {i + 1}</span>
                <p className="mt-1 font-semibold text-black">{h}</p><p className="mt-1 text-mid">{p}</p></li>))}
          </ol>
        </section>
        <section aria-labelledby="pp-join">
          <h2 id="pp-join" className="font-display text-2xl font-extrabold text-black">Join the program</h2>
          <p className="mt-2 mb-6 text-mid">It takes a minute. We reply by email.</p>
          <PartnerSignupForm />
        </section>
        <section aria-labelledby="pp-faq">
          <h2 id="pp-faq" className="font-display text-2xl font-extrabold text-black">Questions</h2>
          <dl className="mt-5 space-y-5">{items.map((q) => <div key={q.question}><dt className="font-semibold text-black">{q.question}</dt><dd className="mt-1 text-mid">{q.answer}</dd></div>)}</dl>
          <p className="mt-8 text-sm text-mid">Fees are paid to businesses, never to the advertiser. Already a partner and lost your link? <Link href="/contact" className="underline">Contact us</Link> and we send a new one.</p>
        </section>
        <Link href="/request" className={btn}>See the slot request form</Link>
      </div>
    </Page>
  )
}
