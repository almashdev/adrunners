import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { Badge, day, Empty, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Order { id: string; number: string; status: string; run_id: string; area: string; run_date: string; supplier: string; due_on: string; ready_on: string | null; total: number; cost_cents: number | null; agreed: boolean; late: boolean; closed: boolean }
const link = 'font-semibold text-brand-dark underline underline-offset-2'

export default async function PrintOrders({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const staff = await requireStaff('/staff/print')
  if (staff.role === 'sales') return <NotForRole title="Print orders" who="Operations and Finance" />
  const rows = await door<Order[]>(staff, 'staff_read', 'print_orders')
  const late = (await searchParams).show === 'late', open = rows.filter((o) => (late ? o.late : !o.closed)), closed = late ? [] : rows.filter((o) => o.closed)
  const table = (list: Order[], label: string) => (
    <Table head={['Order', 'Run', 'Printer', 'Pieces', 'Due', 'Cost', 'Status']} label={label}>
      {list.map((o) => (<tr key={o.id} data-testid="print-row"><td className={td}><Link href={`/staff/print/${o.id}`} className={link}>{o.number}</Link></td><td className={td}>{o.area}, {day(o.run_date)}</td><td className={td}>{o.supplier}</td><td className={td}>{o.total.toLocaleString('en-CA')}</td>
        <td className={td}><span>{day(o.due_on)}{o.late && <strong className="ml-2 text-red-700">Late</strong>}</span></td><td className={td}>{o.cost_cents ? `${dollarsCents(o.cost_cents)}${o.agreed ? '' : ', to agree'}` : null}</td><td className={td}><Badge status={o.status} /></td></tr>))}
    </Table>)
  return (
    <>
      <Live topics={['runs']} />
      <Title sub="One order per run, made from the approved proofs.">Print orders</Title>
      {late && <p className="mb-4 text-sm text-black">Only late orders. <Link href="/staff/print" className={link}>See every order</Link></p>}
      {open.length ? table(open, 'Open print orders') : late ? <Empty>No order is late.</Empty> : <Empty>No open print order. Make one from a <Link href="/staff/runs" className={link}>run</Link>{rows.length ? '' : <>, after you add your printer under <Link href="/staff/print/partners" className={link}>Print partners</Link></>}.</Empty>}
      {closed.length > 0 && <details className="mt-6"><summary className="min-h-[44px] cursor-pointer text-sm font-semibold text-black">Closed orders ({closed.length})</summary>{table(closed, 'Closed print orders')}</details>}
    </>
  )
}
