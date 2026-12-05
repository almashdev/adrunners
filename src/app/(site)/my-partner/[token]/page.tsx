import { notFound } from 'next/navigation'
import { Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'

export const metadata = meta({ title: 'Your Referral Partner Page', description: 'Your AdRunners referral partner page: your code and link, each referral by month, and the fees waiting, approved and paid.', path: '/my-partner', noindex: true })

interface Portal { business_name: string; status: string; code: string; rate_text: string; waiting_cents: number; approved_cents: number; paid_cents: number
  rows: Array<{ who: string; month: string; status: string; amount_cents: number | null }>; payouts: Array<{ paid_on: string; amount_cents: number; method: string }> }
const WORD: Record<string, string> = { requested: 'Request sent', accruing: 'Not run or not paid yet', pending_approval: 'Waiting for our approval', approved: 'Approved', paid: 'Paid', reversed: 'Not due', void: 'Not due', taken_back: 'Taken back' }
const METHOD: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' }

// A referral partner's own page (0055), opened by the link in their email only. It shows the first word of each
// referred business and the month, never more.
export default async function PartnerPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[0-9a-f]{64}$/.test(token)) notFound()
  const d = await rpc<Portal | null>('referral_portal', { p_token: token })
  if (!d) notFound()
  const tiles: Array<[string, number]> = [['Waiting for approval', d.waiting_cents], ['Approved, to be paid', d.approved_cents], ['Paid to you', d.paid_cents]]
  return (
    <Page tag="Referral partner" title={d.business_name} trail={[['Home', '/'], ['Referral program', '/partners'], ['Your page']]} path="/my-partner"
      lead={`Your code is ${d.code}. Your fee: ${d.rate_text}.${d.status === 'paused' ? ' Your link is paused: new referrals are not tied to you until we resume it.' : ''}`}>
      <div className="space-y-10">
        <div className="grid gap-3 sm:grid-cols-3">{tiles.map(([l, c]) => (
          <div key={l} className="rounded-2xl border border-border bg-cream p-5"><p className="text-sm font-semibold text-mid">{l}</p><p className="mt-1 font-display text-2xl font-extrabold text-black">{dollarsCents(c)}</p></div>))}</div>
        <section aria-labelledby="mp-share"><h2 id="mp-share" className="font-display text-xl font-bold text-black">Share your link</h2>
          <p className="mt-2 text-mid">Your link: <b className="break-all text-black">adrunners.ca/r/{d.code}</b>. Or ask the business to type <b className="text-black">{d.code}</b> as the referral code on the slot request form.</p></section>
        <section aria-labelledby="mp-refs"><h2 id="mp-refs" className="font-display text-xl font-bold text-black">Your referrals</h2>
          {d.rows.length === 0 ? <p className="mt-2 text-mid">No referrals yet. They show here as soon as a business sends a request with your code.</p> : (
            <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-mid"><th scope="col" className="py-2 pr-4">Business</th><th scope="col" className="py-2 pr-4">Month</th><th scope="col" className="py-2 pr-4">State</th><th scope="col" className="py-2">Fee</th></tr></thead>
              <tbody>{d.rows.map((r, i) => <tr key={i} className="border-b border-border"><td className="py-2 pr-4">{r.who}</td><td className="py-2 pr-4">{r.month}</td><td className="py-2 pr-4">{WORD[r.status] ?? r.status}</td><td className="py-2">{r.amount_cents === null ? '' : dollarsCents(r.amount_cents)}</td></tr>)}</tbody></table></div>)}
        </section>
        {d.payouts.length > 0 && <section aria-labelledby="mp-paid"><h2 id="mp-paid" className="font-display text-xl font-bold text-black">Payments to you</h2>
          <ul className="mt-3 space-y-1 text-mid">{d.payouts.map((o, i) => <li key={i}>{calendarDay(o.paid_on)}: <b className="text-black">{dollarsCents(o.amount_cents)}</b> by {METHOD[o.method] ?? o.method}</li>)}</ul></section>}
      </div>
    </Page>
  )
}
