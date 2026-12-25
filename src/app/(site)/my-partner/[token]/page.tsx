import { notFound } from 'next/navigation'
import { Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { REFERRAL_COPY, REFERRAL_TILES, REFERRAL_WORD as WORD, METHOD_WORD as METHOD, referralLead } from '@/features/partner/copy'
import { ADDRESS_SOON, bareAddress, ownAddress } from '@/lib/site-types'
import { rpc } from '@/server/db'
import { siteData } from '@/server/site'

export const metadata = meta({ title: 'Your Referral Partner Page', description: 'Your AdRunners referral partner page: your code and link, each referral by month, and the fees waiting, approved and paid.', path: '/my-partner', noindex: true })

interface Portal { business_name: string; status: string; code: string; rate_text: string; waiting_cents: number; approved_cents: number; paid_cents: number
  rows: Array<{ who: string; month: string; status: string; amount_cents: number | null }>; payouts: Array<{ paid_on: string; amount_cents: number; method: string }> }

// A referral partner's own page (0055), opened by the link in their email only. It shows the first word of each
// referred business and the month, never more.
export default async function PartnerPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[0-9a-f]{64}$/.test(token)) notFound()
  const [d, site] = await Promise.all([rpc<Portal | null>('referral_portal', { p_token: token }), siteData()])
  if (!d) notFound()
  const own = ownAddress(site)
  const tiles: Array<[string, number]> = [[REFERRAL_TILES[0], d.waiting_cents], [REFERRAL_TILES[1], d.approved_cents], [REFERRAL_TILES[2], d.paid_cents]]
  return (
    <Page tag={REFERRAL_COPY.tag} title={d.business_name} trail={[['Home', '/'], ['Referral program', '/partners'], ['Your page']]} path="/my-partner"
      lead={referralLead(d)}>
      <div className="space-y-10">
        <div className="grid gap-3 sm:grid-cols-3">{tiles.map(([l, c]) => (
          <div key={l} className="rounded-2xl border border-border bg-cream p-5"><p className="text-sm font-semibold text-mid">{l}</p><p className="mt-1 font-display text-2xl font-extrabold text-black">{dollarsCents(c)}</p></div>))}</div>
        <section aria-labelledby="mp-share"><h2 id="mp-share" className="font-display text-xl font-bold text-black">{REFERRAL_COPY.shareHeading}</h2>
          <p className="mt-2 text-mid">{own ? <>Your link: <b className="break-all text-black">{bareAddress(own)}/r/{d.code}</b>. Or ask</> : <>{ADDRESS_SOON} Until then, ask</>} the business to type <b className="text-black">{d.code}</b> as the referral code on the slot request form.</p></section>
        <section aria-labelledby="mp-refs"><h2 id="mp-refs" className="font-display text-xl font-bold text-black">{REFERRAL_COPY.referralsHeading}</h2>
          {d.rows.length === 0 ? <p className="mt-2 text-mid">{REFERRAL_COPY.noReferrals}</p> : (
            <div role="region" aria-labelledby="mp-refs" tabIndex={0} className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-mid"><th scope="col" className="py-2 pr-4">Business</th><th scope="col" className="py-2 pr-4">Month</th><th scope="col" className="py-2 pr-4">State</th><th scope="col" className="py-2">Fee</th></tr></thead>
              <tbody>{d.rows.map((r, i) => <tr key={i} className="border-b border-border"><td className="py-2 pr-4">{r.who}</td><td className="py-2 pr-4">{r.month}</td><td className="py-2 pr-4">{WORD[r.status] ?? r.status}</td><td className="py-2">{r.amount_cents === null ? '' : dollarsCents(r.amount_cents)}</td></tr>)}</tbody></table></div>)}
        </section>
        {d.payouts.length > 0 && <section aria-labelledby="mp-paid"><h2 id="mp-paid" className="font-display text-xl font-bold text-black">{REFERRAL_COPY.paidHeading}</h2>
          <ul className="mt-3 space-y-1 text-mid">{d.payouts.map((o, i) => <li key={i}>{calendarDay(o.paid_on)}: <b className="text-black">{dollarsCents(o.amount_cents)}</b> by {METHOD[o.method] ?? o.method}</li>)}</ul></section>}
      </div>
    </Page>
  )
}
