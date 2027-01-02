import { notFound } from 'next/navigation'
import { btn, Page } from '@/features/site/Page'
import { qbtn } from '@/features/choices/styles'
import { calendarDay } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { distributorBankSave } from '@/server/actions/distributor'
import { MonthStatement } from '@/features/partner/MonthStatement'
import { DocumentSend } from '@/features/partner/DocumentSend'
import { DISTRIBUTOR_COPY, DOCUMENT_COPY, documentState, monthWords, STATEMENT_COPY, type MonthStatement as Statement, type DistributorDocs, DISTRIBUTOR_TILES, DISTRIBUTOR_WORD as WORD, METHOD_WORD as METHOD, bankOnFile, distributorLead, distributorTitle, tipLine, type TipShare } from '@/features/partner/copy'
import { rpc } from '@/server/db'

export const metadata = meta({ title: 'Your Distributor Statement', description: 'Your AdRunners distributor statement: every confirmed drop with its doors, rate and amount, and each payment sent to you.', path: '/my-statement', noindex: true })

interface Portal { documents: DistributorDocs; statements: Statement[]; bank_link: boolean; tips: TipShare[]; name: string; rate_per_1000_cents: number; waiting_cents: number; owed_cents: number; paid_cents: number
  drops: Array<{ drop_on: string; doors: number; rate_per_1000_cents: number; amount_cents: number; status: string; run_date: string | null; area: string | null }>
  payouts: Array<{ paid_on: string; amount_cents: number; method: string; first_drop_on: string; last_drop_on: string }> }
interface Bank { holder: string; last4: string; verified: boolean }
const input = 'mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-black'

