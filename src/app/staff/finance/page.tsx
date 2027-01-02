import Link from 'next/link'
import { redirect } from 'next/navigation'
import { monthWords } from '@/features/partner/copy'
import { Live } from '@/features/staff/Live'
import { day, Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
interface Sums { in_cents: number; print_cents: number | null; drops_cents: number | null; referral_cents: number; margin_cents: number }
interface View { on: boolean; no_run_cents: number; months: Array<Sums & { month: string; other_cents: number; left_cents: number }>; runs: Array<Sums & { id: string; run_date: string; area: string }> }
const sum = (c: number) => (c < 0 ? `-${dollarsCents(-c)}` : dollarsCents(c))
const num = `${td} whitespace-nowrap text-right`
const part = (s: Sums) => (s.in_cents > 0 ? `${sum(s.margin_cents)} (${Math.round((s.margin_cents * 100) / s.in_cents)}%)` : sum(s.margin_cents))

// Money in, cost and margin (0212), read from the books, so each amount counts once.
export default async function FinancePage() {
  const staff = await requireStaff('/staff/finance')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const v = await door<View>(staff, 'staff_read', 'finance_overview')
  return (
    <>
      <Live topics={['money']} />
      <Title sub="From the books, without HST and without tips. A referral fee counts when it is paid.">Money in and margin</Title>
      {!v.on ? <Empty>The books are off. An Admin turns them on under Settings.</Empty> : v.months.length === 0 ? <Empty>The first payment shows here within a minute.</Empty> : (
        <div className="space-y-5">
          <Panel title="Each month">
            <Table label="Each month" head={['Month', 'Money in', 'Printing', 'Distributors', 'Referral fees', 'Margin', 'Other costs', 'Left']} list={{ tools: false }}>{v.months.map((m) => <tr key={m.month}><td className={td}>{monthWords(m.month)}</td><td className={num}>{sum(m.in_cents)}</td><td className={num}>{sum(m.print_cents ?? 0)}</td><td className={num}>{sum(m.drops_cents ?? 0)}</td><td className={num}>{sum(m.referral_cents)}</td><td className={`${num} font-semibold`}>{part(m)}</td><td className={num}>{sum(m.other_cents)}</td><td className={`${num} font-semibold`}>{sum(m.left_cents)}</td></tr>)}</Table>
            <p className="mt-3 text-sm text-mid">Other costs are card fees and <Link href="/staff/expenses" className="text-brand-dark underline underline-offset-2">Expenses</Link>. What is left is the profit in <Link href="/staff/accounting?view=pl" className="text-brand-dark underline underline-offset-2">Accounting</Link>.</p>
          </Panel>
          <Panel title="Each run">
            {v.runs.length === 0 ? <p className="text-sm text-mid">No run has money on it yet.</p> : <Table label="Each run" head={['Run', 'Money in', 'Printing', 'Distributors', 'Referral fees', 'Margin']} list={{ tools: false }}>{v.runs.map((r) => <tr key={r.id} data-row={r.id}><td className={td}><Link href={`/staff/runs/${r.id}`} className="font-semibold text-brand-dark underline underline-offset-2">{r.area}</Link>, {day(r.run_date)}</td><td className={num}>{sum(r.in_cents)}</td><td className={num}>{r.print_cents === null ? 'Not in yet' : sum(r.print_cents)}</td><td className={num}>{r.drops_cents === null ? 'Not in yet' : sum(r.drops_cents)}</td><td className={num}>{sum(r.referral_cents)}</td><td className={`${num} font-semibold`}>{part(r)}</td></tr>)}</Table>}
            {v.no_run_cents !== 0 && <p className="mt-3 text-sm text-mid">{sum(v.no_run_cents)} of the last 12 months belongs to no run: a slot with no run yet, or an entry made by hand.</p>}
          </Panel>
        </div>)}
    </>
  )
}
