import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { day, Empty, Panel, Records, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
interface View { on: boolean; sales_share_bp: number; distributors_cents: number; waiting_cents: number
  staff: Array<{ id: string; name: string; owed_cents: number; tips: number }>
  tips: Array<{ id: string; booking_id: string; number: string; business_name: string | null; paid_at: string; amount_cents: number; refunded_cents: number; shares: Array<{ name: string; cents: number }> }>
  payouts: Array<{ id: string; name: string; amount_cents: number; method: string; reference: string | null; paid_on: string }> }
const HOW: Record<string, string> = { payroll: 'With their pay', etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', cash: 'Cash', other: 'Another way' }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

interface Mine { on: boolean; sales_share_bp: number; owed_cents: number; tips: Array<{ id: string; booking_id: string; number: string; paid_at: string; cents: number }>; payouts: Array<{ id: string; amount_cents: number; method: string; reference: string | null; paid_on: string }> }

// A salesperson reads their own tips and nobody else's (0192).
async function YourTips({ staff }: { staff: Awaited<ReturnType<typeof requireStaff>> }) {
  const v = await door<Mine>(staff, 'staff_read', 'my_tips')
  return (
    <>
      <Live topics={['money']} />
      <Title sub={v.on ? `After delivery an advertiser can leave a tip: ${v.sales_share_bp / 100} percent of it is yours when you are the salesperson on the booking.` : 'Tips are off for now.'}>Your tips</Title>
      <div className="space-y-5">
        <Panel title="Owed to you"><p className="text-sm text-black" data-testid="my-tips-owed"><b>{dollarsCents(v.owed_cents)}</b> {v.owed_cents < 0 ? 'was paid to you before a refund. It comes off your next tips.' : v.owed_cents > 0 ? 'An Admin sends it to you, for example with your pay.' : 'is waiting to be sent.'}</p></Panel>
        {v.tips.length === 0 ? <Empty>No tips yet. Each one appears here with your part of it.</Empty> : (
          <Panel title="Each tip"><Records id="my-tips" className="divide-y divide-border">{v.tips.map((t) => (
            <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0" data-testid="my-tips-row">
              <p className="text-sm text-black"><Link href={`/staff/bookings/${t.booking_id}`} className="font-semibold text-brand-dark underline underline-offset-2">{t.number}</Link><span className="text-mid">, {day(t.paid_at)}</span></p>
              <p className="text-sm font-semibold text-black">{dollarsCents(t.cents)}</p>
            </li>))}</Records></Panel>)}
        {v.payouts.length > 0 && <Panel title="Sent to you"><Records id="my-tips-sent" className="space-y-1 text-sm text-mid">{v.payouts.map((o) => <li key={o.id}>{day(o.paid_on)}: <b className="text-black">{dollarsCents(o.amount_cents)}</b>, {HOW[o.method] ?? o.method}{o.reference ? `, ${o.reference}` : ''}</li>)}</Records></Panel>}
      </div>
    </>
  )
}

// Tips (0098): what each salesperson is owed, what the distributors get with their payout, and every tip with its split.
export default async function TipsPage() {
  const staff = await requireStaff('/staff/tips')
  if (staff.role === 'sales') return <YourTips staff={staff} />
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
            <Records id="tips-owed" className="divide-y divide-border" testId="tips-owed">{v.staff.map((s) => (
              <li key={s.id} className="grid gap-3 py-3 first:pt-0 sm:grid-cols-[1fr_auto]">
                <div><p className="font-semibold text-black">{s.name}: {dollarsCents(s.owed_cents)}</p><p className="text-xs text-mid">{s.owed_cents < 0 ? 'Paid out before a refund. It comes off their next tips.' : `From ${s.tips} ${s.tips === 1 ? 'tip' : 'tips'}.`}</p></div>
                {staff.role === 'admin' && s.owed_cents > 0 ? (
                  <Act action="tip_staff_paid" hidden={{ id: s.id, amount_cents: String(s.owed_cents) }} label="Record it as sent" className="grid gap-2 sm:w-72">
                    <div><label className={lbl} htmlFor={`how_${s.id}`}>How it was sent</label><select id={`how_${s.id}`} name="method" className={sinput}>{Object.entries(HOW).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></div>
                    <div><label className={lbl} htmlFor={`ref_${s.id}`}>Reference</label><input id={`ref_${s.id}`} name="reference" maxLength={120} className={sinput} /></div>
                  </Act>) : s.owed_cents > 0 ? <p className="text-xs text-mid">An Admin sends it and records it here.</p> : null}
              </li>))}</Records>)}
        </Panel>
        <Panel title="Distributors">
          <p className="text-sm text-black">{dollarsCents(v.distributors_cents)} is owed to distributors. It joins each one&apos;s next payout on the <Link href="/staff/distributors" className="text-brand-dark underline underline-offset-2">Distributors</Link> page.</p>
          {v.waiting_cents > 0 && <p className="mt-1 text-sm text-black">{dollarsCents(v.waiting_cents)} waits until Operations confirms who delivered the run.</p>}
        </Panel>
        {v.tips.length === 0 ? <Empty>No tips yet. Each one appears here with its split.</Empty> : (
          <Panel title="Every tip">
            <Records id="tips" className="divide-y divide-border">{v.tips.map((t) => (
              <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0" data-testid="tips-row">
                <div className="min-w-0"><p className="break-words text-sm text-black"><Link href={`/staff/bookings/${t.booking_id}`} className="font-semibold text-brand-dark underline underline-offset-2">{t.number}</Link>{t.business_name ? `, ${t.business_name}` : ''}</p>
                  <p className="text-xs text-mid">{day(t.paid_at)}: {t.shares.length ? t.shares.map((s) => `${s.name} ${dollarsCents(s.cents)}`).join(', ') : 'waiting for who delivered'}</p></div>
                <p className="text-sm font-semibold text-black">{dollarsCents(t.amount_cents)}{t.refunded_cents ? <span className="font-normal text-mid">, refunded {dollarsCents(t.refunded_cents)}</span> : null}</p>
              </li>))}</Records>
          </Panel>)}
        {v.payouts.length > 0 && <Panel title="Sent to salespeople"><Records id="tips-sent" className="space-y-1 text-sm text-mid">{v.payouts.map((o) => <li key={o.id}>{day(o.paid_on)}: {o.name}, <b className="text-black">{dollarsCents(o.amount_cents)}</b>, {HOW[o.method] ?? o.method}{o.reference ? `, ${o.reference}` : ''}</li>)}</Records></Panel>}
      </div>
    </>
  )
}
