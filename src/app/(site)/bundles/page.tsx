import Link from 'next/link'
import { faq, service } from '@almash/kit/seo'
import { btn, card, h2, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { seo } from '@/lib/seo'
import { siteData } from '@/server/site'

const PATH = '/bundles'
export const metadata = meta({ title: 'Bundles and Multi-Month Door Hanger Campaigns', path: PATH,
  description: 'Book several months, several areas, or flyers with door hangers in one campaign and save on every slot. How bundle savings, promo codes and late booking work.' })

const pct = (bp: number) => `${bp / 100} percent`
type Tier = [number, number]

// Bundles, multi-month campaigns, promo codes and late booking, from the live settings (an Admin changes a number
// and this page follows).
export default async function BundlesPage() {
  const site = await siteData()
  const tiers = ((Array.isArray(site.settings.bundle_tiers) ? site.settings.bundle_tiers : []) as unknown as Tier[]).slice().sort((a, b) => a[0] - b[0])
  const late = ((Array.isArray(site.settings.late_booking_tiers) ? site.settings.late_booking_tiers : []) as unknown as Tier[]).slice().sort((a, b) => a[0] - b[0])
  const lateOn = site.settings.late_booking_on !== false
  const cap = Number(site.settings.discount_cap_bp) || 3000
  const questions = [
    { question: 'How does the bundle saving work?', answer: `Slots booked together in one campaign cost less each. ${tiers.map(([n, bp]) => `${n} or more slots save ${pct(bp)}`).join(', ')} on each slot, before HST.` },
    { question: 'What counts as one campaign?', answer: 'More months in the same area, more areas on the same plan, or flyers together with door hangers. Pick the months on the request form, or ask us to add an area or a slot type to your campaign.' },
    { question: 'Can I add a promo code to a bundle?', answer: `Yes. One code per slot, taken off the price after the bundle saving. The bundle saving and a code together take at most ${pct(cap)} off a slot.` },
    { question: 'Why does a run close to its date cost more?', answer: lateOn && late.length ? `Printing and routes are rushed. ${late.map(([d, bp]) => `A run ${d} days away or less adds ${pct(bp)}`).join('; ')}. The extra is shown on your quote.` : 'Right now there is no extra for booking close to the run date.' },
  ]
  return (
    <Page tag="Bundles" title="Book more runs, pay less for each" trail={[['Home', '/'], ['Pricing', '/pricing'], ['Bundles']]} path={PATH}
      lead="One door hanger gets noticed. The same offer at the same door, month after month, gets the call. Bundles make that cheaper."
      nodes={[service(seo, { name: 'Multi-month door hanger campaigns', path: PATH, serviceType: 'Door hanger distribution', areaServed: site.areas.map((a) => a.name),
        description: 'Several months, areas or slot types in one campaign, with a saving on every slot.' }), faq(questions)]}>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card} aria-labelledby="save-h">
          <h2 id="save-h" className={`${h2} text-xl`}>Your saving by campaign size</h2>
          <table className="mt-4 w-full text-left text-sm" data-testid="bundle-tiers">
            <thead><tr className="border-b border-border text-mid"><th scope="col" className="py-2 font-semibold">Slots in the campaign</th><th scope="col" className="py-2 font-semibold">Saving on each slot</th></tr></thead>
            <tbody>{tiers.map(([n, bp]) => <tr key={n} className="border-b border-border last:border-0"><td className="py-2 text-black">{n} or more</td><td className="py-2 font-semibold text-black">{pct(bp)}</td></tr>)}</tbody>
          </table>
          <p className="mt-3 text-sm text-mid">The saving shows on every quote in the campaign, before HST. Paid slots keep the price they were paid at.</p>
        </section>
        <section className={card} aria-labelledby="how-h">
          <h2 id="how-h" className={`${h2} text-xl`}>Three ways to bundle</h2>
          <ul className="mt-4 space-y-3 text-sm text-black">
            <li><strong>More months.</strong> Choose 2, 3, 6 or 12 months on the request form. We place one slot on the first open run of each month in your area.</li>
            <li><strong>More areas.</strong> Reach the next neighbourhood with the same piece. Ask us and we add the area to your campaign.</li>
            <li><strong>Flyers with door hangers.</strong> Run both formats on one plan and both count toward the saving.</li>
          </ul>
        </section>
        <section className={card} aria-labelledby="codes-h">
          <h2 id="codes-h" className={`${h2} text-xl`}>Promo codes</h2>
          <p className="mt-3 text-sm text-black">Have a code? Type it on the request form, or add it to your quote before you pay. A code comes off the slot price after the bundle saving, and the two together take at most {pct(cap)} off a slot. Each code has an end date, and some are for a first run only.</p>
        </section>
        <section className={card} aria-labelledby="late-h">
          <h2 id="late-h" className={`${h2} text-xl`}>Book early, pay less</h2>
          <p className="mt-3 text-sm text-black">{lateOn && late.length ? `Runs close to their date need rushed printing and routes. ${late.map(([d, bp]) => `${d} days or less before the run: plus ${pct(bp)}`).join('. ')}. Book a few weeks ahead and there is no extra.` : 'There is no extra for booking close to the run date right now. Booking ahead still gives you the best choice of dates.'}</p>
        </section>
      </div>
      <h2 className={`${h2} mt-12`}>Questions about bundles</h2>
      <dl className="mt-4 max-w-3xl divide-y divide-border">{questions.map((q) => <div key={q.question} className="py-4"><dt className="font-semibold text-black">{q.question}</dt><dd className="mt-1 text-sm text-mid">{q.answer}</dd></div>)}</dl>
      <div className="mt-10 flex flex-wrap gap-4">
        <Link href="/request" className={btn}>Plan a multi-month campaign</Link>
        <Link href="/pricing" className="inline-flex min-h-[48px] items-center font-semibold text-brand-dark underline underline-offset-2">See the full rate card</Link>
      </div>
    </Page>
  )
}
