import { VoiceEnhancer } from '@almash/kit/dictation/enhancer'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NOTICE_TITLE, isEmailCode } from '@/emails/catalogue'
import { callTime } from '@/lib/clock'
import { runDate } from '@/features/request/OpenRuns'
import { toBlocks } from '@almash/kit/esign'
import { AskFreshQuote, ChangeForm, OfferAnswer, PayQuote, ProblemForm, PromoForm, ProofAnswer, QuestionAnswer } from '@/features/pay/QuoteActions'
import type { Problem } from '@/features/pay/problem-words'
import { quoteStop, type Owed } from '@/features/pay/owed-rows'
import { StillToPay } from '@/features/pay/StillToPay'
import { TipCard } from '@/features/pay/TipCard'
import { transferWords, type Told } from '@/features/pay/transfer-words'
import { codeKept } from '@/features/site/pages-copy'
import { DeliveryProof } from '@/features/routes/DeliveryProof'
import { btn, card, h2, Page } from '@/features/site/Page'
import { RequestSteps, statusText } from '@/features/request/RequestSteps'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { setting, writeTo } from '@/lib/site-types'
import { currentAccount } from '@/server/account'
import { rpc } from '@/server/db'
import { ResultsSection } from '@/features/results/ResultsSection'
import { torontoDay } from '@/features/results/model'
import { readResults } from '@/server/results'
import { siteData } from '@/server/site'
import { walletReady } from '@/server/wallet'

interface Mine { id: string; number: string; status: string; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; estimate_cents: number | null; artwork_status: string; own_prints: boolean
  quote_open: boolean; quote_cents: number | null; tax_cents: number | null; total_cents: number | null; quote_note: string | null; quote_expires_at: string | null; paid_at: string | null; proof_status: string; proof_note: string | null
  terms_version: string; refunded_cents: number; artwork_due: string | null; notices: Array<{ code: string; at: string }>
  base_cents: number | null; bundle_cents: number; late_cents: number; promo_cents: number; reward_cents: number; promo_code: string | null; promo_problem: string | null; paid_cents: number; balance_cents: number; etransfer: Told | null
  money: string | null; owed: Owed[]; quote_problem: string | null; credit_cents: number; price_changes: Array<{ at: string; reason: string | null; from_cents: number; to_cents: number }>
  campaign: { number: string; slots: Array<{ number: string; status: string; money?: string | null; area: string | null; run_date: string | null; token: string }> } | null
  changes: Array<{ id: string; what: string; run_date: string | null; status: string; answer: string | null; refund_cents: number | null; new_number: string | null; new_token: string | null; created_at: string }>
  call_at: string | null; can_call: boolean; can_report: boolean; problems: Problem[]; info_ask: string | null; offer: { old_run_date: string; new_run_date: string; note: string | null; until: string } | null
  cancel_refund_cents: number | null; terms_signed: boolean; saved_card: { brand: string | null; last4: string | null } | null; runs: Array<{ id: string; run_date: string }> }
const CHANGE: Record<string, string> = { waiting: 'With our team', approved: 'Done', declined: 'Not possible' }
const cap = (w: string | null) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Card')
const PROOF: Record<string, string> = { none: 'Not sent yet', sent: 'Ready for you to check', approved: 'Approved', changes: 'Changes asked, a new proof is coming' }
const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Toronto' })

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your Slot Request', description: 'The status of your AdRunners slot request: the area, the run date, your quote, your payment, your proof and what happens next.', path: '/my-request', noindex: true })

