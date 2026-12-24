import { faq } from '@almash/kit/seo'
import { Bell, Camera, ChevronDown, Footprints, Wallet } from 'lucide-react'
import { Earnings } from '@/features/routes/Earnings'
import { deliveryRole } from '@/features/routes/role'
import { btn, card, h2, Page } from '@/features/site/Page'
import { DELIVER as D, deliverFaq } from '@/features/site/pages-copy'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { CAREERS_HOME, openRoles } from '@/server/careers'
import { siteData } from '@/server/site'

const PATH = '/deliver'
export const metadata = meta({ title: 'Deliver Door Hangers and Get Paid', path: PATH,
  description: 'Walk a route near you, hang door hangers and get paid for each door we confirm. See the rate, what the work is, what you need and how to apply.' })
const ICONS = [Bell, Footprints, Camera, Wallet]

// Distributor recruiting (0084). The rate is the setting new distributors start at; Apply goes to the central Almash
// application, as on /careers: no applicant is kept here.
export default async function DeliverPage() {
  const [site, roles] = await Promise.all([siteData(), openRoles()])
  const rate = Number(setting(site, 'distributor_rate_per_1000_cents')) || 0
  const role = deliveryRole(roles), items = deliverFaq(dollarsCents(rate))
  const apply = <a href={role?.applyUrl ?? CAREERS_HOME} className={btn}>{role ? D.apply : D.closedCta}</a>
  return (
    <Page tag={D.tag} title={D.title} lead={D.lead} trail={[['Home', '/'], [D.tag]]} path={PATH} nodes={[faq(items)]}>
      <div className="space-y-14">
        <section aria-labelledby="dl-calc" className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
          <div className={card}><h2 id="dl-calc" className={h2}>{D.calcTitle}</h2>{rate > 0 && <Earnings rate={rate} />}<p className="mt-4 text-sm text-mid">{D.calcNote}</p></div>
          <div className={card}><h2 className={h2}>{D.needTitle}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-black">{D.need.map((x) => <li key={x}>{x}</li>)}</ul>
            {!role && <p className="mt-4 text-sm text-mid">{D.closed}</p>}<div className="mt-5" data-testid="deliver-apply">{apply}</div></div>
        </section>
        <section aria-labelledby="dl-work">
          <h2 id="dl-work" className={h2}>{D.workTitle}</h2>
          <ol className="mt-5 grid gap-4 md:grid-cols-2">{D.work.map(([t, b], i) => { const Icon = ICONS[i]!; return (
            <li key={t} className={`${card} flex gap-4`}><span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand-deep"><Icon aria-hidden="true" className="size-6" /></span>
              <div><p className="font-display text-lg font-bold text-black">{t}</p><p className="mt-1 text-mid">{b}</p></div></li>) })}</ol>
        </section>
        <section aria-labelledby="dl-faq">
          <h2 id="dl-faq" className={h2}>{D.faqTitle}</h2>
          <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-white">{items.map((q) => (
            <details key={q.question} className="group px-5"><summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 font-semibold text-black">{q.question}<ChevronDown aria-hidden="true" className="size-5 shrink-0 text-mid transition-transform group-open:rotate-180 motion-reduce:transition-none" /></summary><p className="pb-4 text-mid">{q.answer}</p></details>))}</div>
        </section>
        {apply}
      </div>
    </Page>
  )
}
