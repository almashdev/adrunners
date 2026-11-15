import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NOTICE_TITLE, isEmailCode } from '@/emails/catalogue'
import { runDate } from '@/features/request/OpenRuns'
import { PayQuote, ProofAnswer } from '@/features/pay/QuoteActions'
import { btn, card, h2, Page } from '@/features/site/Page'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { rpc } from '@/server/db'
import { siteData } from '@/server/site'

interface Mine { id: string; number: string; status: string; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; estimate_cents: number | null; artwork_status: string
  quote_open: boolean; quote_cents: number | null; tax_cents: number | null; total_cents: number | null; quote_note: string | null; quote_expires_at: string | null; paid_at: string | null; proof_status: string; proof_note: string | null
  terms_version: string; refunded_cents: number; artwork_due: string | null; notices: Array<{ code: string; at: string }> }
const WORDS: Record<string, string> = { requested: 'Received. We are on it.', quoted: 'Quote ready. Pay to book.', booked: 'Paid and booked on the run.', artwork_ok: 'Artwork approved.', printed: 'Printed.', delivered: 'Delivered.', cancelled: 'Cancelled.' }
const PROOF: Record<string, string> = { none: 'Not sent yet', sent: 'Ready for you to check', approved: 'Approved', changes: 'Changes asked, a new proof is coming' }
const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Toronto' })

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your Slot Request', description: 'The status of your AdRunners slot request: the area, the run date, your quote, your payment, your proof and what happens next.', path: '/my-request', noindex: true })

// Opened by the long token in each email. The token is the key: it shows this one request and nothing else.
export default async function MyRequestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ sent?: string }> }) {
  const [{ token }, q, site] = await Promise.all([params, searchParams, siteData()])
  const r = /^[0-9a-f]{64}$/.test(token) ? await rpc<Mine | null>('my_request', { p_token: token }) : null
  if (!r) notFound()
  const quoteOpen = r.quote_open
  const rows: Array<[string, string | null]> = [['Request', r.number], ['Status', WORDS[r.status] ?? r.status], ['Area', r.area], ['Run date', r.run_date ? runDate(r.run_date) : 'To be confirmed'],
    ['Slot', r.slot_type], ['Doors', r.quantity ? r.quantity.toLocaleString('en-CA') : null], ['Estimate', !r.quote_cents && r.estimate_cents ? dollarsCents(r.estimate_cents) : null],
    ['Artwork', r.artwork_status === 'missing' ? 'Not received yet' : r.artwork_status === 'received' ? 'Received' : 'Approved'], ['Artwork due', r.artwork_due && !r.paid_at ? null : r.artwork_due ? runDate(r.artwork_due) : null],
    ['Proof', r.artwork_status === 'missing' && r.proof_status === 'none' ? null : PROOF[r.proof_status] ?? r.proof_status]]
  return (
    <Page tag="Your request" title={q.sent ? 'Your request is in' : `Request ${r.number}`} trail={[['Home', '/'], ['Your request']]} path="/my-request"
      lead={q.sent ? `Thanks. ${setting(site, 'reply_promise')} We also sent this page to your email.` : undefined}>
      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <div className={card} data-testid="my-request">
          <dl className="divide-y divide-border">
            {rows.filter((x): x is [string, string] => !!x[1]).map(([k, v]) => (<div key={k} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{k}</dt><dd className="text-right text-sm font-medium text-black">{v}</dd></div>))}
          </dl>
        </div>
        <div className="space-y-6">
          {r.quote_cents ? (
            <section className={card} data-testid="quote" aria-labelledby="quote-h">
              <h2 id="quote-h" className="font-display text-xl font-bold text-black">{r.paid_at ? 'Your receipt' : 'Your quote'}</h2>
              <dl className="mt-3 divide-y divide-border text-sm">
                <div className="flex justify-between py-2"><dt className="text-mid">Price</dt><dd className="font-medium text-black">{dollarsCents(r.quote_cents)}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-mid">HST</dt><dd className="font-medium text-black">{dollarsCents(r.tax_cents)}</dd></div>
                <div className="flex justify-between py-2"><dt className="font-semibold text-black">Total</dt><dd className="font-bold text-black">{dollarsCents(r.total_cents)}</dd></div>
                {r.paid_at ? <div className="flex justify-between py-2"><dt className="text-mid">Paid</dt><dd className="font-medium text-black">{day(r.paid_at)}</dd></div>
                  : r.quote_expires_at ? <div className="flex justify-between py-2"><dt className="text-mid">Pay by</dt><dd className="font-medium text-black">{day(r.quote_expires_at)}</dd></div> : null}
                {r.refunded_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Refunded</dt><dd className="font-medium text-black">{dollarsCents(r.refunded_cents)}</dd></div>}
              </dl>
              {r.quote_note && !r.paid_at && <p className="mt-3 whitespace-pre-wrap text-sm text-black">{r.quote_note}</p>}
              {quoteOpen ? <PayQuote token={token} total={dollarsCents(r.total_cents)} termsVersion={r.terms_version} />
                : r.status === 'requested' && !r.paid_at ? <p className="mt-3 text-sm text-mid">This quote passed its pay-by date. Reply to the quote email and we send a fresh one.</p> : null}
            </section>
          ) : null}
          {r.proof_status === 'sent' && (
            <section className={card} aria-labelledby="proof-h">
              <h2 id="proof-h" className="font-display text-xl font-bold text-black">Check your proof</h2>
              <p className="mt-2 text-sm text-black">Download the proof file from <Link href="/account" className="font-semibold text-brand-dark underline underline-offset-2">your account</Link> (sign in with the email of this request). Check every word, price and phone number: what you approve is what is printed.</p>
              {r.proof_note && <p className="mt-2 whitespace-pre-wrap text-sm text-mid">{r.proof_note}</p>}
              <ProofAnswer token={token} />
            </section>
          )}
          {(r.proof_status === 'approved' || r.proof_status === 'changes') && (
            <p role="status" className={`${card} text-sm font-semibold text-black`}>{r.proof_status === 'approved' ? 'Your proof is approved and goes to print.' : 'Thank you. We are making the changes you asked for and send you a new proof.'}</p>
          )}
          {r.notices.length > 0 && (
            <section className={card} aria-labelledby="updates-h">
              <h2 id="updates-h" className={`${h2} text-xl`}>Updates</h2>
              <ul className="mt-3 divide-y divide-border text-sm" data-testid="updates">
                {r.notices.map((n, i) => <li key={i} className="flex justify-between gap-4 py-2"><span className="text-black">{isEmailCode(n.code) ? NOTICE_TITLE[n.code] ?? 'Update' : 'Update'}</span><span className="text-mid">{day(n.at)}</span></li>)}
              </ul>
            </section>
          )}
        </div>
      </div>
      <p className="mt-6 max-w-xl text-sm text-mid">{setting(site, 'estimate_note')} Upload artwork and see every request in <Link href="/account" className="underline">your account</Link>. Questions? Write to <a className="underline" href={`mailto:${setting(site, 'support_email')}`}>{setting(site, 'support_email')}</a>.</p>
      <Link href="/" className={`${btn} mt-6`}>Back to the AdRunners home page</Link>
    </Page>
  )
}
