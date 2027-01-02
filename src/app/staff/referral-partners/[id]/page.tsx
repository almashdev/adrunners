import { PlaceInput } from '@/features/forms/AddressFill'
import Link from 'next/link'
import { NotForRole } from '@/features/staff/NotForRole'
import { ADDRESS_SOON, bareAddress } from '@/lib/site-types'
import { notFound } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { PARTNER_KINDS, PAYOUT_METHOD } from '@/features/partners/model'
import { Badge, day, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { Refusal } from '@/server/db'
import { door, requireStaff } from '@/server/staff'

interface Partner { id: string; kind: keyof typeof PARTNER_KINDS; status: string; business_name: string; contact_name: string | null; email: string | null; phone: string | null; city: string | null
  payout_method: string; payout_email: string | null; rate_kind: 'flat' | 'percent'; flat_cents: number; rate_bp: number; code: string; source: string; signup_note: string | null; staff_note: string | null
  link: string | null; rate_text: string; has_link: boolean; created_at: string; decided_at: string | null; decided_by_name: string | null }
interface Earning { id: string; kind: 'earning' | 'clawback' | 'top_up'; status: string; base_cents: number; amount_cents: number; reason: string | null; earned_at: string | null; payout_id: string | null; taken_back: boolean
  created_at: string; booking_id: string; number: string; booking_status: string; advertiser: string | null }
interface Payout { id: string; status: string; amount_cents: number; method: string | null; reference: string | null; paid_on: string | null; created_at: string; note: string | null; fees: number }
interface View { partner: Partner; earnings: Earning[]; slots_no_fee: Array<{ booking_id: string; number: string; status: string; created_at: string }>; payouts: Payout[] }
export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const FEE: Record<string, string> = { accruing: 'Accruing', pending_approval: 'To approve', approved: 'Approved', paid: 'Paid', reversed: 'Not due', void: 'Not due' }

// One referral partner (0055): details, the link, the flyer, every fee from accruing to paid, and the payouts.
export default async function ReferralPartner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/referral-partners/${id}`)
  if (staff.role === 'ops') return <NotForRole title="Referral partner" who="Sales and Finance" />
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const v = await door<View>(staff, 'staff_read', 'referral_partner', { id }).catch((e) => { if (e instanceof Refusal) return null; throw e })
  if (!v) notFound()
  const p = v.partner
  const admin = staff.role === 'admin', money = admin || staff.role === 'finance'
  const prepared = v.payouts.find((o) => o.status === 'prepared')
  const toPay = v.earnings.filter((e) => e.status === 'approved' && !e.payout_id).reduce((s, e) => s + e.amount_cents, 0)
  const facts: Array<[string, string | null]> = [['Kind', PARTNER_KINDS[p.kind] ?? p.kind], ['Contact', p.contact_name], ['Email', p.email], ['Phone', p.phone], ['City', p.city], ['Code', p.code],
    ['Link', p.link ? bareAddress(p.link) : ADDRESS_SOON], ['Rate', p.rate_text], ['Paid by', `${PAYOUT_METHOD[p.payout_method] ?? p.payout_method}${p.payout_email ? ` to ${p.payout_email}` : ''}`],
    ['Joined', `${p.source === 'signup' ? 'Signed up' : 'Added by staff'} ${when(p.created_at)}`], ['Decided', p.decided_at ? `${when(p.decided_at)}${p.decided_by_name ? ` by ${p.decided_by_name}` : ''}` : null]]
  return (
    <>
      <Live topics={['leads', 'money']} />
      <p className="mb-2 text-sm"><Link href="/staff/referral-partners" className="text-brand-dark underline underline-offset-2">All referral partners</Link></p>
      <Title sub={<span className="flex items-center gap-2"><Badge status={p.status === 'active' ? 'approved' : p.status === 'pending' ? 'new' : p.status} /> {p.rate_text}</span>}>{p.business_name}</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{facts.filter((f): f is [string, string] => !!f[1]).map(([k, val]) => <div key={k}><dt className={lbl}>{k}</dt><dd className="text-sm text-black break-words">{val}</dd></div>)}</dl>
            {p.signup_note && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-cream p-3 text-sm text-black">{p.signup_note}</p>}
            {p.status === 'active' && p.link && <p className="mt-4"><a className="text-sm font-semibold text-brand-dark underline" href={`/staff/referral-partners/${p.id}/flyer`} data-testid="partner-flyer">Download the flyer with the QR code (PDF)</a></p>}
          </Panel>
          <Panel title="Fees">
            {v.earnings.length === 0 ? <Empty>No fees yet. A slot request with this partner&apos;s code starts one.</Empty> : (
              <Table head={['Slot', 'Fee', 'State', '']} label="Fees">
                {v.earnings.map((e) => (
                  <tr key={e.id} data-testid="fee-row" className="border-t border-border">
                    <td className={td}><Link className="underline" href={`/staff/bookings/${e.booking_id}`}>{e.number}</Link><span className="block text-xs text-mid">{e.advertiser}</span></td>
                    <td className={td}>{dollarsCents(e.amount_cents)}<span className="block text-xs text-mid">{e.kind === 'clawback' ? 'Taken back' : e.kind === 'top_up' ? 'Added' : `on ${dollarsCents(e.base_cents)}`}</span></td>
                    <td className={td}>{FEE[e.status] ?? e.status}{e.payout_id && e.status === 'approved' ? ' (in the prepared payout)' : ''}{e.taken_back ? ' (taken back)' : ''}{e.reason ? <span className="block text-xs text-mid">{e.reason}</span> : null}</td>
                    <td className={td}>
                      {money && e.status === 'pending_approval' && <Act action="referral_earning_act" hidden={{ id: e.id, what: 'approve' }} label="Approve" quiet />}
                      {admin && e.kind === 'earning' && ['accruing', 'pending_approval', 'approved', 'paid'].includes(e.status) && !e.taken_back && (
                        <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold text-mid">Not due</summary>
                          <Act action="referral_earning_act" hidden={{ id: e.id, what: 'reverse' }} label="Mark not due" quiet className="mt-1 space-y-1"><label className="sr-only" htmlFor={`rev-${e.id}`}>Why</label><input id={`rev-${e.id}`} name="reason" maxLength={300} placeholder="Why it is not due" className={sinput} /></Act></details>)}
                    </td>
                  </tr>))}
              </Table>)}
            {v.slots_no_fee.length > 0 && <p className="mt-3 text-xs text-mid">Credited without a fee yet: {v.slots_no_fee.map((s) => s.number).join(', ')}.</p>}
          </Panel>
          <Panel title="Payouts">
            {v.payouts.length === 0 ? <Empty>No payouts yet.</Empty> : (
              <Table head={['Prepared', 'Amount', 'State', '']} label="Payouts">
                {v.payouts.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className={td}>{when(o.created_at)}<span className="block text-xs text-mid">{o.fees} {o.fees === 1 ? 'fee' : 'fees'}</span></td>
                    <td className={td}>{dollarsCents(o.amount_cents)}</td>
                    <td className={td}>{o.status === 'paid' ? `Paid ${day(o.paid_on)} by ${PAYOUT_METHOD[o.method ?? ''] ?? o.method}${o.reference ? `, ${o.reference}` : ''}` : o.status === 'prepared' ? 'Prepared: an Admin sends it' : 'Cancelled'}{o.note ? <span className="block text-xs text-mid">{o.note}</span> : null}</td>
                    <td className={td}>{o.status === 'prepared' && money && <Act action="referral_payout_cancel" hidden={{ id: o.id }} label="Cancel" quiet />}</td>
                  </tr>))}
              </Table>)}
          </Panel>
        </div>
        <div className="space-y-5">
          {admin && ['pending', 'active', 'paused'].includes(p.status) && (
            <Panel title="Decide">
              <div className="flex flex-col gap-2">
                {p.status === 'pending' && <Act action="referral_partner_decide" hidden={{ id: p.id, to: 'approve' }} label="Approve and send their link" />}
                {p.status === 'pending' && <Act action="referral_partner_decide" hidden={{ id: p.id, to: 'decline' }} label="Decline" quiet className="space-y-1"><label className="sr-only" htmlFor="decline-reason">Reason (in the email)</label><input id="decline-reason" name="reason" maxLength={500} placeholder="Reason (in the email, optional)" className={sinput} /></Act>}
                {p.status === 'active' && <Act action="referral_partner_decide" hidden={{ id: p.id, to: 'pause' }} label="Pause the code" quiet />}
                {p.status === 'paused' && <Act action="referral_partner_decide" hidden={{ id: p.id, to: 'resume' }} label="Resume the code" />}
                {['active', 'paused'].includes(p.status) && <Act action="referral_partner_link" hidden={{ id: p.id }} label="Email a new private link" quiet />}
                {['active', 'paused'].includes(p.status) && <Act action="referral_partner_decide" hidden={{ id: p.id, to: 'end' }} label="End the partnership" quiet />}
              </div>
            </Panel>)}
          {money && (
            <Panel title="Pay">
              {prepared ? (
                <>
                  <p className="mb-3 text-sm text-black">Prepared: send <b>{dollarsCents(prepared.amount_cents)}</b> by {PAYOUT_METHOD[p.payout_method] ?? p.payout_method}{p.payout_email ? ` to ${p.payout_email}` : ''}. The Admin To-do stays open until it is recorded.</p>
                  {admin ? (
                    <Act action="referral_payout_paid" hidden={{ id: prepared.id }} label="Record it as sent" className="space-y-2">
                      <div><label className={lbl} htmlFor="pay_method">How it was sent</label><select id="pay_method" name="method" defaultValue={p.payout_method} className={sinput}>{Object.entries(PAYOUT_METHOD).map(([k, val]) => <option key={k} value={k}>{val}</option>)}</select></div>
                      <div><label className={lbl} htmlFor="pay_ref">Reference</label><input id="pay_ref" name="reference" maxLength={120} className={sinput} /></div>
                      <div><label className={lbl} htmlFor="pay_on">Date sent</label><input id="pay_on" name="paid_on" type="date" className={sinput} /></div>
                    </Act>) : <p className="text-sm text-mid">An Admin sends the money by hand and records it here.</p>}
                </>
              ) : toPay > 0 ? (
                <Act action="referral_payout_prepare" hidden={{ id: p.id }} label={`Prepare a payout of ${dollarsCents(toPay)}`} className="space-y-2"><p className="text-xs text-mid">An Admin gets a To-do to send it. Nothing is sent by the site.</p></Act>
              ) : <p className="text-sm text-mid">Nothing approved to pay.</p>}
            </Panel>)}
          {(admin || staff.role === 'sales') && (
            <Panel title="Edit">
              <Act action="referral_partner_save" hidden={{ id: p.id }} label="Save" quiet className="space-y-2">
                <div><label className={lbl} htmlFor="e_kind">Kind</label><select id="e_kind" name="kind" defaultValue={p.kind} className={sinput}>{Object.entries(PARTNER_KINDS).map(([k, val]) => <option key={k} value={k}>{val}</option>)}</select></div>
                <div><label className={lbl} htmlFor="e_business">Business name</label><input id="e_business" name="business_name" maxLength={120} defaultValue={p.business_name} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_contact">Contact name</label><input id="e_contact" name="contact_name" maxLength={120} defaultValue={p.contact_name ?? ''} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_email">Email</label><input id="e_email" name="email" type="email" maxLength={200} defaultValue={p.email ?? ''} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_phone">Phone</label><input id="e_phone" name="phone" type="tel" maxLength={40} defaultValue={p.phone ?? ''} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_city">City</label><PlaceInput id="e_city" name="city" maxLength={80} defaultValue={p.city ?? ''} className={sinput} /></div>
                {admin && <>
                  <div><label className={lbl} htmlFor="e_method">Paid by</label><select id="e_method" name="payout_method" defaultValue={p.payout_method} className={sinput}>{Object.entries(PAYOUT_METHOD).map(([k, val]) => <option key={k} value={k}>{val}</option>)}</select></div>
                <div><label className={lbl} htmlFor="e_payemail">e-Transfer email</label><input id="e_payemail" name="payout_email" type="email" maxLength={200} defaultValue={p.payout_email ?? ''} className={sinput} /></div>
                </>}
                {admin && <>
                  <div><label className={lbl} htmlFor="e_ratekind">Rate</label><select id="e_ratekind" name="rate_kind" defaultValue={p.rate_kind} className={sinput}><option value="flat">A flat fee per slot</option><option value="percent">A share of the slot price</option></select></div>
                  <div><label className={lbl} htmlFor="e_flat">Flat fee, dollars</label><input id="e_flat" name="flat" inputMode="decimal" defaultValue={String(p.flat_cents / 100)} className={sinput} /></div>
                  <div><label className={lbl} htmlFor="e_percent">Share, percent</label><input id="e_percent" name="percent" inputMode="decimal" defaultValue={String(p.rate_bp / 100)} className={sinput} /></div>
                  <p className="text-xs text-mid">A new rate counts for new slots. A slot keeps the rate it was credited at.</p>
                </>}
                <div><label className={lbl} htmlFor="e_note">Staff note</label><textarea id="e_note" name="staff_note" rows={2} maxLength={2000} defaultValue={p.staff_note ?? ''} className={`${sinput} py-2`} /></div>
              </Act>
            </Panel>)}
        </div>
      </div>
    </>
  )
}
