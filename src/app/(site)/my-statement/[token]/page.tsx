import { notFound } from 'next/navigation'
import { btn, Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { distributorBankSave } from '@/server/actions/distributor'
import { rpc } from '@/server/db'

export const metadata = meta({ title: 'Your Distributor Statement', description: 'Your AdRunners distributor statement: every confirmed drop with its doors, rate and amount, and each payment sent to you.', path: '/my-statement', noindex: true })

interface Portal { name: string; rate_per_1000_cents: number; waiting_cents: number; owed_cents: number; paid_cents: number
  drops: Array<{ drop_on: string; doors: number; rate_per_1000_cents: number; amount_cents: number; status: string; run_date: string | null; area: string | null }>
  payouts: Array<{ paid_on: string; amount_cents: number; method: string; first_drop_on: string; last_drop_on: string }> }
const WORD: Record<string, string> = { recorded: 'Being checked', confirmed: 'Confirmed, to be paid', paid: 'Paid' }
interface Bank { holder: string; last4: string; verified: boolean }
const input = 'mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-black'
const METHOD: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' }

// A distributor's statement (0056), opened by the link in their email only: each drop is its doors times the rate kept
// on it, to the cent, and each payment lists the drops it covered.
export default async function DistributorStatement({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ bank?: string; error?: string }> }) {
  const { token } = await params
  const q = await searchParams
  if (!/^[0-9a-f]{64}$/.test(token)) notFound()
  const d = await rpc<Portal | null>('distributor_portal', { p_token: token })
  if (!d) notFound()
  const bank = await rpc<Bank | null>('distributor_bank', { p_token: token })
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
        <section id="bank" aria-labelledby="ms-bank"><h2 id="ms-bank" className="font-display text-xl font-bold text-black">Bank account for payments</h2>
          <p className="mt-2 text-mid">Give us a Canadian bank account and, once we confirm it with you by phone, payments go straight to it. Until then we pay you the usual way.</p>
          {bank && <p className="mt-2 text-black" data-testid="bank-on-file">On file: {bank.holder}, account ending {bank.last4}. {bank.verified ? 'Confirmed.' : 'We will call you to confirm it.'}</p>}
          {q.bank === 'saved' && <p role="status" className="mt-2 font-semibold text-black">Saved. We will call you to confirm it before we pay to it.</p>}
          {q.error && <p role="alert" className="mt-2 font-semibold text-red-700">{q.error.slice(0, 200)}</p>}
          <form action={distributorBankSave} className="mt-4 grid max-w-xl gap-3 sm:grid-cols-2">
            <input type="hidden" name="token" value={token} />
            <label className="text-sm font-semibold text-black sm:col-span-2">Name on the account<input name="holder" required maxLength={120} autoComplete="name" className={input} /></label>
            <label className="text-sm font-semibold text-black">Institution number<input name="institution_no" required inputMode="numeric" pattern="[0-9]{3}" maxLength={3} className={input} /></label>
            <label className="text-sm font-semibold text-black">Transit number<input name="transit_no" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5} className={input} /></label>
            <label className="text-sm font-semibold text-black sm:col-span-2">Account number<input name="account_no" required inputMode="numeric" pattern="[0-9 ]{7,15}" maxLength={15} autoComplete="off" className={input} /></label>
            <p className="text-xs text-mid sm:col-span-2">The numbers are on a void cheque or in your banking app. We keep the account number encrypted and only ever show its last four digits.</p>
            <div className="sm:col-span-2"><button type="submit" className={btn}>{bank ? 'Replace the bank account' : 'Save the bank account'}</button></div>
          </form>
        </section>
        <p className="text-sm text-mid">Something does not match your count? Reply to the email that brought you here with the date and the doors.</p>
      </div>
    </Page>
  )
}
