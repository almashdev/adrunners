import Link from 'next/link'
import { Live } from '@/features/staff/Live'
import { Badge, day, Empty, Panel, Title, TILE_GRID } from '@/features/staff/ui'
import { roleBlocked } from '@/features/staff/nav'
import { door, requireStaff } from '@/server/staff'

interface Overview { requests_open: number; booked: number; artwork_missing: number; leads_new: number; todos_open: number; visitors_today: number; visitors_live: number
  runs_next: Array<{ id: string; area: string; run_date: string; status: string; capacity: number; open_slots: number }> }

export default async function StaffHome() {
  const staff = await requireStaff('/staff')
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const got = await door<Overview>(staff, 'staff_read', 'overview').catch(() => null)
  const o: Overview = got ?? { requests_open: 0, booked: 0, artwork_missing: 0, leads_new: 0, todos_open: 0, visitors_today: 0, visitors_live: 0, runs_next: [] }
  const tiles: Array<[string, number, string]> = [['Slot requests to answer', o.requests_open, '/staff/bookings?status=requested'], ['New leads', o.leads_new, '/staff/leads'], ['Open To-dos', o.todos_open, '/staff/todos'],
    ['Booked slots', o.booked, '/staff/bookings?status=booked'], ['Artwork missing', o.artwork_missing, '/staff/bookings?status=booked'], ['Visitors now', o.visitors_live, '/staff/visitors']]
  const card = 'block rounded-xl border border-border bg-white p-3 sm:p-4'
  return (
    <>
      <Live topics={['bookings', 'leads', 'todos', 'runs']} />
      <Title sub="What needs a person right now.">Overview</Title>
      {got ? null : <p role="status" className="mb-4 rounded-xl bg-brand-light px-4 py-2 text-sm text-black">The counts did not load this time. The page tries again in a moment.</p>}
      <ul className={TILE_GRID}>
        {tiles.map(([label, n, href]) => (
          <li key={label}>{((body) => roleBlocked(staff.role, href) ? <div className={card}>{body}</div> : <Link href={href} className={`${card} hover:border-brand`}>{body}</Link>)(
            <><span className="block font-display text-2xl sm:text-3xl font-extrabold text-black">{n}</span><span className="break-words text-xs sm:text-sm text-mid">{label}</span></>)}</li>
        ))}
      </ul>
      <div className="mt-8">
        <Panel title="Next runs">
          {o.runs_next.length === 0 ? <Empty>No runs are planned yet. They are planned each night.</Empty> : (
            <ul className="divide-y divide-border">
              {o.runs_next.map((r) => (<li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span className="font-semibold text-black">{r.area}, {day(r.run_date)}</span><span className="flex items-center gap-3 text-mid">{r.open_slots} of {r.capacity} open <Badge status={r.status} /></span></li>))}
            </ul>)}
        </Panel>
      </div>
    </>
  )
}
