import Link from 'next/link'
import { redirect } from 'next/navigation'
import { MonthStatement } from '@/features/partner/MonthStatement'
import { monthWords, STATEMENT_STATE, type MonthStatement as Statement } from '@/features/partner/copy'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Badge, day, Empty, Records, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
interface Row extends Statement { id: string; distributor_id: string; name: string; has_email: boolean; status: string; approved_at: string | null; approved_by_name: string | null }
const sum = (c: number) => (c < 0 ? `-${dollarsCents(-c)}` : dollarsCents(c))

// Monthly statements (0202): the night job drafts them, Finance or an Admin checks and approves each one, then it is emailed.
export default async function StatementsPage({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const staff = await requireStaff('/staff/statements')
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  const [v, { on }] = await Promise.all([door<{ drafts: number; rows: Row[] }>(staff, 'staff_read', 'statements'), searchParams])
  return (
    <>
      <Live topics={['money']} />
      <Title sub="One for each distributor and month. Each drop, tip and payment stands on one statement only. Check it, then approve it: that emails the distributor their private page with the PDF.">Statements</Title>
      {v.rows.length === 0 ? <Empty>The first statements appear here on the first day of a month with drops, tips or payments before it.</Empty> : (
        <Records id="statements" className="space-y-3" testId="statements">{v.rows.map((s) => (
          <li key={s.id} id={`row-${s.id}`} data-row={s.id} className="rounded-xl border border-border bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="min-w-0 break-words font-display text-lg font-bold text-black"><Link href={`/staff/distributors/${s.distributor_id}`} className="text-brand-dark underline underline-offset-2">{s.name}</Link>, {monthWords(s.month)}</h2>
              <p className="flex items-center gap-3 text-sm font-semibold text-black">{sum(s.closing_cents)}<Badge status={s.status} word={STATEMENT_STATE[s.status] ?? s.status} /></p></div>
            <details open={s.id === on || undefined} className="mt-1"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-dark">What it says</summary><MonthStatement s={s} file={`/api/month-statement?id=${s.id}`} /></details>
            {s.status === 'draft' ? <Act action="statement_approve" hidden={{ id: s.id, closing_cents: String(s.closing_cents) }} label={s.has_email ? 'Approve and send' : 'Approve'}>{!s.has_email && <p className="mb-2 text-sm text-mid">There is no email address for this distributor. Give them the PDF yourself.</p>}</Act>
              : <p className="text-sm text-mid">Approved on {day(s.approved_at)}{s.approved_by_name ? ` by ${s.approved_by_name}` : ''}{s.sent_at ? ' and emailed.' : '. Give them the PDF yourself.'}</p>}
          </li>))}</Records>)}
    </>
  )
}