// A distributor's statement (0056), opened by the link in their email only: each drop is its doors times the rate kept
// on it, to the cent, and each payment lists the drops it covered.
export default async function DistributorStatement({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ bank?: string; error?: string; month?: string }> }) {
  const { token } = await params
  const q = await searchParams
  if (!/^[0-9a-f]{64}$/.test(token)) notFound()
  const d = await rpc<Portal | null>('distributor_portal', { p_token: token })
  if (!d) notFound()
  const bank = await rpc<Bank | null>('distributor_bank', { p_token: token })
  const tiles: Array<[string, number]> = [[DISTRIBUTOR_TILES[0], d.waiting_cents], [DISTRIBUTOR_TILES[1], d.owed_cents], [DISTRIBUTOR_TILES[2], d.paid_cents]]
  return (
    <Page tag={DISTRIBUTOR_COPY.tag} title={distributorTitle(d.name)} trail={[['Home', '/'], ['Your statement']]} path="/my-statement"
      lead={distributorLead(d.rate_per_1000_cents)}>
      <div className="portal space-y-10">
        <div className="today-tiles today-tiles--three">{tiles.map(([l, c]) => (
          <div key={l} className="today-tile"><p className="today-tile__label">{l}</p><p className="today-tile__value">{dollarsCents(c)}</p></div>))}</div>
        <section aria-labelledby="ms-drops"><h2 id="ms-drops" className="font-display text-xl font-bold text-black">{DISTRIBUTOR_COPY.dropsHeading}</h2>
          {d.drops.length === 0 ? <p className="mt-2 text-mid">{DISTRIBUTOR_COPY.noDrops}</p> : (
            <div role="region" aria-labelledby="ms-drops" tabIndex={0} className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-mid"><th scope="col" className="py-2 pr-4">Date</th><th scope="col" className="py-2 pr-4 max-sm:hidden">Area</th><th scope="col" className="py-2 pr-4">Doors</th><th scope="col" className="py-2 pr-4 max-sm:hidden">Rate per 1,000</th><th scope="col" className="py-2 pr-4">Amount</th><th scope="col" className="py-2">State</th></tr></thead>
              <tbody>{d.drops.map((r, i) => <tr key={i} className="border-b border-border"><td className="py-2 pr-4 align-top">{calendarDay(r.drop_on)}<span className="block text-mid sm:hidden">{r.area ? `${r.area}, ` : ''}{dollarsCents(r.rate_per_1000_cents)} per 1,000</span></td><td className="py-2 pr-4 max-sm:hidden">{r.area ?? ''}</td><td className="py-2 pr-4 align-top">{r.doors.toLocaleString('en-CA')}</td><td className="py-2 pr-4 max-sm:hidden">{dollarsCents(r.rate_per_1000_cents)}</td><td className="py-2 pr-4 align-top">{dollarsCents(r.amount_cents)}</td><td className="py-2 align-top">{WORD[r.status] ?? r.status}</td></tr>)}</tbody></table></div>)}
        </section>
        {d.tips.length > 0 && <section aria-labelledby="ms-tips"><h2 id="ms-tips" className="font-display text-xl font-bold text-black">{DISTRIBUTOR_COPY.tipsHeading}</h2>
          <p className="mt-2 text-mid">{DISTRIBUTOR_COPY.tipsIntro}</p>
          <ul className="mt-3 space-y-1 text-black" data-testid="statement-tips">{d.tips.map((t, i) => <li key={i}>{tipLine(t, calendarDay)}</li>)}</ul></section>}
        {d.payouts.length > 0 && <section aria-labelledby="ms-paid"><h2 id="ms-paid" className="font-display text-xl font-bold text-black">{DISTRIBUTOR_COPY.paidHeading}</h2>
          <ul className="mt-3 space-y-1 text-mid">{d.payouts.map((o, i) => <li key={i}>{calendarDay(o.paid_on)}: <b className="text-black">{dollarsCents(o.amount_cents)}</b> by {METHOD[o.method] ?? o.method}, for drops from {calendarDay(o.first_drop_on)} to {calendarDay(o.last_drop_on)}</li>)}</ul></section>}
        {d.statements.length > 0 && <section id="monthly" aria-labelledby="ms-months" className="scroll-mt-24"><h2 id="ms-months" className="font-display text-xl font-bold text-black">{STATEMENT_COPY.heading}</h2>
          <p className="mt-2 text-mid">{STATEMENT_COPY.intro}</p>
          <div className="mt-3 divide-y divide-border border-y border-border" data-testid="my-months">{d.statements.map((s, i) => (
            <details key={s.month} open={q.month ? s.month.startsWith(q.month) : i === 0}><summary className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2 font-semibold text-black"><span>{monthWords(s.month)}</span><span>{s.closing_cents < 0 ? `-${dollarsCents(-s.closing_cents)}` : dollarsCents(s.closing_cents)}</span></summary>
              <MonthStatement s={s} file={`/api/month-statement?t=${token}&m=${s.month}`} /></details>))}</div>
        </section>}
        {(d.documents.kinds.length > 0 || d.documents.docs.length > 0) && <section id="documents" aria-labelledby="ms-docs" className="scroll-mt-24"><h2 id="ms-docs" className="font-display text-xl font-bold text-black">{DOCUMENT_COPY.heading}</h2>
          <p className="mt-2 text-mid">{DOCUMENT_COPY.intro}</p>
          {d.documents.docs.length === 0 ? <p className="mt-2 text-mid">{DOCUMENT_COPY.none}</p> : <ul className="mt-3 divide-y divide-border border-y border-border" data-testid="my-documents">{d.documents.docs.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2"><span className="min-w-0"><b className="text-black">{x.kind}</b><span className={`block text-sm ${x.status === 'returned' || x.ended ? 'font-semibold text-red-700' : 'text-mid'}`}>{documentState(x, calendarDay)}</span></span>
              <a href={`/my-statement/${token}/document/${x.id}`} aria-label={`Open the file of ${x.kind}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-dark underline underline-offset-4">Open the file</a></li>))}</ul>}
          {d.documents.kinds.length > 0 && <DocumentSend token={token} kinds={d.documents.kinds} button={btn} />}
        </section>}
        <section id="bank" aria-labelledby="ms-bank"><h2 id="ms-bank" className="font-display text-xl font-bold text-black">{DISTRIBUTOR_COPY.bankHeading}</h2>
          <p className="mt-2 text-mid">{DISTRIBUTOR_COPY.bankIntro}</p>
          {bank && <p className="mt-2 text-black" data-testid="bank-on-file">{bankOnFile(bank)}</p>}
          {q.bank === 'saved' && <p role="status" className="mt-2 font-semibold text-black">{DISTRIBUTOR_COPY.bankSaved}</p>}
          {q.error && <p role="alert" className="mt-2 font-semibold text-red-700">{q.error.slice(0, 200)}</p>}
          {!d.bank_link ? <p className="mt-2 text-black" data-testid="bank-ask">{DISTRIBUTOR_COPY.bankAsk}</p> : <form action={distributorBankSave} className="mt-4 grid max-w-xl gap-3 sm:grid-cols-2">
            <input type="hidden" name="token" value={token} />
            <label className="text-sm font-semibold text-black sm:col-span-2">Name on the account<input name="holder" required maxLength={120} autoComplete="name" className={input} /></label>
            <label className="text-sm font-semibold text-black">Institution number<input name="institution_no" required inputMode="numeric" pattern="[0-9]{3}" maxLength={3} className={input} /></label>
            <label className="text-sm font-semibold text-black">Transit number<input name="transit_no" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5} className={input} /></label>
            <label className="text-sm font-semibold text-black sm:col-span-2">Account number<input name="account_no" required inputMode="numeric" pattern="[0-9 ]{7,15}" maxLength={15} autoComplete="off" className={input} /></label>
            <p className="text-xs text-mid sm:col-span-2">{DISTRIBUTOR_COPY.bankHelp}</p>
            <div className="sm:col-span-2"><button type="submit" className={btn}>{bank ? 'Replace the bank account' : 'Save the bank account'}</button></div>
          </form>}
        </section>
        <p><a href={`/my-routes/${token}`} className={qbtn}>Open your routes</a></p>
        <p className="text-sm text-mid">{DISTRIBUTOR_COPY.mismatch}</p>
      </div>
    </Page>
  )
}