// Opened by the long token in each email. The token is the key: it shows this one request and nothing else.
export default async function MyRequestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ sent?: string; paid?: string; gift?: string }> }) {
  const [{ token }, q, site] = await Promise.all([params, searchParams, siteData()])
  const [r, agreement] = /^[0-9a-f]{64}$/.test(token) ? await Promise.all([rpc<Mine | null>('my_request', { p_token: token }), rpc<{ body: string } | null>('agreement_current', { p_kind: 'advertising_terms' })]) : [null, null]
  if (!r) notFound()
  // the proof stands beside the answer for the person signed in; the link alone never opens a file
  const me = r.proof_status === 'sent' ? await currentAccount() : null, files = me?.bookings.find((b) => b.token === token)?.files ?? []
  const results = await readResults({ token }).catch(() => null)
  const terms = toBlocks(agreement?.body ?? '').map((b, i) => b.t === 'title' ? null : b.t === 'h' ? <h3 key={i} className="pt-2 font-semibold">{b.text}</h3> : b.t === 'li' ? <p key={i} className="pl-3">{b.text}</p> : <p key={i}>{b.text}</p>)
  const saved = r.saved_card?.last4 ? `${cap(r.saved_card.brand)} ending ${r.saved_card.last4}` : null
  const open = !['cancelled', 'delivered'].includes(r.status)
  const told = r.balance_cents > 0 ? transferWords(r.etransfer) : null
  const waiting = r.changes.some((c) => c.status === 'waiting')
  const quoteOpen = r.quote_open
  const stop = quoteStop(r)
  const balance = r.owed.find((o) => o.kind === 'balance')
  const asked = !r.paid_at && ['requested', 'quoted'].includes(r.status)   // booked by hand: the rest may have come another way
  const rows: Array<[string, string | null]> = [['Request', r.number], ['Status', statusText(r)], ['Area', r.area], ['Run date', r.run_date ? runDate(r.run_date) : 'To be confirmed'],
    ['Slot', r.slot_type], ['Doors', r.quantity ? r.quantity.toLocaleString('en-CA') : null], ['Estimate', !r.quote_cents && r.estimate_cents ? dollarsCents(r.estimate_cents) : null],
    r.own_prints ? ['Pieces', 'You bring them, printed'] : ['Artwork', r.artwork_status === 'missing' ? 'Not received yet' : r.artwork_status === 'received' ? 'Received' : 'Approved'], [r.own_prints ? 'Pieces due' : 'Artwork due', r.artwork_due && !r.paid_at ? null : r.artwork_due ? runDate(r.artwork_due) : null],
    ['Proof', (r.own_prints || r.artwork_status === 'missing') && r.proof_status === 'none' ? null : PROOF[r.proof_status] ?? r.proof_status]]
  return (
    <Page tag="Your request" title={q.sent ? 'Your request is in' : `Request ${r.number}`} trail={[['Home', '/'], ['Your request']]} path="/my-request"
      lead={q.sent ? `Thanks. ${setting(site, 'reply_promise')} We also sent this page to your email.` : undefined}>
      <div className="portal">
      {q.paid && r.owed.length === 0 && <p role="status" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">This is paid already. Nothing more was charged.</p>}
      {/^[0-9]{1,8}$/.test(q.gift ?? '') && <p role="status" data-testid="gift-used" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">Your gift card paid {dollarsCents(Number(q.gift))}.{r.owed.length === 0 ? ' Nothing is left to pay.' : ''}</p>}
      {balance && <div id="pay" className="scroll-mt-28"><StillToPay owed={[balance]} site={site} /></div>}
      <RequestSteps status={r.status} proof={r.proof_status} own={r.own_prints} money={r.money} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className={card} data-testid="my-request">
          <dl className="divide-y divide-border">
            {rows.filter((x): x is [string, string] => !!x[1]).map(([k, v]) => (<div key={k} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{k}</dt><dd className="text-right text-sm font-medium text-black">{v}</dd></div>))}
          </dl>
        </div>
        <div className="space-y-6">
          {r.info_ask && (
            <section id="question" className={`${card} scroll-mt-28`} aria-labelledby="question-h"><h2 id="question-h" className="font-display text-xl font-bold text-black">We have a question</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-black">{r.info_ask}</p><QuestionAnswer token={token} /></section>)}
          {r.offer && (
            <section id="offer" className={`${card} scroll-mt-28`} aria-labelledby="offer-h"><h2 id="offer-h" className="font-display text-xl font-bold text-black">Can your slot move?</h2>
              <p className="mt-2 text-sm text-black">We ask to move your slot from {runDate(r.offer.old_run_date)} to <strong>{runDate(r.offer.new_run_date)}</strong>. Your price stays the same. Answer by {day(r.offer.until)}. No answer means it stays.</p>
              {r.offer.note && <p className="mt-2 whitespace-pre-wrap text-sm text-mid">{r.offer.note}</p>}<OfferAnswer token={token} /></section>)}
          {r.quote_cents ? (
            <section id={balance ? 'price' : 'pay'} className={`${card} scroll-mt-28`} data-testid="quote" data-guide="advertiser-quote" aria-labelledby="quote-h">
              <h2 id="quote-h" className="font-display text-xl font-bold text-black">{balance ? 'Your price' : r.paid_at ? 'Your receipt' : 'Your quote'}</h2>
              <dl className="mt-3 divide-y divide-border text-sm">
                {r.base_cents && r.base_cents !== r.quote_cents ? <div className="flex justify-between py-2"><dt className="text-mid">Slot price</dt><dd className="font-medium text-black">{dollarsCents(r.base_cents)}</dd></div> : null}
                {r.bundle_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Bundle saving</dt><dd className="font-medium text-emerald-800">-{dollarsCents(r.bundle_cents)}</dd></div>}
                {r.late_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Late booking</dt><dd className="font-medium text-black">{dollarsCents(r.late_cents)}</dd></div>}
                {r.reward_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Repeat advertiser saving</dt><dd className="font-medium text-emerald-800">-{dollarsCents(r.reward_cents)}</dd></div>}
                {r.promo_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Code {r.promo_code}</dt><dd className="font-medium text-emerald-800">-{dollarsCents(r.promo_cents)}</dd></div>}
                <div className="flex justify-between py-2"><dt className="text-mid">Price</dt><dd className="font-medium text-black">{dollarsCents(r.quote_cents)}</dd></div>
                <div className="flex justify-between py-2"><dt className="text-mid">HST</dt><dd className="font-medium text-black">{dollarsCents(r.tax_cents)}</dd></div>
                <div className="flex justify-between py-2"><dt className="font-semibold text-black">Total</dt><dd className="font-bold text-black">{dollarsCents(r.total_cents)}</dd></div>
                {r.paid_at && !r.money ? <div className="flex justify-between py-2"><dt className="text-mid">Paid</dt><dd className="font-medium text-black">{day(r.paid_at)}</dd></div>
                  : r.quote_expires_at && r.status === 'quoted' ? <div className="flex justify-between py-2"><dt className="text-mid">Pay by</dt><dd className="font-medium text-black">{day(r.quote_expires_at)}</dd></div> : null}
                {(balance || asked) && r.paid_cents > 0 && <><div className="flex justify-between py-2"><dt className="text-mid">Paid so far</dt><dd className="font-medium text-black">{dollarsCents(r.paid_cents)}</dd></div>
                  <div className="flex justify-between py-2"><dt className="font-semibold text-black">Left to pay</dt><dd className="font-bold text-black">{dollarsCents(r.balance_cents)}</dd></div></>}
                {r.refunded_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Refunded</dt><dd className="font-medium text-black">{dollarsCents(r.refunded_cents)}</dd></div>}
                {r.credit_cents > 0 && <div className="flex justify-between py-2"><dt className="text-mid">Coming back to you</dt><dd className="font-medium text-black">{dollarsCents(r.credit_cents)}</dd></div>}
              </dl>
              {r.credit_cents > 0 && <p className="mt-3 text-sm text-mid">Your price came down after you paid. A person checks the refund, then it goes back the way you paid.</p>}
              {r.price_changes.length > 0 && <div className="mt-4 text-sm" data-testid="price-changes"><h3 className="font-semibold text-black">What changed</h3><ul className="mt-1 space-y-1 text-mid">{r.price_changes.map((c) => <li key={c.at}>{day(c.at)}: {c.reason}. The total went from {dollarsCents(c.from_cents)} to {dollarsCents(c.to_cents)}.</li>)}</ul></div>}
              {r.quote_note && !r.paid_at && <p className="mt-3 whitespace-pre-wrap text-sm text-black">{r.quote_note}</p>}
              {r.promo_problem && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">Your code {r.promo_code}: {r.promo_problem} Take it off to pay the new total.</p>}
              {quoteOpen && r.promo_code && r.reward_cents + r.bundle_cents > 0 && r.promo_cents === 0 ? <p className="mt-3 text-sm text-mid">{codeKept(r.promo_code, r.reward_cents > 0)}</p> : null}
              {quoteOpen && !stop && <PromoForm token={token} code={r.promo_code} />}
              {r.terms_signed && r.paid_at && <p className="mt-3 text-sm text-mid">You signed the advertising terms. The signed copy is under Documents in <Link href="/account#documents" className="underline">your account</Link>.</p>}
              {told && <p role="status" data-testid="transfer-told" className="mt-3 text-sm font-semibold text-black">{told.message}</p>}
              {asked && r.paid_cents > 0 && r.balance_cents === 0 ? <p role="status" className="mt-3 text-sm font-semibold text-black">We have your payment. A person on our team confirms your slot and writes to you.</p> : stop ? <><p role="status" className="mt-3 text-sm font-semibold text-black" data-testid="quote-stop">{stop.text}</p>{stop.ask && <AskFreshQuote token={token} />}</> : quoteOpen || (r.status === 'quoted' && !r.paid_at && r.balance_cents > 0 && r.paid_cents > 0) ? <PayQuote token={token} total={dollarsCents(r.balance_cents)} termsVersion={r.terms_version} terms={terms} savedCard={saved} /> : null}
            </section>
          ) : null}
          {r.status === 'delivered' && <TipCard token={token} />}
          {r.proof_status === 'sent' && (
            <section className={card} aria-labelledby="proof-h">
              <h2 id="proof-h" className="font-display text-xl font-bold text-black">Check your proof</h2>
              {files.length > 0
                ? <ul className="mt-3 space-y-1 text-sm">{files.map((f) => <li key={f.id}><a href={`/api/artwork/${f.id}`} className="font-semibold text-brand-dark underline underline-offset-2">{f.label || 'Artwork file'}</a></li>)}</ul>
                : me ? <p className="mt-2 text-sm text-black">You are signed in as {me.email}. The proof opens for the email of this request: sign out in <Link href="/account" className="font-semibold text-brand-dark underline underline-offset-2">your account</Link>, then sign in with that one.</p>
                : <p className="mt-2 text-sm text-black"><Link href={`/sign-in?next=${encodeURIComponent(`/my-request/${token}`)}`} className="font-semibold text-brand-dark underline underline-offset-2">Sign in to open the proof</Link> with the email of this request. You come straight back here.</p>}
              <p className="mt-2 text-sm text-black">Check every word, price and phone number: what you approve is what is printed.</p>
              {r.proof_note && <p className="mt-2 whitespace-pre-wrap text-sm text-mid">{r.proof_note}</p>}
              <ProofAnswer token={token} />
            </section>
          )}
          {(r.proof_status === 'approved' || r.proof_status === 'changes') && (
            <p role="status" className={`${card} text-sm font-semibold text-black`}>{r.proof_status === 'approved' ? 'Your proof is approved and goes to print.' : 'Thank you. We are making the changes you asked for and send you a new proof.'}</p>
          )}
          {r.campaign && (
            <section className={card} aria-labelledby="campaign-h">
              <h2 id="campaign-h" className={`${h2} text-xl`}>Campaign {r.campaign.number}</h2>
              <p className="mt-1 text-sm text-mid">Slots booked together share the bundle saving.</p>
              <ul className="mt-3 divide-y divide-border text-sm" data-testid="campaign">{r.campaign.slots.map((c) => <li key={c.number} className="flex justify-between gap-4 py-2">
                {c.token === token ? <span className="font-semibold text-black"><span className="whitespace-nowrap">{c.number}</span> (this slot)</span> : <Link href={`/my-request/${c.token}`} className="whitespace-nowrap font-semibold text-brand-dark underline underline-offset-2">{c.number}</Link>}
                <span className="text-mid">{c.area ?? ''}{c.run_date ? `, ${runDate(c.run_date)}` : ''}, {statusText(c)}</span></li>)}</ul>
            </section>)}
          {(open || r.changes.length > 0) && (
            <section className={card} aria-labelledby="change-h">
              <h2 id="change-h" className={`${h2} text-xl`}>Change, extra run or cancel</h2>
              {r.changes.length > 0 && <ul className="mt-3 divide-y divide-border text-sm" data-testid="changes">{r.changes.map((c) => <li key={c.id} className="py-2">
                <p className="flex justify-between gap-4"><span className="text-black">{c.what}{c.run_date ? `, ${runDate(c.run_date)}` : ''}</span><span className="font-semibold text-brand-dark">{CHANGE[c.status] ?? c.status}</span></p>
                {c.answer && <p className="mt-1 text-mid">{c.answer}</p>}
                {c.new_token && <p className="mt-1"><Link href={`/my-request/${c.new_token}`} className="font-semibold text-brand-dark underline underline-offset-2">Open extra run {c.new_number}</Link></p>}</li>)}</ul>}
              {open && !waiting && <ChangeForm token={token} paid={!!r.paid_at} refund={r.cancel_refund_cents ? dollarsCents(r.cancel_refund_cents) : r.paid_cents > 0 ? dollarsCents(0) : null}
                runs={r.runs.map((x) => ({ id: x.id, label: runDate(x.run_date) }))} />}
            </section>)}
          {(r.can_report || r.problems.length > 0) && (
            <section id="problem" className={`${card} scroll-mt-28`} aria-labelledby="problem-h" data-guide="advertiser-problem">
              <h2 id="problem-h" className={`${h2} text-xl`}>{r.can_report ? 'Report a problem' : 'Problems'}</h2>
              {r.problems.length > 0 && <ul className="mt-3 divide-y divide-border text-sm" data-testid="problems">{r.problems.map((x) => <li key={x.id} className="py-2">
                <p className="flex justify-between gap-4"><span className="text-black">{x.what}, {day(x.created_at)}</span><span className="shrink-0 font-semibold text-brand-dark">{x.state}</span></p>
                {x.body && <p className="mt-1 whitespace-pre-wrap text-mid">{x.body}</p>}
                {x.updates?.map((u) => <p key={u.at} className="mt-1 whitespace-pre-wrap text-black"><b>{day(u.at)}:</b> {u.text}</p>)}
                {x.answer && <p className="mt-1 whitespace-pre-wrap text-black"><b>Our answer:</b> {x.answer}</p>}</li>)}</ul>}
              {r.can_report && <ProblemForm token={token} />}
            </section>)}
          {(r.call_at || r.can_call) && (
            <section className={card} aria-labelledby="call-h" data-testid="request-call"><h2 id="call-h" className={`${h2} text-xl`}>{r.call_at ? 'We call you' : 'Talk to us'}</h2>
              <p className="mt-2 text-sm text-black">{r.call_at ? `${callTime(r.call_at)}, Toronto time.` : 'Pick a day and a time, and we call you about this request.'}</p>
              <Link href={`/call/${token}`} prefetch={false} className={`${btn} mt-4`}>{r.call_at ? 'Change or cancel the call' : 'Pick a time for a call'}</Link></section>)}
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
      <DeliveryProof token={token} status={r.status} />
      {results && <ResultsSection token={token} first={results} today={torontoDay()} artwork={!r.own_prints && r.artwork_status !== 'approved' && !['printed', 'delivered', 'cancelled'].includes(r.status)} waiting={r.artwork_status === 'received'} />}
      <p className="mt-6 max-w-xl text-sm text-mid">{setting(site, 'estimate_note')} {r.own_prints ? 'See' : 'Upload artwork and see'} every request in <Link href="/account" className="underline">your account</Link>. Questions? Write to <a className="underline" href={writeTo(setting(site, 'support_email')).href}>{writeTo(setting(site, 'support_email')).text}</a>.</p>
      {walletReady() && ['booked', 'artwork_ok', 'printed', 'delivered'].includes(r.status) && <a href={`/my-request/${token}/wallet`} className={`${btn} mt-6 mr-3`} data-testid="wallet-add">Add to Apple Wallet</a>}
      <Link href="/" className={`${btn} mt-6`}>Back to the AdRunners home page</Link>
      </div>
      <VoiceEnhancer buttonClass="min-h-[44px] rounded-lg border border-border bg-white px-3 text-sm font-semibold text-black" />
    </Page>
  )
}
