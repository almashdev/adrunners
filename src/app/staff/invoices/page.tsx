import { isoDay } from '@almash/kit/time'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Live } from '@/features/staff/Live'
import { InvoiceForm, type Person } from '@/features/staff/Side'
import { Badge, day, Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import type { Invoice } from '@/server/account'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
export type Row = Omit<Invoice, 'token' | 'lines' | 'address' | 'note'> & { id: string }
interface View { tax_rate_bp: number; owed_cents: number; people: Person[]; rows: Row[] }

// Invoices to anyone (0195): an advertiser, a partner or a company that never booked a slot. Finance and Admin only.
export default async function Invoices() {
  const staff = await requireStaff('/staff/invoices')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const v = await door<View>(staff, 'staff_read', 'invoices')
  const now = new Date(), due = isoDay(now.setDate(now.getDate() + 14))
  return (
    <>
      <Live topics={['money']} />
      <Title sub={`Bill any person or company, with a private page to pay it. ${v.owed_cents ? `${dollarsCents(v.owed_cents)} is open.` : 'Nothing is open.'}`}>Invoices</Title>
      <div className="space-y-5">
        <details open={v.rows.length === 0} className="rounded-xl border border-border bg-white p-5"><summary className="min-h-[44px] cursor-pointer py-2 font-display text-lg font-bold text-black">New invoice</summary>
          <div className="mt-3 max-w-3xl"><InvoiceForm people={v.people} rate={v.tax_rate_bp} due={due} /></div></details>
        {v.rows.length === 0 ? <Empty>No invoices yet.</Empty> : (
          <Panel title="Every invoice">
            <Table head={['Invoice', 'For', 'Total', 'Open', 'Due', 'Status']} label="Invoices">{v.rows.map((i) => (
              <tr key={i.id} data-testid="invoice-row"><td className={td}><Link href={`/staff/invoices/${i.id}`} className="font-semibold text-brand-dark underline underline-offset-2">{i.number}</Link></td><td className={td}><span className="break-words">{i.bill_to}</span></td>
                <td className={td}>{dollarsCents(i.total_cents)}</td><td className={td}>{dollarsCents(i.owed_cents)}</td><td className={td}>{day(i.due_on)}</td><td className={td}><Badge status={i.late ? 'late' : i.status} /></td></tr>))}</Table>
          </Panel>)}
      </div>
    </>
  )
}
