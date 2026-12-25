import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { flatWords } from '@/features/partners/model'
import { PartnerSignupForm } from '@/features/partners/SignupForm'
import { IconTile } from '@/features/site/icons'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, cardWhite, h2, Questions } from '@/features/site/Parts'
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
      lead={partnerLead(rate)} actions={<><a href="#join" className={btn}>{P.joinTitle}<Arrow /></a><Link href="/request" className={btnGhost}>{P.cta}</Link></>}>
      <section aria-labelledby="pp-how">
        <h2 id="pp-how" className={h2}>{P.howTitle}</h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="partner-steps">
          {partnerSteps(rate).map(([h, p], i) => (
            <li key={h} className={cardWhite}><IconTile name={['form', 'qr', 'share', 'coins'][i]!} /><span className="mt-4 block font-display text-sm font-extrabold text-brand-dark">Step {i + 1}</span>
              <p className="mt-1 font-display text-lg font-bold leading-snug text-black">{h}</p><p className="mt-1.5 text-[0.9375rem] leading-relaxed text-mid">{p}</p></li>))}
        </ol>
      </section>
      <div className="mt-12 grid items-start gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section id="join" aria-labelledby="pp-join" className="scroll-mt-20 rounded-3xl bg-cream p-5 sm:p-8">
          <h2 id="pp-join" className={h2}>{P.joinTitle}</h2>
          <p className="mb-6 mt-2 text-mid">{P.joinLead}</p>
          <PartnerSignupForm />
        </section>
        <section aria-labelledby="pp-faq">
          <h2 id="pp-faq" className={h2}>{P.faqTitle}</h2>
          <div className="mt-5"><Questions items={items} /></div>
          <p className="mt-6 text-[0.9375rem] text-mid">{P.footNote.map((x, i) => (typeof x === 'string' ? x : <Link key={i} href={x.href} className="underline">{x.text}</Link>))}</p>
        </section>
      </div>
    </Page>
  )
}
