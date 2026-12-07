import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { flatWords } from '@/features/partners/model'
import { PartnerSignupForm } from '@/features/partners/SignupForm'
import { btn, Page } from '@/features/site/Page'
import { PARTNERS as P, partnerFaq, partnerLead, partnerSteps } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/partners'
export const metadata = meta({ title: 'Referral Partner Program for Local Businesses', path: PATH,
  description: 'Print shops, agencies and local businesses earn a fee for every advertiser they send to AdRunners whose door hanger slot runs and is paid in full.' })

// The referral program (0055, ported from carmacars /partners/body-shops): what it pays, how a slot is tied to a partner, when
// it is paid, and the sign-up. Nothing here promises an advertiser a price or a result.
export default async function PartnersPage() {
  const site = await siteData()
  const rate = flatWords(Number(setting(site, 'referral_flat_cents')) || 2500)
  const days = Number(setting(site, 'referral_cookie_days')) || 60
  const items = partnerFaq(rate, days)
  return (
    <Page tag={P.tag} title={P.title} trail={[['Home', '/'], ['Referral program']]} path={PATH} nodes={[faq(items)]}
      lead={partnerLead(rate)}>
      <div className="space-y-14">
        <section aria-labelledby="pp-how">
          <h2 id="pp-how" className="font-display text-2xl font-extrabold text-black">{P.howTitle}</h2>
          <ol className="mt-5 grid gap-4 md:grid-cols-2" data-testid="partner-steps">
            {partnerSteps(rate).map(([h, p], i) => (
              <li key={h} className="rounded-2xl border border-border bg-cream p-5"><span className="font-display text-sm font-bold text-brand-dark">Step {i + 1}</span>
                <p className="mt-1 font-semibold text-black">{h}</p><p className="mt-1 text-mid">{p}</p></li>))}
          </ol>
        </section>
        <section aria-labelledby="pp-join">
          <h2 id="pp-join" className="font-display text-2xl font-extrabold text-black">{P.joinTitle}</h2>
          <p className="mt-2 mb-6 text-mid">{P.joinLead}</p>
          <PartnerSignupForm />
        </section>
        <section aria-labelledby="pp-faq">
          <h2 id="pp-faq" className="font-display text-2xl font-extrabold text-black">{P.faqTitle}</h2>
          <dl className="mt-5 space-y-5">{items.map((q) => <div key={q.question}><dt className="font-semibold text-black">{q.question}</dt><dd className="mt-1 text-mid">{q.answer}</dd></div>)}</dl>
          <p className="mt-8 text-sm text-mid">{P.footNote.map((x, i) => (typeof x === 'string' ? x : <Link key={i} href={x.href} className="underline">{x.text}</Link>))}</p>
        </section>
        <Link href="/request" className={btn}>{P.cta}</Link>
      </div>
    </Page>
  )
}
