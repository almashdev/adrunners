import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Act, sinput } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { day, Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
interface View { on: boolean; sales_share_bp: number; distributors_cents: number; waiting_cents: number
  staff: Array<{ id: string; name: string; owed_cents: number; tips: number }>
  tips: Array<{ id: string; booking_id: string; number: string; business_name: string | null; paid_at: string; amount_cents: number; refunded_cents: number; shares: Array<{ name: string; cents: number }> }>
  payouts: Array<{ id: string; name: string; amount_cents: number; method: string; reference: string | null; paid_on: string }> }
const HOW: Record<string, string> = { payroll: 'With their pay', etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', cash: 'Cash', other: 'Another way' }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

// Tips (0096): what each salesperson is owed, what the distributors get with their payout, and every tip with its split.
export default async function TipsPage() {
  const staff = await requireStaff('/staff/tips')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const v = await door<View>(staff, 'staff_read', 'tips')
  const share = v.sales_share_bp / 100
  return (
    <>
      <Live topics={['money']} />
      <Title sub={v.on ? `After delivery an advertiser can leave a tip: ${share} percent goes to the salesperson, ${100 - share} percent to the distributor. No HST is added and AdRunners keeps none of it.` : 'Tips are off. An Admin turns them on under Settings.'}>Tips</Title>
      <div className="space-y-5">
        <Panel title="Owed to salespeople">
          {v.staff.length === 0 ? <p className="text-sm text-mid">Nothing is owed.</p> : (
            <ul className="divide-y divide-border" data-testid="tips-owed">{v.staff.map((s) => (
              <li key={s.id} className="grid gap-3 py-3 first:pt-0 sm:grid-cols-[1fr_auto]">
                <div><p className="font-semibold text-black">{s.name}: {dollarsCents(s.owed_cents)}</p><p className="text-xs text-mid">{s.owed_cents < 0 ? 'Paid out before a refund. It comes off their next tips.' : `From ${s.tips} ${s.tips === 1 ? 'tip' : 'tips'}.`}</p></div>
                {staff.role === 'admin' && s.owed_cents > 0 ? (
                  <Act action="tip_staff_paid" hidden={{ id: s.id, amount_cents: String(s.owed_cents) }} label="Record it as sent" className="grid gap-2 sm:w-72">
                    <div><label className={lbl} htmlFor={`how_${s.id}`}>How it was sent</label><select id={`how_${s.id}`} name="method" className={sinput}>{Object.entries(HOW).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></div>
                    <div><label className={lbl} htmlFor={`ref_${s.id}`}>Reference</label><input id={`ref_${s.id}`} name="reference" maxLength={120} className={sinput} /></div>
                  </Act>) : s.owed_cents > 0 ? <p className="text-xs text-mid">An Admin sends it and records it here.</p> : null}
              </li>))}</ul>)}
        </Panel>
        <Panel title="Distributors">
          <p className="text-sm text-black">{dollarsCents(v.distributors_cents)} is owed to distributors. It joins each one&apos;s next payout on the <Link href="/staff/distributors" className="text-brand-dark underline underline-offset-2">Distributors</Link> page.</p>
          {v.waiting_cents > 0 && <p className="mt-1 text-sm text-black">{dollarsCents(v.waiting_cents)} waits until Operations confirms who delivered the run.</p>}
        </Panel>
        {v.tips.length === 0 ? <Empty>No tips yet. Each one appears here with its split.</Empty> : (
          <Table head={['Date', 'Slot', 'Tip', 'Shared between']} label="Tips">
            {v.tips.map((t) => (
              <tr key={t.id} className="border-t border-border" data-testid="tips-row">
                <td className={td}>{day(t.paid_at)}</td>
                <td className={td}><Link href={`/staff/bookings/${t.booking_id}`} className="text-brand-dark underline underline-offset-2">{t.number}</Link>{t.business_name ? <span className="block text-xs text-mid">{t.business_name}</span> : null}</td>
                <td className={td}>{dollarsCents(t.amount_cents)}{t.refunded_cents ? <span className="block text-xs text-mid">refunded {dollarsCents(t.refunded_cents)}</span> : null}</td>
                <td className={td}>{t.shares.length ? t.shares.map((s) => <span key={s.name} className="block">{s.name} {dollarsCents(s.cents)}</span>) : 'Waiting'}</td>
              </tr>))}
          </Table>)}
        {v.payouts.length > 0 && <Panel title="Sent to salespeople"><ul className="space-y-1 text-sm text-mid">{v.payouts.map((o) => <li key={o.id}>{day(o.paid_on)}: {o.name}, <b className="text-black">{dollarsCents(o.amount_cents)}</b>, {HOW[o.method] ?? o.method}{o.reference ? `, ${o.reference}` : ''}</li>)}</ul></Panel>}
      </div>
    </>
  )
}
