import Link from 'next/link'
import type { BestRow, StaffResults } from '@/features/results/model'
import { Live } from '@/features/staff/Live'
import { Badge, day, Empty, Panel, Records, Table, td, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

/** One ranked list: a thin bar in the brand colour, the number beside it. */
function Best({ rows, min }: { rows: BestRow[]; min: number }) {
  if (!rows.length) return <p className="text-sm text-mid">Shows once {min} delivered {min === 1 ? 'slot has' : 'slots have'} scans to compare.</p>
  const top = Math.max(...rows.map((r) => Number(r.per_1000)), 0.1)
  return <ul className="space-y-3">{rows.slice(0, 8).map((r) => (
    <li key={r.name}><p className="flex justify-between gap-3 text-sm"><span className="font-semibold text-black">{r.name}</span><span className="tabular-nums text-black">{Number(r.per_1000).toLocaleString('en-CA')}</span></p>
      <div aria-hidden="true" className="mt-1 h-2 rounded-r bg-cream"><div className="h-2 rounded-r bg-brand" style={{ width: `${Math.max(1, (Number(r.per_1000) / top) * 100)}%` }} /></div>
      <p className="mt-0.5 text-xs text-mid">{r.slots} {r.slots === 1 ? 'slot' : 'slots'}, {r.scans} {r.scans === 1 ? 'scan' : 'scans'}, {r.enquiries} {r.enquiries === 1 ? 'enquiry' : 'enquiries'}</p></li>))}</ul>
}

export default async function StaffResultsPage() {
  const staff = await requireStaff('/staff/results'), r = await door<StaffResults>(staff, 'staff_read', 'results')
  return (
    <>
      <Live topics={['bookings']} />
      <Title sub="What each door hanger did, over the last 12 months.">Results</Title>
      {r.checks.length > 0 && <div className="mb-5" data-testid="page-checks"><Panel title="Campaign pages to check"><Records id="page-checks" className="divide-y divide-border">{r.checks.map((c) => <li key={c.id}><Link href={`/staff/bookings/${c.id}#results`} className="flex min-h-[44px] items-center justify-between gap-3 text-sm font-semibold text-brand-dark"><span className="underline underline-offset-2">{c.business}</span><span className="text-mid">{c.number}</span></Link></li>)}</Records></Panel></div>}
      <div className="mb-5 grid gap-5 md:grid-cols-2"><Panel title="Best areas, scans per 1,000 doors"><Best rows={r.areas} min={r.min} /></Panel><Panel title="Best industries, scans per 1,000 doors"><Best rows={r.industries} min={r.min} /></Panel></div>
      {r.rows.length === 0 ? <Empty>No paid slots yet.</Empty> : (
        <Table label="Results per slot" head={['Slot', 'Business', 'Area', 'Run', 'Scans', 'Visitors', 'Enquiries', 'Calls', 'QR leads to']}>
          {r.rows.map((x) => <tr key={x.id} className="border-t border-border" data-testid="result-row"><td className={td}><Link href={`/staff/bookings/${x.id}#results`} className="font-semibold text-brand-dark underline underline-offset-2">{x.number}</Link> <Badge status={x.status} /></td><td className={td}>{x.business_name}<span className="block text-xs text-mid">{x.industry}</span></td><td className={`${td} whitespace-nowrap`}>{x.area}</td><td className={`${td} whitespace-nowrap`}>{day(x.run_date)}</td>
            {[x.scans, x.visitors, x.enquiries, x.calls].map((n, i) => <td key={i} className={`${td} tabular-nums`}>{n.toLocaleString('en-CA')}</td>)}<td className={td}>{x.page === 'live' ? 'Campaign page' : x.linked ? 'Their website' : <span className="font-semibold text-amber-900">Nowhere yet</span>}</td></tr>)}
        </Table>)}
    </>
  )
}
