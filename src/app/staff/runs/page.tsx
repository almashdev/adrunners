import Link from 'next/link'
import { RunRoutesLink } from '@/features/routes/Staff'
import { Act, sinput } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Badge, day, Empty, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Run { id: string; area: string; run_date: string; status: string; capacity: number; open_slots: number; notes: string | null; next: string[]
  bookings: Array<{ id: string; number: string; status: string; business_name: string | null; industry: string | null; artwork_status: string }> }
const MOVE: Record<string, string> = { printing: 'Send to print', out: 'Out for delivery', done: 'Mark as done' }

export default async function Runs() {
  const staff = await requireStaff('/staff/runs')
  const runs = await door<Run[]>(staff, 'staff_read', 'runs')
  const canRun = staff.role === 'admin' || staff.role === 'ops'
  return (
    <>
      <Live topics={['runs', 'bookings']} />
      <Title sub="One shared run per area per month. One business per industry on each run.">Runs</Title>
      {runs.length === 0 ? <Empty>No runs yet. The coming months are planned each night.</Empty> : (
        <ul className="space-y-3">
          {runs.map((r) => (
            <li key={r.id} data-testid="run-row" className="rounded-xl border border-border bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-lg font-bold text-black">{r.area}, {day(r.run_date)}</p>
                <p className="flex items-center gap-3 text-sm text-mid">{r.capacity - r.open_slots} of {r.capacity} slots booked <Badge status={r.status} /></p>
              </div>
              {r.bookings.length > 0 && (
                <ul className="mt-3 divide-y divide-border text-sm">
                  {r.bookings.map((b) => (<li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5"><Link className="font-semibold text-brand-dark underline underline-offset-2" href={`/staff/bookings/${b.id}`}>{b.number}</Link><span className="text-black">{b.business_name}</span><span className="text-mid">{b.industry}</span><span className="flex gap-2"><Badge status={b.status} /><Badge status={b.artwork_status} /></span></li>))}
                </ul>)}
              {canRun && <RunRoutesLink run={r.id} />}
              {canRun && (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  {r.next.map((to) => <Act key={to} action="run_move" hidden={{ id: r.id, to }} label={MOVE[to] ?? to} />)}
                  <Act action="run_set" hidden={{ id: r.id }} label="Save slots" quiet className="flex items-end gap-2"><div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor={`cap-${r.id}`}>Slots</label><input id={`cap-${r.id}`} name="capacity" type="number" min={1} max={500} defaultValue={r.capacity} className={`${sinput} w-24`} /></div></Act>
                </div>)}
            </li>
          ))}
        </ul>)}
    </>
  )
}
