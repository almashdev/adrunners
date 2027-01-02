import Link from 'next/link'
import '@almash/kit/steps/steps.css'
import type { Track } from '@almash/kit/steps'
import { StepsCard } from '@almash/kit/steps/StepsCard'
import { NotForRole } from '@/features/staff/NotForRole'
import { notFound } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { PAYOUT_METHOD } from '@/features/partners/model'
import { Badge, day, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { ToRow } from '@/features/staff/ToRow'
import { DistributorDocuments } from '@/features/staff/DistributorDocuments'
import { tipLine, type DistributorDocs, type TipShare } from '@/features/partner/copy'
import { dollarsCents } from '@/lib/money'
import { Refusal } from '@/server/db'
import { StaffDataChecks } from '@/features/staff/DataChecks'
import { door, requireStaff } from '@/server/staff'

interface Distributor { id: string; name: string; email: string | null; phone: string | null; status: string; rate_per_1000_cents: number; payout_method: string; payout_email: string | null; note: string | null; next_rate_cents: number | null; next_rate_on: string | null; has_link: boolean; first_choice: boolean; created_at: string }
interface Drop { id: string; drop_on: string; doors: number; rate_per_1000_cents: number; amount_cents: number; proof: string; status: string; payout_id: string | null; void_reason: string | null
  run_date: string | null; area: string | null; recorded_by: string | null; recorded_by_name: string | null; confirmed_by_name: string | null }
interface Payout { id: string; status: string; amount_cents: number; first_drop_on: string; last_drop_on: string; method: string | null; reference: string | null; paid_on: string | null; note: string | null; created_at: string; drops: number; doors: number; tips_cents?: number }
interface View { distributor: Distributor; drops: Drop[]; payouts: Payout[]; tips: TipShare[]; tips_owed_cents: number; data_checks?: unknown; steps: Track | null; documents?: DistributorDocs }
interface BankView { on: boolean; bank: { id: string; holder: string; institution_no: string; transit_no: string; last4: string; verified: boolean } | null
  airwallex: Record<string, { status: string; approved: boolean; tried: boolean; stopped: boolean; ref: string | null; error: string | null }> }
const AWX: Record<string, string> = { pending: 'Airwallex: approved, sends within minutes', held: 'Airwallex: held', sending: 'Airwallex: sending', sent: 'Airwallex: sent', failed: 'Airwallex: failed, pay it by hand or send again', canceled: 'Airwallex: cancelled', reversed: 'Airwallex: returned by the bank' }
const awxWord = (a: { status: string; tried: boolean; stopped: boolean }) => a.tried ? 'Airwallex: tried, no answer yet' : a.stopped ? 'Airwallex: the transfer was not approved' : AWX[a.status] ?? `Airwallex: ${a.status}`
const TRIED = 'Airwallex may already hold this payout, so it is not paid by hand. Send it through Airwallex again: the first try is looked up before anything is sent. Or an Admin looks in Airwallex, then cancels it here.'
const RETRY = 'Airwallex did not answer the last try, so it may already hold this payout. The site looks that try up and tries again within the hour. Do not pay it by hand.'
const STOPPED = 'This transfer was not approved in Airwallex. Approve it there, or cancel it there and then an Admin cancels the payout here.'
export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const DROP: Record<string, string> = { recorded: 'To confirm', confirmed: 'Confirmed', paid: 'Paid', void: 'Void' }

// One distributor (0056): drops from recorded to paid, the payouts, and the private statement link.
export default async function DistributorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/distributors/${id}`)
  if (staff.role === 'sales') return <NotForRole title="Distributor" who="Operations and Finance" />
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const v = await door<View>(staff, 'staff_read', 'distributor', { id }).catch((e) => { if (e instanceof Refusal) return null; throw e })
  if (!v) notFound()
  const d = v.distributor
  const bv = await door<BankView>(staff, 'staff_read', 'distributor_bank', { id }).catch((e) => { if (e instanceof Refusal) return null; throw e })
  const admin = staff.role === 'admin', money = admin || staff.role === 'finance', ops = admin || staff.role === 'ops'
  const prepared = v.payouts.find((o) => o.status === 'prepared')
  const awx = prepared ? bv?.airwallex[prepared.id] : undefined, tried = !!awx?.tried, stopped = !!awx?.stopped, retry = tried && awx?.status === 'pending' && awx.approved && !!bv?.on
  const toPay = v.drops.filter((x) => x.status === 'confirmed' && !x.payout_id).reduce((s, x) => s + x.amount_cents, 0) + (prepared ? 0 : v.tips_owed_cents)
  const facts: Array<[string, string | null]> = [['Email', d.email], ['Phone', d.phone], ['Rate', `${dollarsCents(d.rate_per_1000_cents)} per 1,000 doors`],
    ['Paid by', `${PAYOUT_METHOD[d.payout_method] ?? d.payout_method}${d.payout_email ? ` to ${d.payout_email}` : ''}`], ['Statement link', d.has_link ? 'Sent' : 'Not sent yet'], ['Added', when(d.created_at)]]
  return (
    <>
      <Live topics={['runs', 'money']} />
      <ToRow />
      <p className="mb-2 text-sm"><Link href="/staff/distributors" className="text-brand-dark underline underline-offset-2">All distributors</Link></p>
      <Title sub={<span className="flex items-center gap-2"><Badge status={d.status === 'active' ? 'approved' : d.status} /> {dollarsCents(d.rate_per_1000_cents)} per 1,000 doors{d.first_choice && d.status === 'active' ? '. First choice for routes' : ''}</span>}>{d.name}</Title>
      <StaffDataChecks issues={v.data_checks} who={d.name} subject="distributor" subjectId={d.id} canRemind={!!(d.email || d.payout_email)} />
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          {v.steps?.stage && (
            <Panel title="Getting started">
              <StepsCard t={v.steps} viewer="staff" brand="AdRunners" supplier="the distributor" script={{ first_name: d.name.split(' ')[0]! }}
                actions={ops && v.steps.actor === 'owner' && <Act action="distributor_step_nudge" hidden={{ id: d.id }} label="Remind them of this step" quiet />} />
            </Panel>)}
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{facts.filter((f): f is [string, string] => !!f[1]).map(([k, val]) => <div key={k}><dt className={lbl}>{k}</dt><dd className="text-sm text-black break-words">{val}</dd></div>)}</dl>
            {d.note && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-cream p-3 text-sm text-black">{d.note}</p>}
          </Panel>
          {ops && v.documents && <DistributorDocuments d={v.documents} />}
          <Panel title="Drops">
            {v.drops.length === 0 ? <Empty>No drops yet. Record one on the Distributors page.</Empty> : (
              <Table head={['Date', 'Doors', 'Amount', 'State', '']} label="Drops">
                {v.drops.map((x) => (
                  <tr key={x.id} data-testid="drop-row" className="border-t border-border">
                    <td className={td}>{day(x.drop_on)}{x.area ? <span className="block text-xs text-mid">{x.run_date ? `Run ${day(x.run_date)}, ` : ''}{x.area}</span> : null}</td>
                    <td className={td}>{x.doors.toLocaleString('en-CA')}<span className="block text-xs text-mid">{x.proof}</span></td>
                    <td className={td}>{dollarsCents(x.amount_cents)}<span className="block text-xs text-mid">at {dollarsCents(x.rate_per_1000_cents)} per 1,000</span></td>
                    <td className={td}>{DROP[x.status] ?? x.status}{x.payout_id && x.status === 'confirmed' ? ' (in the prepared payout)' : ''}
                      <span className="block text-xs text-mid">{x.recorded_by_name ? `Recorded by ${x.recorded_by_name}` : ''}{x.confirmed_by_name ? `, confirmed by ${x.confirmed_by_name}` : ''}{x.void_reason ? `. ${x.void_reason}` : ''}</span></td>
                    <td className={td}>
                      {ops && x.status === 'recorded' && (admin || x.recorded_by !== staff.id) && <Act action="distributor_drop_act" hidden={{ id: x.id, what: 'confirm' }} label="Confirm" quiet />}
                      {ops && ['recorded', 'confirmed'].includes(x.status) && (
                        <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold text-mid">Void</summary>
                          <Act action="distributor_drop_act" hidden={{ id: x.id, what: 'void' }} label="Void the drop" quiet className="mt-1 space-y-1"><label className="sr-only" htmlFor={`void-${x.id}`}>Why</label><input id={`void-${x.id}`} name="reason" maxLength={500} required placeholder="Why it is void" className={sinput} /></Act></details>)}
                    </td>
                  </tr>))}
              </Table>)}
          </Panel>
          {v.tips.length > 0 && <Panel title="Tips"><ul className="space-y-1 text-sm text-black" data-testid="dist-tips">{v.tips.map((t, i) => <li key={i}>{tipLine(t, day)}</li>)}</ul></Panel>}
          <Panel title="Payouts">
            {v.payouts.length === 0 ? <Empty>No payouts yet.</Empty> : (
              <Table head={['Prepared', 'Amount', 'State', '']} label="Payouts">
                {v.payouts.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className={td}>{when(o.created_at)}<span className="block text-xs text-mid">{o.drops} {o.drops === 1 ? 'drop' : 'drops'}, {o.doors.toLocaleString('en-CA')} doors{o.tips_cents ? `, tips ${dollarsCents(o.tips_cents)}` : ''}, {day(o.first_drop_on)} to {day(o.last_drop_on)}</span></td>
                    <td className={td}>{dollarsCents(o.amount_cents)}</td>
                    <td className={td}>{o.status === 'paid' ? `Paid ${day(o.paid_on)} by ${PAYOUT_METHOD[o.method ?? ''] ?? o.method}${o.reference ? `, ${o.reference}` : ''}` : o.status === 'prepared' ? 'Prepared: an Admin sends it' : 'Cancelled'}{o.note ? <span className="block text-xs text-mid">{o.note}</span> : null}
                      {(() => { const a = bv?.airwallex[o.id]; return a ? <span className="block text-xs text-mid" data-testid="awx-state">{awxWord(a)}{a.error ? `. ${a.error}` : ''}</span> : null })()}</td>
                    <td className={td}>{o.status === 'prepared' && money && (!tried && !stopped ? <Act action="distributor_payout_cancel" hidden={{ id: o.id }} label="Cancel" quiet /> : !admin ? <span className="text-xs text-mid">An Admin cancels it after a look in Airwallex.</span> : (
                      <Act action="distributor_payout_cancel" hidden={{ id: o.id }} label="Cancel" quiet className="space-y-2">
                        <p className="text-xs text-red-700">{stopped ? 'Cancel the transfer in Airwallex first.' : 'Look for this payout in Airwallex first.'} If the money goes out after you cancel here, the distributor is paid twice.</p>
                        <label className="flex items-start gap-2 text-xs text-black"><input type="checkbox" name="checked" value="true" required className="mt-0.5" /><span className="break-all">{stopped ? `Transfer ${awx?.ref} is cancelled in Airwallex` : `No transfer in Airwallex has the request id ${awx?.ref}`}</span></label>
                      </Act>))}</td>
                  </tr>))}
              </Table>)}
          </Panel>
        </div>
        <div className="space-y-5">
          {admin && (d.status === 'active' || d.first_choice) && (
            <Panel title="First choice">
              <p className="mb-2 text-sm text-mid">{!d.first_choice ? 'Each route nobody has is then offered to them first, about 15 minutes after it is saved, the open ones of today too. You can still pick somebody else on a route.'
                : d.status === 'active' ? 'Each route nobody has is offered to them. A route you give to somebody else stays theirs.' : 'They are the first choice, but get no routes until they are active again.'}</p>
              <Act action="distributor_first" hidden={{ id: d.id, on: d.first_choice ? 'false' : 'true' }} label={d.first_choice ? 'No first choice' : 'Make them the first choice'} quiet />
            </Panel>)}
          {money && (
            <Panel title="Pay">
              {prepared ? (
                <>
                  <p className="mb-3 text-sm text-black">Prepared: send <b>{dollarsCents(prepared.amount_cents)}</b> by {PAYOUT_METHOD[d.payout_method] ?? d.payout_method}{d.payout_email ? ` to ${d.payout_email}` : ''}. The Admin To-do stays open until it is recorded.</p>
                  {admin && bv?.on && bv.bank?.verified && !retry && (tried || ['', 'canceled', 'failed'].includes(awx?.status ?? '')) && (
                    <Act action="distributor_payout_approve" hidden={{ id: prepared.id }} label="Send it through Airwallex" className="mb-4 space-y-2"><p className="text-xs text-mid">Pays {dollarsCents(prepared.amount_cents)} to the verified account ending {bv.bank.last4}. The site records it as paid when Airwallex confirms.</p></Act>)}
                  {tried || stopped ? <p className="text-sm text-black">{stopped ? STOPPED : retry ? RETRY : TRIED}</p> : admin ? (
                    <Act action="distributor_payout_paid" hidden={{ id: prepared.id }} label="Record it as sent" className="space-y-2">
                      <div><label className={lbl} htmlFor="pay_method">How it was sent</label><select id="pay_method" name="method" defaultValue={d.payout_method} className={sinput}>{Object.entries(PAYOUT_METHOD).map(([k, val]) => <option key={k} value={k}>{val}</option>)}</select></div>
                      <div><label className={lbl} htmlFor="pay_ref">Reference</label><input id="pay_ref" name="reference" maxLength={120} className={sinput} /></div>
                      <div><label className={lbl} htmlFor="pay_on">Date sent</label><input id="pay_on" name="paid_on" type="date" className={sinput} /></div>
                    </Act>) : <p className="text-sm text-mid">An Admin sends the money by hand and records it here.</p>}
                </>
              ) : toPay > 0 ? (
                <Act action="distributor_payout_prepare" hidden={{ id: d.id }} label={`Prepare a payout of ${dollarsCents(toPay)}`} className="space-y-2"><p className="text-xs text-mid">{v.tips_owed_cents ? `Includes ${dollarsCents(v.tips_owed_cents)} of tips. ` : ''}An Admin gets a To-do to send it. Nothing is sent by the site.</p></Act>
              ) : <p className="text-sm text-mid">No confirmed drop to pay.</p>}
            </Panel>)}
          {bv && (
            <Panel title="Bank account">
              {bv.bank ? (
                <>
                  <p className="text-sm text-black" data-testid="dist-bank">{bv.bank.holder}: institution {bv.bank.institution_no}, transit {bv.bank.transit_no}, account ending {bv.bank.last4}</p>
                  <p className="mt-1 text-sm text-mid">{bv.bank.verified ? 'Verified with the distributor.' : 'Not verified yet. Call the distributor and read back these numbers before you verify.'}</p>
                  {admin && !bv.bank.verified && <Act action="distributor_bank_verify" hidden={{ id: bv.bank.id }} label="Verified with the distributor" quiet className="mt-2" />}
                </>) : <p className="text-sm text-mid">No bank account yet. The distributor adds one on their statement page.</p>}
              <p className="mt-3 text-sm text-mid">Airwallex payouts are {bv.on ? 'on' : 'off'}.{bv.on ? '' : ' Payouts are sent by hand.'}</p>
              {admin && <Act action="payout_switch" hidden={{ on: bv.on ? 'false' : 'true' }} label={bv.on ? 'Turn Airwallex payouts off' : 'Turn Airwallex payouts on'} quiet className="mt-2" />}
            </Panel>)}
          {admin && ['active', 'paused'].includes(d.status) && (
            <Panel title="Statement link">
              <p className="mb-2 text-sm text-mid">The distributor sees every drop, its amount and what was paid on a private page.</p>
              <Act action="distributor_link" hidden={{ id: d.id }} label="Email a new private link" quiet />
            </Panel>)}
          {d.next_rate_on && d.next_rate_cents !== null && (
            <Panel title="New rate"><p className="text-sm text-black" data-testid="next-rate">{dollarsCents(d.next_rate_cents)} per 1,000 doors from {day(d.next_rate_on)}.</p>
              {admin && <Act action="distributor_rate_keep" hidden={{ id: d.id }} label="Keep the rate of today" quiet className="mt-2" />}</Panel>)}
          {ops && (
            <Panel title="Edit">
              <Act action="distributor_save" hidden={{ id: d.id }} label="Save" quiet className="space-y-2">
                <div><label className={lbl} htmlFor="e_name">Name</label><input id="e_name" name="name" maxLength={120} defaultValue={d.name} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_email">Email</label><input id="e_email" name="email" type="email" maxLength={200} defaultValue={d.email ?? ''} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_phone">Phone</label><input id="e_phone" name="phone" type="tel" maxLength={40} defaultValue={d.phone ?? ''} className={sinput} /></div>
                <div><label className={lbl} htmlFor="e_status">State</label><select id="e_status" name="status" defaultValue={d.status} className={sinput}><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select></div>
                {admin && <>
                  <div><label className={lbl} htmlFor="e_method">Paid by</label><select id="e_method" name="payout_method" defaultValue={d.payout_method} className={sinput}>{Object.entries(PAYOUT_METHOD).map(([k, val]) => <option key={k} value={k}>{val}</option>)}</select></div>
                <div><label className={lbl} htmlFor="e_payemail">e-Transfer email</label><input id="e_payemail" name="payout_email" type="email" maxLength={200} defaultValue={d.payout_email ?? ''} className={sinput} /></div>
                </>}
                {admin && <div><label className={lbl} htmlFor="e_rate">Rate per 1,000 doors, dollars</label><input id="e_rate" name="rate" inputMode="decimal" defaultValue={String(d.rate_per_1000_cents / 100)} className={sinput} /><p className="mt-1 text-xs text-mid">The distributor is told by email. A lower rate needs days of notice, set in Settings.</p></div>}
                {admin && <div><label className={lbl} htmlFor="e_ratefrom">The new rate starts on</label><input id="e_ratefrom" name="rate_from" type="date" className={sinput} /><p className="mt-1 text-xs text-mid">Empty: the first day it can.</p></div>}
                <div><label className={lbl} htmlFor="e_note">Staff note</label><textarea id="e_note" name="note" rows={2} maxLength={2000} defaultValue={d.note ?? ''} className={`${sinput} py-2`} /></div>
              </Act>
            </Panel>)}
        </div>
      </div>
    </>
  )
}
