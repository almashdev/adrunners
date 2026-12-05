import { notFound } from 'next/navigation'
import { Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'

export const metadata = meta({ title: 'Your Distributor Statement', description: 'Your AdRunners distributor statement: every confirmed drop with its doors, rate and amount, and each payment sent to you.', path: '/my-statement', noindex: true })

interface Portal { name: string; rate_per_1000_cents: number; waiting_cents: number; owed_cents: number; paid_cents: number
  drops: Array<{ drop_on: string; doors: number; rate_per_1000_cents: number; amount_cents: number; status: string; run_date: string | null; area: string | null }>
  payouts: Array<{ paid_on: string; amount_cents: number; method: string; first_drop_on: string; last_drop_on: string }> }
const WORD: Record<string, string> = { recorded: 'Being checked', confirmed: 'Confirmed, to be paid', paid: 'Paid' }
const METHOD: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' }

// A distributor's statement (0055), opened by the link in their email only: each drop is its doors times the rate kept
// on it, to the cent, and each payment lists the drops it covered.
export default async function DistributorStatement({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[0-9a-f]{64}$/.test(token)) notFound()
  const d = await rpc<Portal | null>('distributor_portal', { p_token: token })
  if (!d) notFound()
  const tiles: Array<[string, number]> = [['Being checked', d.waiting_cents], ['Confirmed, to be paid', d.owed_cents], ['Paid to you', d.paid_cents]]
  return (
    <Page tag="Distributor statement" title={`Statement for ${d.name}`} trail={[['Home', '/'], ['Your statement']]} path="/my-statement"
      lead={`Your rate: ${dollarsCents(d.rate_per_1000_cents)} per 1,000 doors. Each drop keeps the rate it was recorded at.`}>
      <div className="space-y-10">
        <div className="grid gap-3 sm:grid-cols-3">{tiles.map(([l, c]) => (
          <div key={l} className="rounded-2xl border border-border bg-cream p-5"><p className="text-sm font-semibold text-mid">{l}</p><p className="mt-1 font-display text-2xl font-extrabold text-black">{dollarsCents(c)}</p></div>))}</div>
        <section aria-labelledby="ms-drops"><h2 id="ms-drops" className="font-display text-xl font-bold text-black">Your drops</h2>
          {d.drops.length === 0 ? <p className="mt-2 text-mid">No drops yet.</p> : (
            <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-mid"><th scope="col" className="py-2 pr-4">Date</th><th scope="col" className="py-2 pr-4">Area</th><th scope="col" className="py-2 pr-4">Doors</th><th scope="col" className="py-2 pr-4">Rate per 1,000</th><th scope="col" className="py-2 pr-4">Amount</th><th scope="col" className="py-2">State</th></tr></thead>
              <tbody>{d.drops.map((r, i) => <tr key={i} className="border-b border-border"><td className="py-2 pr-4">{calendarDay(r.drop_on)}</td><td className="py-2 pr-4">{r.area ?? ''}</td><td className="py-2 pr-4">{r.doors.toLocaleString('en-CA')}</td><td className="py-2 pr-4">{dollarsCents(r.rate_per_1000_cents)}</td><td className="py-2 pr-4">{dollarsCents(r.amount_cents)}</td><td className="py-2">{WORD[r.status] ?? r.status}</td></tr>)}</tbody></table></div>)}
        </section>
        {d.payouts.length > 0 && <section aria-labelledby="ms-paid"><h2 id="ms-paid" className="font-display text-xl font-bold text-black">Payments to you</h2>
          <ul className="mt-3 space-y-1 text-mid">{d.payouts.map((o, i) => <li key={i}>{calendarDay(o.paid_on)}: <b className="text-black">{dollarsCents(o.amount_cents)}</b> by {METHOD[o.method] ?? o.method}, for drops from {calendarDay(o.first_drop_on)} to {calendarDay(o.last_drop_on)}</li>)}</ul></section>}
        <p className="text-sm text-mid">Something does not match your count? Reply to the email that brought you here with the date and the doors.</p>
      </div>
    </Page>
  )
}
