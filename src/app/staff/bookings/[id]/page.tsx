import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArtworkUpload } from '@/features/account/ArtworkUpload'
import { fileSize } from '@/lib/file-size'
import { rewardStaff } from '@/features/site/pages-copy'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/classes'
import { TextButton } from '@/features/staff/Phone'
import { Live } from '@/features/staff/Live'
import { RefundForm } from '@/features/staff/Refund'
import { dollarsCents } from '@/lib/money'
import { Badge, day, dollars, Panel, STATUS_WORD, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'
import { siteData } from '@/server/site'
import { emailLead } from '@/server/actions/staff'
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box'
import '@almash/kit/ui/lead-email.css'

interface Booking { referral: { id: string; business_name: string; code: string; fee: { status: string; amount_cents: number } | null } | null; id: string; lead_id: string | null; number: string; status: string; created_at: string; business_name: string | null; contact_name: string | null; email: string | null; phone: string | null
  area: string | null; run_id: string | null; run_date: string | null; slot_type: string; industry_id: string | null; industry: string | null; service: string | null; quantity: number | null
  config: Record<string, unknown>; estimate_cents: number | null; artwork_status: string; artwork_note: string | null; landing_page: boolean; message: string | null; next: string[]
  runs: Array<{ id: string; run_date: string; open_slots: number }>; areas: Array<{ id: string; name: string }>; history: Array<{ at: string; from: string | null; to: string; by: string | null }>; money: Money; notes: Array<{ at: string; body: string; by: string | null }> }
interface Money { quote_cents: number | null; tax_cents: number | null; quote_note: string | null; quote_sent_at: string | null; quote_expires_at: string | null; paid_at: string | null; terms_version: string | null
  terms_accepted_at: string | null; proof_status: string; proof_note: string | null; proof_sent_at: string | null; refund_limit_cents: number; tax_rate_bp: number
  payments: Array<{ id: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string }>
  refunds: Array<{ id: string; amount_cents: number; reason: string; status: string; asked_by: string | null; created_at: string }>
  base_cents: number | null; bundle_cents: number; late_cents: number; promo_cents: number; reward_cents: number; rewards: { runs: number; bp: number; next_runs: number | null; next_bp: number | null } | null; promo_code: string | null; paid_cents: number; balance_cents: number; terms_document_id: string | null
  campaign: { number: string; slots: Array<{ id: string; number: string; status: string; area: string | null; run_date: string | null }> } | null; cancel_refund_cents: number
  changes: Array<{ id: string; kind: string; what: string; run_date: string | null; note: string | null; status: string; answer: string | null; refund_cents: number | null; new_number: string | null; created_at: string }> }
const METHODS: Array<[string, string]> = [['etransfer', 'e-Transfer'], ['cheque', 'Cheque'], ['cash', 'Cash'], ['bank', 'Bank transfer'], ['other', 'Another way']]
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const PROOF_WORD: Record<string, string> = { none: 'Not sent', sent: 'Sent, waiting for the advertiser', approved: 'Approved by the advertiser', changes: 'Changes asked' }
const PAY_WORD: Record<string, string> = { succeeded: 'Paid', failed: 'Did not go through', pending: 'Waiting for the bank', authorized: 'Authorized', canceled: 'Cancelled', released: 'Released' }
const MOVE_LABEL: Record<string, string> = { quoted: 'Mark as quoted', booked: 'Book the slot', artwork_ok: 'Approve artwork', printed: 'Mark as printed', delivered: 'Mark as delivered', cancelled: 'Cancel' }

const FEE_WORD: Record<string, string> = { accruing: 'earned once the slot runs and is paid', pending_approval: 'waiting for approval', approved: 'approved', paid: 'paid', reversed: 'not due', void: 'not due' }

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/bookings/${id}`)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [b, industries, files, phone, site] = await Promise.all([door<Booking | null>(staff, 'staff_read', 'booking', { id }), door<Array<{ id: string; name: string }>>(staff, 'staff_read', 'industries'),
    door<Array<{ id: string; label: string | null; bytes: number; created_at: string; by: string }>>(staff, 'staff_read', 'artwork', { id }), door<{ line: string }>(staff, 'staff_read', 'calls'), siteData()])
  if (!b) notFound()
  const facts: Array<[string, string | null]> = [['Business', b.business_name], ['Contact', b.contact_name], ['Email', b.email], ['Phone', b.phone], ['Area', b.area], ['Run', b.run_date ? day(b.run_date) : 'No run yet'],
    ['Slot', b.slot_type], ['Industry', b.industry], ['Doors', b.quantity ? b.quantity.toLocaleString('en-CA') : null], ['Estimate', dollars(b.estimate_cents) || null], ['Landing page add-on', b.landing_page ? 'Yes' : null], ['Sent', when(b.created_at)]]
  return (
    <>
      <Live topics={['bookings', 'runs']} />
      <p className="mb-2 text-sm"><Link href="/staff/bookings" className="text-brand-dark underline underline-offset-2">All slot requests</Link></p>
      <Title sub={<span className="flex items-center gap-2"><Badge status={b.status} /> Artwork <Badge status={b.artwork_status} /></span>}>Slot request {b.number}</Title>
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {facts.filter((f): f is [string, string] => !!f[1]).map(([k, v]) => (<div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-mid">{k}</dt><dd className="text-sm text-black">{k === 'Email' && b.lead_id && (staff.role === 'admin' || staff.role === 'sales') ? <LeadEmailBox to={v} send={emailLead.bind(null, b.lead_id)} subject={`Slot request ${b.number}`} /> : v}</dd></div>))}
            </dl>
            {b.phone && phone.line && <div className="mt-4"><TextButton phone={b.phone} canSend={staff.role !== 'finance'} call={{ kind: 'booking', id: b.id }} /></div>}
            {b.message && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-cream p-3 text-sm text-black">{b.message}</p>}
          </Panel>
          <Panel title="Notes">
            <Act action="booking_note" guide="booking-note-add" hidden={{ id: b.id }} label="Add note" className="space-y-2"><label className="sr-only" htmlFor="note">Note</label><textarea id="note" name="note" data-guide="booking-note" rows={2} maxLength={2000} className={`${sinput} py-2`} placeholder="What was said, what is next" /></Act>
            <ul className="mt-4 divide-y divide-border">{b.notes.map((n, i) => <li key={i} className="py-2 text-sm"><p className="whitespace-pre-wrap text-black">{n.body}</p><p className="text-xs text-mid">{n.by ?? 'Staff'}, {when(n.at)}</p></li>)}</ul>
          </Panel>
          <Panel title="History">
            <ul className="space-y-1 text-sm text-mid">
              {b.history.map((h, i) => <li key={i}>{when(h.at)}: {STATUS_WORD[h.from ?? ''] ?? h.from} to {STATUS_WORD[h.to] ?? h.to}{h.by ? `, by ${h.by}` : ''}</li>)}
              <li>{when(b.created_at)}: request sent from the website</li>
            </ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Next step">
            {b.next.length === 0 ? <p className="text-sm text-mid">This slot booking is finished.</p> : (
              <div className="flex flex-col gap-2">{b.next.map((to) => <Act key={to} action="booking_move" guide="booking-move" hidden={{ id: b.id, to }} label={MOVE_LABEL[to] ?? to} quiet={to === 'cancelled'} />)}</div>)}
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
          {['requested', 'quoted'].includes(b.status) && staff.role !== 'finance' && (
            <Panel title="Quote">
              {b.money.quote_cents ? <p className="mb-3 text-sm text-mid">Sent {when(b.money.quote_sent_at!)}: {dollarsCents(b.money.quote_cents)} plus HST {dollarsCents(b.money.tax_cents)}{b.money.quote_expires_at ? `, pay by ${day(b.money.quote_expires_at.slice(0, 10))}` : ''}.
                {b.money.base_cents && b.money.base_cents !== b.money.quote_cents ? ` Your price ${dollarsCents(b.money.base_cents)}${b.money.bundle_cents ? `, bundle saving ${dollarsCents(b.money.bundle_cents)}` : ''}${b.money.late_cents ? `, late booking ${dollarsCents(b.money.late_cents)}` : ''}${b.money.reward_cents ? `, repeat advertiser saving ${dollarsCents(b.money.reward_cents)}` : ''}${b.money.promo_cents ? `, code ${b.money.promo_code} ${dollarsCents(b.money.promo_cents)}` : ''}.` : ''}</p> : null}
              {b.money.rewards?.bp ? <p className="mb-3 text-sm text-mid" data-testid="quote-reward">{rewardStaff(b.money.rewards)}</p> : null}
              <Act action="booking_quote" guide="booking-quote" hidden={{ id: b.id }} label={b.money.quote_cents ? 'Send a new quote' : 'Send the quote'} className="space-y-3">
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="quote_amount">Price before HST, dollars</label>
                  <input id="quote_amount" name="amount" inputMode="decimal" required defaultValue={b.money.quote_cents ? String((b.money.base_cents ?? b.money.quote_cents) / 100) : b.estimate_cents ? String(b.estimate_cents / 100) : ''} className={sinput} /></div>
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="quote_note">Note for the advertiser</label>
                  <textarea id="quote_note" name="note" rows={2} maxLength={1000} defaultValue={b.money.quote_note ?? ''} className={`${sinput} py-2`} /></div>
                <p className="text-xs text-mid">The bundle saving, the repeat advertiser saving or a promo code (the larger one) and the late-booking extra are worked out from the settings, then HST at {b.money.tax_rate_bp / 100} percent is added. The advertiser gets an email with a link to sign the terms, pay and book.</p>
              </Act>
            </Panel>)}
          <Panel title="Payment">
            {b.money.paid_at ? <p className="text-sm text-black">{`Paid ${when(b.money.paid_at)}${b.money.terms_version ? `, terms ${b.money.terms_version} signed` : ''}`.replace(/\.?$/, '.')}</p>
              : b.money.paid_cents > 0 ? <p className="text-sm text-black">Paid so far {dollarsCents(b.money.paid_cents)}, left to pay {dollarsCents(b.money.balance_cents)}.</p> : <p className="text-sm text-mid">Not paid yet.</p>}
            {b.money.reward_cents > 0 && <p className="mt-1 text-sm text-mid">Repeat advertiser saving {dollarsCents(b.money.reward_cents)}, taken off before HST.</p>}
            {b.money.terms_document_id && <p className="mt-1 text-sm"><a href={`/api/documents/${b.money.terms_document_id}`} className="text-brand-dark underline underline-offset-2">Signed advertising terms (PDF)</a></p>}
            {b.money.payments.length > 0 && <ul className="mt-3 divide-y divide-border text-sm" data-testid="payments">{b.money.payments.map((y) => <li key={y.id} className="py-2"><p className="text-black">{dollarsCents(y.amount_cents)}, {PAY_WORD[y.status] ?? y.status}{y.card ? `, ${y.card}` : ''}{y.refunded_cents ? `, refunded ${dollarsCents(y.refunded_cents)}` : ''}</p><p className="text-xs text-mid">{when(y.created_at)}{y.error ? `: ${y.error}` : ''}</p></li>)}</ul>}
            {b.money.refunds.length > 0 && <ul className="mt-3 space-y-1 text-sm text-mid">{b.money.refunds.map((a) => <li key={a.id}>Refund {dollarsCents(a.amount_cents)}: {a.status}, asked by {a.asked_by ?? 'staff'} ({a.reason})</li>)}</ul>}
            {(staff.role === 'finance' || staff.role === 'admin') && b.money.payments.some((y) => y.kind === 'charge' && y.status === 'succeeded' && y.captured_cents > y.refunded_cents) && (
              <RefundForm action="refund_ask" hidden={{ id: b.id }} label="Refund" className="mt-4 space-y-2">
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="refund_amount">Refund, dollars</label><input id="refund_amount" name="amount" inputMode="decimal" required className={sinput} /></div>
                <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="refund_reason">Why</label><input id="refund_reason" name="reason" required maxLength={500} className={sinput} /></div>
                <p className="text-xs text-mid">Up to {dollarsCents(b.money.refund_limit_cents)} goes at once. Above that, another Admin approves it under Approvals.</p>
              </RefundForm>)}
            {(staff.role === 'finance' || staff.role === 'admin') && b.money.quote_cents && b.money.balance_cents > 0 && b.status !== 'cancelled' && (
              <Act action="payment_manual" hidden={{ id: b.id }} label="Record the payment" className="mt-4 space-y-2 border-t border-border pt-4">
                <p className="text-sm font-semibold text-black">Payment made another way</p>
                <div><label className={lbl} htmlFor="manual_amount">Amount received, dollars</label><input id="manual_amount" name="amount" inputMode="decimal" required defaultValue={String(b.money.balance_cents / 100)} className={sinput} /></div>
                <div><label className={lbl} htmlFor="manual_method">How</label><select id="manual_method" name="method" className={sinput}>{METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div><label className={lbl} htmlFor="manual_note">Reference</label><input id="manual_note" name="note" maxLength={500} className={sinput} placeholder="For example: e-Transfer reference" /></div>
                <p className="text-xs text-mid">Paid in full books the slot and emails the receipt. A part payment is acknowledged and the rest stays open.</p>
              </Act>)}
          </Panel>
          {(b.money.changes.length > 0 || b.money.campaign) && (
            <Panel title="Changes and campaign">
              {b.money.changes.map((c) => (
                <div key={c.id} className="border-b border-border py-3 text-sm last:border-0" data-testid="change">
                  <p className="font-semibold text-black">{c.what}{c.run_date ? `, ${day(c.run_date)}` : ''}</p>
                  {c.note && <p className="whitespace-pre-wrap text-mid">{c.note}</p>}
                  <p className="text-xs text-mid">{when(c.created_at)}{c.refund_cents !== null ? `, refund by tier ${dollarsCents(c.refund_cents)}` : ''}{c.status !== 'waiting' ? `, ${c.status}${c.answer ? `: ${c.answer}` : ''}` : ''}{c.new_number ? `, became ${c.new_number}` : ''}</p>
                  {c.status === 'waiting' && staff.role !== 'finance' && (
                    <div className="mt-2 space-y-2">
                      <Act action="change_decide" hidden={{ id: c.id, approve: 'true' }} label={c.kind === 'cancel' ? 'Approve the cancellation' : c.kind === 'extra_run' ? 'Approve and send the quote' : 'Approve'} className="space-y-2">
                        {c.kind === 'extra_run' && <div><label className={lbl} htmlFor={`x_${c.id}`}>Price of the extra run before HST, dollars</label><input id={`x_${c.id}`} name="amount" inputMode="decimal" defaultValue={b.money.base_cents ? String(b.money.base_cents / 100) : ''} className={sinput} /></div>}
                        {c.kind === 'cancel' && <div><label className={lbl} htmlFor={`r_${c.id}`}>Refund, dollars</label><input id={`r_${c.id}`} name="refund" inputMode="decimal" defaultValue={String((c.refund_cents ?? 0) / 100)} className={sinput} /></div>}
                        <div><label className={lbl} htmlFor={`a_${c.id}`}>Note for the advertiser (optional)</label><input id={`a_${c.id}`} name="answer" maxLength={1000} className={sinput} /></div>
                      </Act>
                      <Act action="change_decide" hidden={{ id: c.id, approve: 'false' }} label="Decline" quiet className="space-y-2">
                        <div><label className={lbl} htmlFor={`d_${c.id}`}>Reason for the advertiser</label><input id={`d_${c.id}`} name="answer" maxLength={1000} required className={sinput} /></div>
                      </Act>
                    </div>)}
                </div>))}
              {b.money.campaign && (
                <div className="pt-3 text-sm" data-testid="staff-campaign"><p className="font-semibold text-black">Campaign {b.money.campaign.number}</p>
                  <ul className="mt-1 space-y-1">{b.money.campaign.slots.map((x) => <li key={x.id}>{x.id === b.id ? <span>{x.number} (this one)</span> : <Link href={`/staff/bookings/${x.id}`} className="text-brand-dark underline underline-offset-2">{x.number}</Link>}{x.area ? `, ${x.area}` : ''}{x.run_date ? `, ${day(x.run_date)}` : ''}, {STATUS_WORD[x.status] ?? x.status}</li>)}</ul></div>)}
            </Panel>)}
          {staff.role !== 'finance' && b.status !== 'cancelled' && (
            <Panel title="Add to the campaign">
              <Act action="booking_copy" hidden={{ id: b.id }} label="Add a slot to the campaign" className="space-y-2">
                <div><label className={lbl} htmlFor="copy_area">Area</label><select id="copy_area" name="area_id" defaultValue={''} className={sinput}><option value="">Same area</option>{b.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
                <div><label className={lbl} htmlFor="copy_slot">Slot</label><select id="copy_slot" name="slot_type" defaultValue={''} className={sinput}><option value="">Same slot type</option>{site.slot_types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
                <p className="text-xs text-mid">The new slot is a request in the same campaign: pick its run and send its quote. More slots in a campaign raise the bundle saving on unpaid quotes.</p>
              </Act>
            </Panel>)}
          <Panel title="Run and industry">
            <Act action="booking_set" hidden={{ id: b.id }} label="Save run and industry" className="space-y-3">
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="run_id">Run</label>
                <select id="run_id" name="run_id" defaultValue={b.run_id ?? ''} className={sinput}><option value="">No run yet</option>{b.runs.map((r) => <option key={r.id} value={r.id}>{day(r.run_date)} ({r.open_slots} open)</option>)}{b.run_id && !b.runs.some((r) => r.id === b.run_id) && <option value={b.run_id}>{day(b.run_date)}</option>}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="industry_id">Industry</label>
                <select id="industry_id" name="industry_id" defaultValue={b.industry_id ?? ''} className={sinput}><option value="">Not set</option>{industries.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="estimate_cents">Price, dollars</label>
                <input id="estimate_cents" name="estimate_cents" inputMode="decimal" defaultValue={b.estimate_cents === null ? '' : String(b.estimate_cents / 100)} className={sinput} /></div>
            </Act>
          </Panel>
          <Panel title="Artwork">
            {b.artwork_status === 'approved' ? <p className="text-sm text-mid">Artwork is approved.</p> : (
              <Act action="booking_set" hidden={{ id: b.id, artwork_status: b.artwork_status === 'missing' ? 'received' : 'missing' }} label={b.artwork_status === 'missing' ? 'Mark artwork as received' : 'Mark artwork as missing'} className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="artwork_note">Where the file is</label>
                <input id="artwork_note" name="artwork_note" defaultValue={b.artwork_note ?? ''} maxLength={500} className={sinput} placeholder="For example: emailed on Nov 13" />
              </Act>)}
            {files.length > 0 && <ul className="mt-4 divide-y divide-border" data-testid="artwork-files">{files.map((f) => <li key={f.id} className="py-2 text-sm"><a href={`/api/artwork/${f.id}`} className="font-medium text-brand-dark underline underline-offset-2">{f.label || 'Artwork file'}</a><p className="text-xs text-mid">{fileSize(f.bytes)}, {f.by}, {when(f.created_at)}</p></li>)}</ul>}
            {staff.role !== 'finance' && !['printed', 'delivered', 'cancelled'].includes(b.status) && <div className="mt-4"><ArtworkUpload bookingId={b.id} maxMb={25} compact /></div>}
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
        </div>
      </div>
    </>
  )
}
