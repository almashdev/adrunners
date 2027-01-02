import { PhoneNumber } from '@/features/staff/PhoneNumber'
import { stop } from '@almash/kit/time';
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArtworkUpload } from '@/features/account/ArtworkUpload'
import { fileSize } from '@/lib/file-size'
import { rewardStaff } from '@/features/site/pages-copy'
import { Act } from '@/features/staff/Act'
import { Anyway, PutRight, TransferFailed } from '@/features/staff/PutRight'
import { isoDay } from '@almash/kit/time'
import { CallFirst, type CallFirstState } from '@/features/staff/CallFirst'
import { QuoteMissing, QuotePreview } from '@/features/staff/QuotePreview'
import { StepFix, type StepFixes } from '@/features/staff/StepFix'
import { RestOwed, TellBox } from '@/features/staff/TellBox'
import { sbtn, sinput, sbtn2 } from '@/features/staff/styles'
import { TextButton } from '@/features/staff/Phone'
import { Live } from '@/features/staff/Live'
import { HandRefunds, OpenRefunds, HeldMoney, HOW, METHODS, RefundPayment, refundable, Salesperson, TipsPanel, type Held, type Tips } from '@/features/staff/BookingMoney'
import { centsInput, dollarsCents } from '@/lib/money'
import { bookingNext, bookingSteps, BOOKING_TABS, quoteMissing, suggestedPrice, type BookingTab } from '@/features/staff/booking-next'
import { Tabs } from '@/features/staff/Tabs'
import { Timeline } from '@/features/staff/Timeline'
import { Back, Badge, day, dollars, Panel, STATUS_WORD, when } from '@/features/staff/ui'
import { rateCard } from '@/lib/pricing'
import { door, requireStaff } from '@/server/staff'
import { StaffBookingResults } from '@/features/results/StaffResults'
import { siteData } from '@/server/site'
import { TestBadge, TestMark } from '@/features/staff/TestMark'
import { addLeadAddress, emailFromBooking } from '@/server/actions/staff'
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box'
import '@almash/kit/ui/lead-email.css'

interface Booking { is_test?: boolean; call_first: CallFirstState | null; referral: { id: string; business_name: string; code: string; fee: { status: string; amount_cents: number } | null } | null; id: string; lead_id: string | null; advertiser_id?: string; number: string; status: string; created_at: string; business_name: string | null; contact_name: string | null; email: string | null; phone: string | null
  area_id?: string | null; area: string | null; run_status: string | null; artwork_due: string | null; run_id: string | null; run_date: string | null; slot_type: string; industry_id: string | null; industry: string | null; service: string | null; quantity: number | null
  config: Record<string, unknown>; estimate_cents: number | null; artwork_status: string; artwork_note: string | null; landing_page: boolean; message: string | null; next: string[]
  no_room: 'full' | 'taken' | null; free_runs: Array<{ id: string; run_date: string; open_slots: number }>
  runs: Array<{ id: string; run_date: string; open_slots: number }>; areas: Array<{ id: string; name: string }>; history: Array<{ at: string; from: string | null; to: string; by: string | null }>; money: Money; notes: Array<{ at: string; body: string; by: string | null }>
  info_ask: string | null; info_asked_at: string | null; info_answer: string | null; decline_reason: string | null; offer: { status: string; run_date: string; until: string; answered_at: string | null } | null
  via_page: string | null; assignee_staff_id: string | null; salesperson: string | null; sellers: Array<{ id: string; name: string }>; step_fix_no: StepFixes['step_fix_no']; step_fixes: StepFixes['step_fixes'] }
interface Money { word?: string | null; due_cents?: number; quote_cents: number | null; tax_cents: number | null; quote_note: string | null; quote_sent_at: string | null; quote_expires_at: string | null; paid_at: string | null; terms_version: string | null; balance_due_on: string | null; untold: boolean; credit_cents: number; can_reprice: boolean
  price_changes: Array<{ at: string; kind: string; reason: string | null; from_cents: number | null; to_cents: number; by: string | null; told: boolean }>
  terms_accepted_at: string | null; proof_status: string; proof_note: string | null; proof_sent_at: string | null; refund_limit_cents: number; tax_rate_bp: number
  payments: Array<{ id: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string; from_bank?: boolean; can_fix?: boolean }>
  held: Held[]; tips: Tips; refunds: Array<{ id: string; by_hand: boolean; at_bank?: boolean; amount_cents: number; reason: string; status: string; asked_by: string | null; created_at: string }>
  base_cents: number | null; bundle_cents: number; late_cents: number; promo_cents: number; reward_cents: number; rewards: { runs: number; bp: number; next_runs: number | null; next_bp: number | null } | null; promo_code: string | null; paid_cents: number; balance_cents: number; terms_document_id: string | null
  campaign: { number: string; slots: Array<{ id: string; number: string; status: string; area: string | null; run_date: string | null }> } | null; cancel_refund_cents: number
  changes: Array<{ id: string; kind: string; what: string; run_date: string | null; note: string | null; status: string; answer: string | null; refund_cents: number | null; new_number: string | null; created_at: string }> }
