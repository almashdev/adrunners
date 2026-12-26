import { isoDay } from '@almash/kit/time'
import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { Badge, day, Empty, Records, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Bill { id: string; order_id: string; number: string; supplier: string; supplier_email: string; amount_cents: number; tax_cents: number; due_on: string; status: string; method: string | null; reference: string | null; paid_on: string | null; overdue: boolean }
const lbl = 'mb-1 block text-xs font-semibold text-mid'
const link = 'font-semibold text-brand-dark underline underline-offset-2'
const METHOD: Array<[string, string]> = [['etransfer', 'e-Transfer'], ['cheque', 'Cheque'], ['bank', 'Bank transfer'], ['other', 'Another way']]

export default async function Bills({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const staff = await requireStaff('/staff/bills')
  if (staff.role !== 'admin' && staff.role !== 'finance') return <NotForRole title="Bills to pay" who="Finance" />
  const d = await door<{ to_pay_cents: number; rows: Bill[] }>(staff, 'staff_read', 'supplier_bills')
  const late = (await searchParams).show === 'late'
  const open = d.rows.filter((b) => (late ? b.overdue : b.status === 'to_pay')), past = late ? [] : d.rows.filter((b) => b.status !== 'to_pay'), today = isoDay(new Date())
  return (
    <>
      <Live topics={['money']} />
      <Title sub="Agreed print orders. An Admin pays them from the bank and records it here.">Bills to pay</Title>
      {late && <p className="mb-4 text-sm text-black">Only overdue bills. <Link href="/staff/bills" className={link}>See every bill</Link></p>}
      {open.length === 0 ? late ? <Empty>No bill is overdue.</Empty> : <Empty>Nothing to pay. A bill shows here when Operations agrees a <Link href="/staff/print" className={link}>print order</Link>.</Empty> : (
        <>
          <p className="mb-4 text-sm text-black"><strong className="font-display text-2xl font-extrabold">{dollarsCents(late ? open.reduce((t, b) => t + b.amount_cents + b.tax_cents, 0) : d.to_pay_cents)}</strong> {late ? 'overdue' : 'to pay'}, with HST</p>
          <Records id="bills" className="space-y-3">
            {open.map((b) => (
              <li key={b.id} className="rounded-xl border border-border bg-white p-4" data-testid="bill">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-display text-lg font-bold text-black">{b.supplier}</p><p className="text-sm text-mid"><Link href={`/staff/print/${b.order_id}`} className={link}>{b.number}</Link>, due {day(b.due_on)}{b.overdue && <strong className="ml-2 text-red-700">Overdue</strong>}</p></div>
                  <div className="text-right"><p className="font-display text-xl font-extrabold text-black">{dollarsCents(b.amount_cents + b.tax_cents)}</p><p className="text-xs text-mid">{dollarsCents(b.amount_cents)} plus HST {dollarsCents(b.tax_cents)}</p></div></div>
                {staff.role === 'admin' ? (
                  <details className="mt-2"><summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-brand-dark">Record it as paid</summary>
                    <Act action="supplier_bill_paid" hidden={{ id: b.id }} label="Record as paid" className="grid items-end gap-3 pt-2 sm:grid-cols-4">
                      <div><label className={lbl} htmlFor={`m_${b.id}`}>How</label><select id={`m_${b.id}`} name="method" className={sinput}>{METHOD.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                      <div><label className={lbl} htmlFor={`r_${b.id}`}>Reference</label><input id={`r_${b.id}`} name="reference" maxLength={120} className={sinput} /></div>
                      <div><label className={lbl} htmlFor={`d_${b.id}`}>Paid on</label><input id={`d_${b.id}`} name="paid_on" type="date" max={today} defaultValue={today} className={sinput} /></div>
                    </Act></details>) : <p className="mt-2 text-sm text-mid">An Admin pays it. It is on their To do list.</p>}
              </li>))}
          </Records>
        </>)}
      {past.length > 0 && <section className="mt-8" aria-labelledby="past"><h2 id="past" className="mb-2 font-display text-lg font-bold text-black">Closed bills</h2>
        <Table head={['Printer', 'Order', 'Amount', 'Paid on', 'Reference', 'Status']} label="Closed bills">{past.map((b) => <tr key={b.id}><td className={td}>{b.supplier}</td><td className={td}><Link href={`/staff/print/${b.order_id}`} className={link}>{b.number}</Link></td><td className={td}>{dollarsCents(b.amount_cents + b.tax_cents)}</td><td className={td}>{b.paid_on ? day(b.paid_on) : null}</td><td className={td}>{b.reference}</td><td className={td}><Badge status={b.status} /></td></tr>)}</Table></section>}
    </>
  )
}