const OFFER_WORD: Record<string, string> = { waiting: 'waits for the advertiser', accepted: 'accepted', declined: 'they keep their date', expired: 'no answer, the slot stays', withdrawn: 'taken back' }
const REFUND_WORD: Record<string, string> = { waiting: 'waits for an Admin', approved: 'approved, not sent yet', declined: 'declined', done: 'sent', failed: 'the provider refused it' }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const PROOF_WORD: Record<string, string> = { none: 'Not sent', sent: 'Sent, waiting for the advertiser', approved: 'Approved by the advertiser', changes: 'Changes asked' }
const PAY_WORD: Record<string, string> = { succeeded: 'Paid', failed: 'Did not go through', pending: 'Waiting for the bank', authorized: 'Authorized', canceled: 'Taken back', released: 'Released' }
const MOVE_LABEL: Record<string, string> = { requested: 'Back to requested', quoted: 'Mark as quoted', booked: 'Book the slot', artwork_ok: 'Approve artwork', printed: 'Mark as printed', delivered: 'Mark as delivered', cancelled: 'Cancel' }

const FEE_WORD: Record<string, string> = { accruing: 'earned once the slot runs and is paid', pending_approval: 'waiting for approval', approved: 'approved', paid: 'paid', reversed: 'not due', void: 'not due' }

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/bookings/${id}`)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [b, industries, files, phone, site] = await Promise.all([door<Booking | null>(staff, 'staff_read', 'booking', { id }), door<Array<{ id: string; name: string }>>(staff, 'staff_read', 'industries'),
    door<Array<{ id: string; label: string | null; bytes: number; created_at: string; by: string }>>(staff, 'staff_read', 'artwork', { id }), door<{ line: string }>(staff, 'staff_read', 'calls'), siteData()])
  if (!b) notFound()
  const next = bookingNext(b), price = suggestedPrice(rateCard(site), b), canWrite = staff.role !== 'finance', canMoney = staff.role === 'finance' || staff.role === 'admin'
  const facts: Array<[string, string | null]> = [['Slot', b.slot_type], ['Industry', b.industry], ['Doors', b.quantity ? b.quantity.toLocaleString('en-CA') : null], ['Price on the request', dollars(b.estimate_cents) || null], ['Service', b.service], ['Landing page add-on', b.landing_page ? 'Yes' : null], ['Sent', when(b.created_at)]]
  const link = 'inline-flex min-h-[44px] max-w-full items-center break-all text-brand-dark underline underline-offset-2 lg:min-h-0'
  const panels: Record<BookingTab, React.ReactNode> = {
    overview: <>
          {b.message ? <Panel title="What they wrote"><p className="whitespace-pre-wrap text-sm text-black">{b.message}</p></Panel> : null}
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {facts.filter((f): f is [string, string] => !!f[1]).map(([k, v]) => (<div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-mid">{k}</dt><dd className="text-sm text-black">{v}</dd></div>))}
            </dl>
          </Panel>
          <Panel title="Notes">
            <Act action="booking_note" guide="booking-note-add" hidden={{ id: b.id }} label="Add note" className="space-y-2"><label className="sr-only" htmlFor="note">Note</label><textarea id="note" name="note" data-guide="booking-note" rows={2} maxLength={2000} className={`${sinput} py-2`} placeholder="What was said, what is next" /></Act>
            <ul className="mt-4 divide-y divide-border">{b.notes.map((n, i) => <li key={i} className="py-2 text-sm"><p className="whitespace-pre-wrap text-black">{n.body}</p><p className="text-xs text-mid">{n.by ?? 'Staff'}, {when(n.at)}</p></li>)}</ul>
          </Panel>
          {b.info_ask && <Panel title="Question to the advertiser"><div data-testid="info-ask"><p className="whitespace-pre-wrap text-sm text-black">{b.info_ask}</p><p className="text-xs text-mid">Asked {when(b.info_asked_at!)}</p>
            <p className="mt-2 whitespace-pre-wrap text-sm font-semibold text-black">{b.info_answer ?? 'No answer yet.'}</p></div></Panel>}
          {b.decline_reason && <Panel title="Why it was declined"><p className="whitespace-pre-wrap text-sm text-black">{b.decline_reason}</p></Panel>}
          {canWrite && ['requested', 'quoted'].includes(b.status) && <Panel title="Ask or decline">
            {b.email && b.call_first && <p className="text-sm text-black">{b.call_first.words} <Link href={`/staff/bookings/${b.id}?tab=money`} className={link}>Open Quote and payment</Link></p>}
            {b.email && !b.call_first && <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Ask for more information</summary><Act action="booking_info_ask" guide="booking-info-ask" hidden={{ id: b.id }} label="Send the question" className="space-y-2">
              <label className={lbl} htmlFor="info_note">What you need to know</label><textarea id="info_note" name="note" rows={2} required minLength={3} maxLength={1000} className={`${sinput} py-2`} /></Act></details>}
            {!b.money.paid_at && b.money.paid_cents === 0 && <details><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">{b.status === 'quoted' ? 'Withdraw the quote' : 'Decline the request'}</summary><Act action="booking_decline" guide="booking-decline" hidden={{ id: b.id }} label={b.status === 'quoted' ? 'Withdraw and tell them' : 'Decline and tell them'} quiet className="space-y-2">
              <label className={lbl} htmlFor="decline_reason">The reason (the advertiser reads this)</label><textarea id="decline_reason" name="reason" rows={2} required minLength={3} maxLength={1000} className={`${sinput} py-2`} /></Act></details>}
          </Panel>}
          {canWrite && <Panel title="Change the status">
            {b.next.length === 0 ? <p className="text-sm text-mid">This slot booking is finished.</p> : (
              <div className="flex flex-wrap gap-2">{b.next.map((to) => <Act key={to} action="booking_move" guide="booking-move" hidden={{ id: b.id, to }} label={MOVE_LABEL[to] ?? to} quiet>
                {to === 'booked' && !b.money.paid_at && b.money.paid_cents > 0 && b.money.balance_cents > 0 && <RestOwed left={dollarsCents(b.money.balance_cents)} />}</Act>)}</div>)}
          </Panel>}
          {staff.role === 'admin' && <Salesperson id={b.id} now={b.assignee_staff_id} sellers={b.sellers} />}
          {b.via_page && <Panel title="Came through a staff page"><p className="text-sm text-black" data-testid="via-page">/p/{b.via_page}{b.salesperson ? `. Salesperson: ${b.salesperson}.` : ''}</p></Panel>}
    </>,
    money: <>
          {['requested', 'quoted'].includes(b.status) && staff.role !== 'finance' && (
            <Panel title="Quote">
              {b.money.quote_cents ? <p className="mb-3 text-sm text-mid">Sent {when(b.money.quote_sent_at!)}: {dollarsCents(b.money.quote_cents)} plus HST {dollarsCents(b.money.tax_cents)}{b.money.quote_expires_at ? `, pay by ${day(isoDay(b.money.quote_expires_at))}` : ''}.
                {b.money.base_cents && b.money.base_cents !== b.money.quote_cents ? ` Your price ${dollarsCents(b.money.base_cents)}${b.money.bundle_cents ? `, bundle saving ${dollarsCents(b.money.bundle_cents)}` : ''}${b.money.late_cents ? `, late booking ${dollarsCents(b.money.late_cents)}` : ''}${b.money.reward_cents ? `, repeat advertiser saving ${dollarsCents(b.money.reward_cents)}` : ''}${b.money.promo_cents ? `, code ${b.money.promo_code} ${dollarsCents(b.money.promo_cents)}` : ''}.` : ''}</p> : null}
              {b.money.rewards?.bp ? <p className="mb-3 text-sm text-mid" data-testid="quote-reward">{rewardStaff(b.money.rewards)}</p> : null}
              {b.call_first && <div className="mb-3"><CallFirst s={b.call_first} back={`/staff/bookings/${b.id}?tab=money`} /></div>}
              <QuoteMissing list={quoteMissing(b)} />
              <Act action="booking_quote" guide="booking-quote" hidden={{ id: b.id }} label={b.money.quote_cents ? 'Send a new quote' : 'Send the quote'} className="space-y-3">
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="quote_amount">Price before HST, dollars</label>
                  <input id="quote_amount" name="amount" inputMode="decimal" required defaultValue={b.money.quote_cents ? centsInput((b.money.base_cents ?? b.money.quote_cents)) : b.estimate_cents ? centsInput(b.estimate_cents) : price ? centsInput(price.cents) : ''} className={sinput} />
                  {price && <p className="mt-1 text-xs text-mid" data-testid="rate-card-price">Rate card today: {dollarsCents(price.cents)} for {price.basis}.{b.estimate_cents && b.estimate_cents !== price.cents ? ` The price on the request is ${dollarsCents(b.estimate_cents)}.` : ''}</p>}</div>
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="quote_note">Note for the advertiser</label>
                  <textarea id="quote_note" name="note" rows={2} maxLength={1000} defaultValue={b.money.quote_note ?? ''} className={`${sinput} py-2`} /></div>
                <p className="text-xs text-mid">The bundle saving, the larger of the repeat and promo savings, the late-booking extra and HST at {b.money.tax_rate_bp / 100} percent are worked out for you. The advertiser gets a link to sign, pay and book.</p>
                {b.status === 'quoted' && <TellBox id="quote_tell" />}
                <QuotePreview />
              </Act>
            </Panel>)}
          {b.money.can_reprice && staff.role !== 'finance' && (
            <Panel title="Change the price">
              <p className="mb-3 text-sm text-mid">For more doors, an add-on or a mistake. A higher price asks the advertiser for the difference. A lower price prepares one refund, and an Admin who did not change the price approves it.</p>
              <Act action="booking_price" hidden={{ id: b.id }} label="Save the new price" className="space-y-3">
                <div><label className={lbl} htmlFor="price_amount">Slot price before HST, dollars</label>
                  <input id="price_amount" name="amount" inputMode="decimal" required defaultValue={centsInput((b.money.base_cents ?? b.money.quote_cents ?? 0))} className={sinput} />
                  <p className="mt-1 text-xs text-mid">Now {dollarsCents(b.money.base_cents ?? b.money.quote_cents)}. The savings, the code and the late booking extra stay as they were agreed. The total is {dollarsCents((b.money.quote_cents ?? 0) + (b.money.tax_cents ?? 0))} with HST.</p></div>
                <div><label className={lbl} htmlFor="price_reason">What changed (the advertiser reads this)</label>
                  <input id="price_reason" name="reason" required minLength={3} maxLength={500} className={sinput} placeholder="For example: 2,000 more doors" /></div>
                <TellBox id="price_tell" />
              </Act>
            </Panel>)}
          {(b.money.price_changes.length > 1 || b.money.untold) && (
            <Panel title="Price history">
              <ul className="divide-y divide-border text-sm" data-testid="price-history">{b.money.price_changes.map((c, i) => <li key={i} className="py-2"><p className="text-black">{c.from_cents ? `${dollarsCents(c.from_cents)} to ${dollarsCents(c.to_cents)}` : dollarsCents(c.to_cents)} with HST{c.reason ? `: ${c.reason}` : ''}</p>
                <p className="text-xs text-mid">{when(c.at)}{c.by ? `, by ${c.by}` : ''}. {c.told ? 'Emailed' : <strong className="text-black">Not emailed</strong>}</p></li>)}</ul>
              {b.money.untold && canWrite && <Act action="booking_tell" hidden={{ id: b.id }} label="Email it now" quiet className="mt-3" />}
            </Panel>)}
          <Panel title="Payment">
            <HeldMoney id={b.id} held={b.money.held} can={staff.role === 'finance' || staff.role === 'admin'} />
            {b.money.paid_at && b.money.word === 'Waiting for payment' ? <p className="text-sm font-semibold text-black">{`The slot is booked and its payment was taken back. ${dollarsCents(b.money.balance_cents)} is to pay${b.money.balance_due_on ? `, by ${day(b.money.balance_due_on)}` : ''}.`}</p>
              : b.money.paid_at ? <p className="text-sm text-black">{`Paid ${when(b.money.paid_at)}${b.money.terms_version ? `, terms ${b.money.terms_version} signed` : ''}`.replace(/\.?$/, '.')}{b.money.balance_cents > 0 ? ` Left to pay: ${dollarsCents(b.money.balance_cents)}${b.money.balance_due_on ? `, by ${day(b.money.balance_due_on)}` : ''}.` : ''}</p>
              : b.money.paid_cents > 0 ? <p className="text-sm text-black">Paid so far {dollarsCents(b.money.paid_cents)}, {b.money.balance_due_on || ['requested', 'quoted'].includes(b.status) ? 'left to pay' : 'not on record'} {dollarsCents(b.money.balance_cents)}.</p> : <p className="text-sm text-mid">Not paid yet.</p>}
            {b.money.credit_cents > 0 && <p className="mt-1 text-sm text-black">{dollarsCents(b.money.credit_cents)} goes back to the advertiser when an Admin approves it under <Link href="/staff/approvals" className="text-brand-dark underline underline-offset-2">Approvals</Link>.</p>}
            {b.money.reward_cents > 0 && <p className="mt-1 text-sm text-mid">Repeat advertiser saving {dollarsCents(b.money.reward_cents)}, taken off before HST.</p>}
            {b.money.terms_document_id && <p className="mt-1 text-sm"><a href={`/api/documents/${b.money.terms_document_id}`} className="text-brand-dark underline underline-offset-2">Signed advertising terms (PDF)</a></p>}
            {b.money.payments.length > 0 && <ul className="mt-3 divide-y divide-border text-sm" data-testid="payments">{b.money.payments.map((y) => <li key={y.id} className="py-2"><p className="text-black">{dollarsCents(y.amount_cents)}, {PAY_WORD[y.status] ?? y.status}{y.card ? `, ${y.card}` : ''}{y.refunded_cents ? `, refunded ${dollarsCents(y.refunded_cents)}` : ''}</p><p className="text-xs text-mid">{when(y.created_at)}{y.kind === 'manual' ? `, ${HOW[y.method] ?? 'by hand'}${y.from_bank ? ' from its bank email' : ''}` : ''}{y.error ? `: ${y.error}` : ''}</p>{y.can_fix && canMoney && <PutRight id={y.id} fromBank={y.from_bank} />}</li>)}</ul>}
            {b.money.refunds.length > 0 && <ul className="mt-3 space-y-1 text-sm text-mid">{b.money.refunds.map((a) => <li key={a.id}>Refund {dollarsCents(a.amount_cents)}: {REFUND_WORD[a.status] ?? a.status}, asked by {a.asked_by ?? 'staff'} ({a.reason})</li>)}</ul>}
            <HandRefunds refunds={b.money.refunds} admin={staff.role === 'admin'} />
            {(staff.role === 'finance' || staff.role === 'admin') && <OpenRefunds refunds={b.money.refunds} />}
            {(staff.role === 'finance' || staff.role === 'admin') && <RefundPayment id={b.id} payments={refundable(b.money.payments)} limit={b.money.refund_limit_cents} />}
            {(staff.role === 'finance' || staff.role === 'admin') && b.money.quote_cents && b.money.balance_cents > 0 && b.status !== 'cancelled' && (
              <Act action="payment_manual" guide="payment-record" hidden={{ id: b.id }} label="Record the payment" className="mt-4 space-y-2 border-t border-border pt-4">
                <p className="text-sm font-semibold text-black">Payment made another way</p>
                <div><label className={lbl} htmlFor="manual_amount">Amount received, dollars</label><input id="manual_amount" name="amount" inputMode="decimal" required defaultValue={centsInput(b.money.balance_cents)} className={sinput} /></div>
                <div><label className={lbl} htmlFor="manual_method">How</label><select id="manual_method" name="method" className={sinput}>{METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div><label className={lbl} htmlFor="manual_note">Reference</label><input id="manual_note" name="note" maxLength={500} className={sinput} placeholder="For example: e-Transfer reference" /></div>
                <Anyway id="manual_anyway" />
                <p className="text-xs text-mid">Paid in full books the slot and emails the receipt. A part payment is acknowledged and the rest stays open.</p>
              </Act>)}
            {canMoney && (b.money.due_cents ?? 0) > 0 && ['quoted', 'booked', 'artwork_ok', 'printed', 'delivered'].includes(b.status) && <TransferFailed id={b.id} hidden={{ booking: b.id }} />}
          </Panel>
          {(b.referral || (staff.role === 'admin' || staff.role === 'sales')) && (
            <Panel title="Referral partner">
              {b.referral ? <p className="mb-3 text-sm text-black" data-testid="booking-referral">Credited to {staff.role === 'ops' ? b.referral.business_name : <Link className="underline" href={`/staff/referral-partners/${b.referral.id}`}>{b.referral.business_name}</Link>} ({b.referral.code}){b.referral.fee ? `. Fee ${dollarsCents(b.referral.fee.amount_cents)}, ${FEE_WORD[b.referral.fee.status] ?? b.referral.fee.status}.` : '.'}</p>
                : <p className="mb-3 text-sm text-mid">No referral partner. Add one when a partner sent this advertiser.</p>}
              {(staff.role === 'admin' || staff.role === 'sales') && b.status !== 'cancelled' && (
                <Act action="referral_booking_credit" hidden={{ id: b.id }} label={b.referral ? 'Change the partner' : 'Credit a partner'} quiet className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="ref_code">Partner code (empty takes the credit off)</label>
                  <input id="ref_code" name="code" maxLength={12} defaultValue={b.referral?.code ?? ''} className={`${sinput} uppercase`} />
                </Act>)}
            </Panel>)}
          <TipsPanel id={b.id} tips={b.money.tips} limit={b.money.refund_limit_cents} money={staff.role === 'finance' || staff.role === 'admin'} />
    </>,
    artwork: <>
          <Panel title="Artwork">
            {b.artwork_status === 'approved' ? <p className="text-sm text-mid">Artwork is approved.</p> : !canWrite ? <p className="text-sm text-mid">{b.artwork_status === 'missing' ? 'We wait for the artwork.' : 'The artwork is here.'}</p> : (
              <Act action="booking_set" hidden={{ id: b.id, artwork_status: b.artwork_status === 'missing' ? 'received' : 'missing' }} label={b.artwork_status === 'missing' ? 'Mark artwork as received' : 'Mark artwork as missing'} className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="artwork_note">Where the file is</label>
                <input id="artwork_note" name="artwork_note" defaultValue={b.artwork_note ?? ''} maxLength={500} className={sinput} placeholder="For example: emailed on Nov 13" />
              </Act>)}
            {files.length > 0 && <ul className="mt-4 divide-y divide-border" data-testid="artwork-files">{files.map((f) => <li key={f.id} className="py-2 text-sm"><a href={`/api/artwork/${f.id}`} className="font-medium text-brand-dark underline underline-offset-2">{f.label || 'Artwork file'}</a><p className="text-xs text-mid">{fileSize(f.bytes)}, {f.by}, {when(f.created_at)}</p></li>)}</ul>}
            {staff.role !== 'finance' && !['printed', 'delivered', 'cancelled'].includes(b.status) && <div className="mt-4"><ArtworkUpload bookingId={b.id} maxMb={25} staff /></div>}
            <div className="mt-4 border-t border-border pt-4">
              <p className="text-sm text-black">Proof: <strong>{PROOF_WORD[b.money.proof_status] ?? b.money.proof_status}</strong></p>
              {b.money.proof_note && <p className="mt-1 whitespace-pre-wrap text-sm text-mid">{b.money.proof_note}</p>}
              {staff.role !== 'finance' && b.artwork_status !== 'missing' && b.money.proof_status !== 'approved' && !['printed', 'delivered', 'cancelled'].includes(b.status) && (
                <Act action="proof_send" hidden={{ id: b.id }} label={b.money.proof_status === 'none' ? 'Send the proof' : 'Send a new proof'} className="mt-2 space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="proof_note">Note with the proof</label>
                  <input id="proof_note" name="note" maxLength={1000} className={sinput} placeholder="For example: logo on the front, offer on the back" />
                  <p className="text-xs text-mid">Upload the proof file above first. The advertiser downloads it from their account and approves it.</p>
                </Act>)}
            </div>
          </Panel>
    </>,
    run: <>
          {(b.money.changes.length > 0 || b.money.campaign) && (
            <Panel title="Changes and campaign">
              {b.money.changes.map((c) => (
                <div key={c.id} className="border-b border-border py-3 text-sm last:border-0" data-testid="change">
                  <p className="font-semibold text-black">{c.what}{c.run_date ? `, ${day(c.run_date)}` : ''}</p>
                  {c.note && <p className="whitespace-pre-wrap text-mid">{c.note}</p>}
                  <p className="text-xs text-mid">{when(c.created_at)}{c.refund_cents !== null ? `, refund by tier ${dollarsCents(c.refund_cents)}` : ''}{c.status !== 'waiting' ? `, ${c.status}${c.answer ? `: ${c.answer}` : ''}` : ''}{c.new_number ? `, became ${c.new_number}` : ''}</p>
                  {c.status === 'waiting' && staff.role !== 'finance' && (
                    <div className="mt-2 space-y-2">
                      {c.kind === 'new_quote' ? <p><Link href={`/staff/bookings/${b.id}?tab=money`} className="text-brand-dark underline underline-offset-2">Send the new quote</Link>. It answers this by itself.</p> : <Act action="change_decide" hidden={{ id: c.id, approve: 'true' }} label={c.kind === 'cancel' ? 'Approve the cancellation' : c.kind === 'extra_run' ? 'Approve and send the quote' : 'Approve'} className="space-y-2">
                        {c.kind === 'extra_run' && <div><label className={lbl} htmlFor={`x_${c.id}`}>Price of the extra run before HST, dollars</label><input id={`x_${c.id}`} name="amount" inputMode="decimal" defaultValue={b.money.base_cents ? centsInput(b.money.base_cents) : ''} className={sinput} /></div>}
                        {c.kind === 'cancel' && <div><label className={lbl} htmlFor={`r_${c.id}`}>Refund, dollars</label><input id={`r_${c.id}`} name="refund" inputMode="decimal" defaultValue={centsInput((c.refund_cents ?? 0))} className={sinput} /></div>}
                        <div><label className={lbl} htmlFor={`a_${c.id}`}>Note for the advertiser (optional)</label><input id={`a_${c.id}`} name="answer" maxLength={1000} className={sinput} /></div>
                      </Act>}
                      <Act action="change_decide" hidden={{ id: c.id, approve: 'false' }} label="Decline" quiet className="space-y-2">
                        <div><label className={lbl} htmlFor={`d_${c.id}`}>Reason for the advertiser</label><input id={`d_${c.id}`} name="answer" maxLength={1000} required className={sinput} /></div>
                      </Act>
                    </div>)}
                </div>))}
              {b.money.campaign && (
                <div className="pt-3 text-sm" data-testid="staff-campaign"><p className="font-semibold text-black">Campaign {b.money.campaign.number}</p>
                  <ul className="mt-1 space-y-1">{b.money.campaign.slots.map((x) => <li key={x.id}>{x.id === b.id ? <span>{x.number} (this one)</span> : <Link href={`/staff/bookings/${x.id}`} className="text-brand-dark underline underline-offset-2">{x.number}</Link>}{x.area ? `, ${x.area}` : ''}{x.run_date ? `, ${day(x.run_date)}` : ''}, {STATUS_WORD[x.status] ?? x.status}</li>)}</ul></div>)}
            </Panel>)}
          <Panel title="Run and industry">
            {b.no_room && (
              <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3" data-testid="free-runs">
                <p className="text-sm font-semibold text-amber-950">{b.no_room === 'full' ? 'This run is full.' : `${b.industry ?? 'This industry'} is taken on this run.`} {b.free_runs.length ? 'The nearest available dates:' : 'No other planned run of this area has room for them. Add a run, or offer another area.'}</p>
                {canWrite && b.free_runs.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{b.free_runs.map((f) => <Act key={f.id} action="booking_set" hidden={{ id: b.id, run_id: f.id }} label={`${day(f.run_date)}, ${f.open_slots} open`} quiet />)}</div>}
              </div>)}
            {canWrite ? <Act action="booking_set" hidden={{ id: b.id }} label="Save run and industry" className="space-y-3">
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="run_id">Run</label>
                <select id="run_id" name="run_id" defaultValue={b.run_id ?? ''} className={sinput}><option value="">No run yet</option>{b.runs.map((r) => <option key={r.id} value={r.id}>{day(r.run_date)} ({r.open_slots} open)</option>)}{b.run_id && !b.runs.some((r) => r.id === b.run_id) && <option value={b.run_id}>{day(b.run_date)}</option>}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="industry_id">Industry</label>
                <select id="industry_id" name="industry_id" defaultValue={b.industry_id ?? ''} className={sinput}><option value="">Not set</option>{industries.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="estimate_cents">Price, dollars</label>
                <input id="estimate_cents" name="estimate_cents" inputMode="decimal" defaultValue={b.estimate_cents === null ? '' : centsInput(b.estimate_cents)} className={sinput} /></div>
              {b.status === 'quoted' && b.money.quote_cents ? <><p className="text-xs text-mid">Another run is a new version of the quote: the late booking extra and the pay-by date follow the run date.</p><TellBox id="run_tell" /></> : null}
            </Act> : <p className="text-sm text-black">{b.run_date ? day(b.run_date) : 'No run yet'}{b.industry ? `, ${b.industry}` : ''}</p>}
          </Panel>
          {(b.offer || (canWrite && ['booked', 'artwork_ok'].includes(b.status) && b.runs.some((r) => r.id !== b.run_id))) && (
            <Panel title="Propose another run date">
              {b.offer && <p className="mb-3 text-sm text-black" data-testid="change-offer">{day(b.offer.run_date)}: {OFFER_WORD[b.offer.status] ?? b.offer.status}{b.offer.status === 'waiting' ? `, until ${stop(when(b.offer.until))}` : '.'}</p>}
              {canWrite && b.offer?.status === 'waiting' ? <Act action="change_offer_withdraw" hidden={{ id: b.id }} label="Take it back" quiet />
                : canWrite && ['booked', 'artwork_ok'].includes(b.status) && <Act action="change_offer" guide="change-offer" hidden={{ id: b.id }} label="Ask the advertiser" className="space-y-2">
                  <div><label className={lbl} htmlFor="offer_run">New run date</label><select id="offer_run" name="run_id" required defaultValue="" className={sinput}><option value="" disabled>Pick a run</option>{b.runs.filter((r) => r.id !== b.run_id).map((r) => <option key={r.id} value={r.id}>{day(r.run_date)} ({r.open_slots} open)</option>)}</select></div>
                  <div><label className={lbl} htmlFor="offer_note">Why (the advertiser reads this)</label><input id="offer_note" name="note" maxLength={1000} className={sinput} /></div></Act>}
            </Panel>)}
          {staff.role !== 'finance' && b.status !== 'cancelled' && (
            <Panel title="Add to the campaign">
              <Act action="booking_copy" hidden={{ id: b.id }} label="Add a slot to the campaign" className="space-y-2">
                <div><label className={lbl} htmlFor="copy_area">Area</label><select id="copy_area" name="area_id" defaultValue={''} className={sinput}><option value="">Same area</option>{b.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
                <div><label className={lbl} htmlFor="copy_slot">Slot</label><select id="copy_slot" name="slot_type" defaultValue={''} className={sinput}><option value="">Same slot type</option>{site.slot_types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
                <p className="text-xs text-mid">The new slot is a request in the same campaign: pick its run and send its quote. More slots in a campaign raise the bundle saving on unpaid quotes.</p>
              </Act>
            </Panel>)}
          <StaffBookingResults staff={staff} id={b.id} />
    </>,
    history: <>
          <Panel title="History">
            <ul className="space-y-1 text-sm text-mid">
              {b.history.map((h, i) => <li key={i}>{when(h.at)}: {STATUS_WORD[h.from ?? ''] ?? h.from} to {STATUS_WORD[h.to] ?? h.to}{h.by ? `, by ${h.by}` : ''}</li>)}
              <li>{when(b.created_at)}: request sent from the website</li>
            </ul>
          </Panel>
          <StepFix b={b} can={staff.role === 'admin' || staff.role === 'ops'} />
    </>
  }
  return (
    <>
      <Live topics={['bookings', 'runs']} />
      <Back href="/staff/bookings">All slot requests</Back>
      <div className="mb-4"><h1 className="font-display text-2xl font-extrabold tracking-tight text-black">Slot request {b.number}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mid"><span className="font-semibold text-black">{b.business_name ?? b.contact_name}</span><Badge status={b.status} />{b.is_test && <TestBadge />}{b.config.tab === 'Distribution' ? <span>Brings printed pieces</span> : <>{b.artwork_status !== 'missing' && <span>Artwork</span>}<Badge status={b.artwork_status} /></>}</p></div>
      <Timeline steps={bookingSteps(b)} cancelled={b.status === 'cancelled'} />
      <section aria-labelledby="next-step" data-testid="next-action" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl staff-next border p-4">
        <div className="min-w-0"><h2 id="next-step" className="font-display text-lg font-bold text-black">{next.title}</h2><p className="text-sm text-mid">{next.detail}</p></div>
        {next.to && canWrite ? <Act action="booking_move" hidden={{ id: b.id, to: next.to }} label={next.label!} />
          : next.label && (next.tab || next.url) ? <Link href={next.url ?? `/staff/bookings/${b.id}?tab=${next.tab}`} scroll={!!next.url} className={`${sbtn} min-h-[44px]`}>{next.label}</Link> : null}
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <aside aria-label="Summary" className="rounded-xl border border-border bg-white p-4 text-sm lg:sticky lg:top-4 lg:order-last" data-testid="booking-summary">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div className="min-w-0"><dt className={lbl}>Contact</dt><dd className="text-black">{b.contact_name ?? 'Not given'}</dd>{(b.email || (b.lead_id && (staff.role === 'admin' || staff.role === 'sales'))) && <dd>{b.call_first && b.email ? <><span className="block break-words text-black">{b.email}</span><Link className={link} href={`/staff/bookings/${b.id}?tab=money`}>Call them first</Link></> : b.lead_id && (staff.role === 'admin' || staff.role === 'sales') ? <LeadEmailBox to={b.email} add={addLeadAddress.bind(null, b.lead_id)} send={emailFromBooking.bind(null, b.lead_id, b.id)} subject={`Slot request ${b.number}`} /> : canWrite && b.advertiser_id ? <LeadEmailBox to={b.email} send={emailFromBooking.bind(null, `inbox:customer:${b.advertiser_id}`, b.id)} subject={`Slot request ${b.number}`} /> : b.email}</dd>}{b.phone && !phone.line && <dd><a className={link} href={`tel:${b.phone}`}>{b.phone}</a></dd>}{b.phone && phone.line && <dd className="text-black">{b.phone}</dd>}</div>
            <div><dt className={lbl}>Run</dt><dd className="text-black">{b.area ?? 'No area'}</dd><dd>{b.run_id && b.run_date ? <Link className={link} href={`/staff/runs/${b.run_id}`}>{day(b.run_date)}</Link> : <span className="text-mid">No run yet</span>}</dd>{b.artwork_due && ['requested', 'quoted', 'booked'].includes(b.status) && <dd className="text-mid">Artwork by {day(b.artwork_due)}</dd>}</div>
            <div><dt className={lbl}>Money</dt><dd className="text-black">{b.money.quote_cents ? `${dollarsCents(b.money.quote_cents + (b.money.tax_cents ?? 0))} with HST` : 'No quote yet'}</dd>{b.money.quote_cents ? <dd className="text-mid">{b.money.balance_cents > 0 ? `${b.money.word ? `${b.money.word}: ` : ''}${dollarsCents(b.money.balance_cents)} to pay` : 'Paid in full'}</dd> : null}</div>
            <div><dt className={lbl}>Proof</dt><dd className="text-black">{PROOF_WORD[b.money.proof_status] ?? b.money.proof_status}</dd></div>
          </dl>
          {b.phone && phone.line && <div className="mt-3 border-t border-border pt-3"><p className="mb-2 text-black"><PhoneNumber phone={b.phone} kind="booking" id={b.id} /></p><TextButton phone={b.phone} canSend={canWrite} call={{ kind: 'booking', id: b.id }} /></div>}
          {staff.role === 'admin' && (b.is_test || ['requested', 'quoted', 'cancelled'].includes(b.status)) && <div className="mt-3 border-t border-border pt-3"><TestMark kind="booking" id={b.id} on={!!b.is_test} /></div>}
        </aside>
        <Tabs label="Parts of this request" tabs={BOOKING_TABS.map((t) => ({ ...t, dot: next.tab === t.id, panel: panels[t.id] }))} />
      </div>
    </>
  )
}
